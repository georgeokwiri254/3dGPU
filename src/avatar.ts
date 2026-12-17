import * as THREE from 'three';

/**
 * Clothing for the rigged character: the shader colours regions of the body (skin, hair, jacket, inner shirt,
 * trousers, shoes) by their bind-pose (T-pose) position, so one rigged model becomes differently dressed people.
 * The model's own textures still add fabric and face detail. Bind pose of Person.glb is Z-up centimetres, face
 * towards +Y; the shader maps it to Y-up metres, face +Z. Landmarks: head > 1.665 m, face front z≈0.10,
 * neck 1.60–1.665 m, wrists |x| ≈ 0.76 m, waist 0.98 m, ankles 0.10 m.
 */
export interface Look { skin: number; hair: number; top: number; inner: number; pants: number; shoes: number; topRough: number }

export const SKINS = [0x3b2219, 0x5c3a21, 0x8d5524, 0xc68642, 0xe0ac69, 0xf1c27d];
const HAIR = [0x0d0d0d, 0x2b1a10, 0x4a2f1a, 0x1c1c1c, 0x6b4a2b];
const PANTS = [0x1f2a3a, 0x243447, 0x3a3a3a, 0x4a4236, 0x151515];
const SHOES = [0xe8e8e8, 0x1a1a1a, 0x5a4a3a];

/** The player: black jacket over a dark tee, black trousers. */
export const ceoLook = (skin: number): Look => ({
  skin: SKINS[skin] ?? SKINS[2], hair: 0x0d0d0d, top: 0x0a0a0c, inner: 0x2b2f36, pants: 0x121316, shoes: 0x050505, topRough: 0.5,
});

/** Staff: hoodie / tee tinted with their role colour, varied skin, hair and trousers. */
export function staffLook(id: number, accent: number): Look {
  const h = (n: number) => Math.abs(Math.sin(id * 12.9898 + n * 78.233) * 43758.5453) % 1;
  const top = new THREE.Color(accent).multiplyScalar(0.28).lerp(new THREE.Color(0x202328), 0.35).getHex();
  return {
    skin: SKINS[Math.floor(h(1) * SKINS.length)], hair: HAIR[Math.floor(h(2) * HAIR.length)], top, inner: top,
    pants: PANTS[Math.floor(h(3) * PANTS.length)], shoes: SHOES[Math.floor(h(4) * SHOES.length)], topRough: 0.9,
  };
}

export function clothingMaterial(look: Look, base?: THREE.MeshStandardMaterial) {
  const uniforms = {
    uSkin: { value: new THREE.Color(look.skin) }, uHair: { value: new THREE.Color(look.hair) },
    uTop: { value: new THREE.Color(look.top) }, uInner: { value: new THREE.Color(look.inner) },
    uPants: { value: new THREE.Color(look.pants) }, uShoes: { value: new THREE.Color(look.shoes) },
    uTopRough: { value: look.topRough },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, map: base?.map ?? null, normalMap: base?.normalMap ?? null });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vBindPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindPos = vec3(position.x, position.z, position.y) * 0.01;');
    shader.fragmentShader = 'varying vec3 vBindPos;\nuniform vec3 uSkin, uHair, uTop, uInner, uPants, uShoes;\nuniform float uTopRough;\n' + shader.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        vec3 bp = vBindPos;
        vec3 clothCol = uTop; float clothRough = uTopRough;
        if (bp.y < 0.10) { clothCol = uShoes; clothRough = 0.35; }
        else if (bp.y < 0.98) { clothCol = uPants; clothRough = 0.85; }
        else if (abs(bp.x) > 0.76) { clothCol = uSkin; clothRough = 0.5; }                       // hands
        else if (bp.y > 1.665) {                                                                  // head
          bool hair = (bp.y > 1.77 && bp.z < 0.07) || (bp.y > 1.69 && bp.z < -0.03);
          clothCol = hair ? uHair : uSkin; clothRough = hair ? 0.7 : 0.5;
        }
        else if (bp.y > 1.60 && abs(bp.x) < 0.10) { clothCol = uSkin; clothRough = 0.5; }         // neck
        else if (abs(bp.x) < 0.08 && bp.z > 0.06 && bp.y > 1.15) { clothCol = uInner; clothRough = 0.9; } // shirt under open jacket
        vec4 diffuseColor = vec4( clothCol, opacity );`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
          float texLum = dot(texture2D(map, vMapUv).rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb *= clamp(0.45 + texLum * 1.3, 0.35, 1.3);
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clothRough;');
  };
  mat.customProgramCacheKey = () => 'clothing-v2';
  return { mat, uniforms };
}

/** Put glasses on the character's head bone. Call on a fresh clone, before it is moved or animated. */
export function attachGlasses(root: THREE.Object3D, glasses: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const head = root.getObjectByName('mixamorigHead');
  if (!head) return;
  const g = glasses.clone();
  // bind-pose placement in the rig's own space (eye line, just in front of the face, a little wider than the frame),
  // then through the rig's transform, so the glasses follow however the person is scaled or turned
  const rig = root.children[0] ?? root;
  const local = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.69, -0.108), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(1.2, 1.1, 1.05));
  const target = rig.matrixWorld.clone().multiply(local);
  g.matrix.multiplyMatrices(head.matrixWorld.clone().invert(), target);
  g.matrix.decompose(g.position, g.quaternion, g.scale);
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  head.add(g);
}
