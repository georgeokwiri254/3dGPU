import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * A modern general-purpose humanoid robot at real size (1.73 m): glossy white shell panels over black joints,
 * a black glass face, slim limbs and five-fingered hands. Joints are pivot groups so it can walk and carry.
 */
const shell = new THREE.MeshPhysicalMaterial({ color: 0xf2f4f6, roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 });
const joint = new THREE.MeshPhysicalMaterial({ color: 0x15171a, roughness: 0.35, metalness: 0.6, clearcoat: 0.6 });
const visor = new THREE.MeshPhysicalMaterial({ color: 0x050607, roughness: 0.05, metalness: 0.3, clearcoat: 1 });
const light = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 2 });

const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
};
const pivot = (parent: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
/** A limb segment hanging from its pivot down to the next joint `span` below, overlapping both joints so there is no gap. */
const limb = (parent: THREE.Object3D, r: number, span: number, m: THREE.Material) => mesh(new THREE.CapsuleGeometry(r, span - r, 6, 14), m, parent, 0, -span / 2);

export interface Humanoid {
  root: THREE.Group;
  /** Walk cycle when walking, else idle; carrying = arms held forward to hold a load. */
  pose(t: number, walking: boolean, carrying: boolean): void;
}

export function buildHumanoid(): Humanoid {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0);
  // pelvis and waist actuator
  mesh(new RoundedBoxGeometry(0.3, 0.13, 0.19, 3, 0.05), joint, body, 0, 0.95);
  mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 20), joint, body, 0, 1.06);
  // torso: chest shell tapering to the waist, back pack for the battery and computer
  const chest = mesh(new RoundedBoxGeometry(0.4, 0.42, 0.24, 4, 0.09), shell, body, 0, 1.33);
  chest.scale.set(1, 1, 1);
  mesh(new RoundedBoxGeometry(0.3, 0.16, 0.2, 3, 0.06), shell, body, 0, 1.13);
  mesh(new RoundedBoxGeometry(0.3, 0.34, 0.08, 3, 0.03), joint, body, 0, 1.33, -0.14);
  mesh(new THREE.BoxGeometry(0.18, 0.012, 0.01), light, body, 0, 1.47, 0.122); // chest status light
  // neck and head with a black glass face
  mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 16), joint, body, 0, 1.58);
  const head = pivot(body, 0, 1.62);
  mesh(new RoundedBoxGeometry(0.19, 0.23, 0.22, 4, 0.08), shell, head, 0, 0.11);
  mesh(new RoundedBoxGeometry(0.165, 0.13, 0.05, 3, 0.04), visor, head, 0, 0.1, 0.09);
  mesh(new THREE.BoxGeometry(0.11, 0.008, 0.005), light, head, 0, 0.12, 0.117);

  const side = (s: number) => {
    // arm: shoulder ball, white upper arm, black elbow, forearm, hand with fingers
    const sh = pivot(body, s * 0.25, 1.48);
    mesh(new THREE.SphereGeometry(0.065, 18, 14), joint, sh);
    mesh(new RoundedBoxGeometry(0.13, 0.1, 0.16, 3, 0.05), shell, sh, s * 0.02, 0.02); // shoulder cap
    limb(sh, 0.048, 0.3, shell);
    const el = pivot(sh, 0, -0.3);
    mesh(new THREE.SphereGeometry(0.045, 14, 10), joint, el);
    limb(el, 0.042, 0.29, joint);
    const hand = pivot(el, 0, -0.29);
    mesh(new RoundedBoxGeometry(0.035, 0.08, 0.075, 2, 0.015), joint, hand, 0, -0.03);
    for (let f = 0; f < 4; f++) mesh(new THREE.CapsuleGeometry(0.008, 0.045, 3, 6), joint, hand, 0, -0.1, -0.026 + f * 0.017);
    mesh(new THREE.CapsuleGeometry(0.009, 0.03, 3, 6), joint, hand, 0, -0.05, 0.045).rotation.x = -0.6; // thumb
    // leg: hip, white thigh, black knee, shin with white guard, foot
    const hip = pivot(body, s * 0.1, 0.9);
    mesh(new THREE.SphereGeometry(0.07, 16, 12), joint, hip);
    limb(hip, 0.068, 0.42, shell);
    const knee = pivot(hip, 0, -0.42);
    mesh(new THREE.SphereGeometry(0.058, 16, 12), joint, knee);
    limb(knee, 0.052, 0.42, joint);
    mesh(new RoundedBoxGeometry(0.09, 0.26, 0.05, 2, 0.02), shell, knee, 0, -0.18, 0.04); // shin guard
    const ankle = pivot(knee, 0, -0.42);
    mesh(new RoundedBoxGeometry(0.1, 0.06, 0.24, 3, 0.025), joint, ankle, 0, -0.03, 0.04);
    return { sh, el, hip, knee, ankle };
  };
  const L = side(1), R = side(-1);
  root.traverse(o => { (o as THREE.Mesh).receiveShadow = true; });

  return {
    root,
    pose(t, walking, carrying) {
      const p = t * 7, a = walking ? 1 : 0;
      for (const [j, s] of [[L, 1], [R, -1]] as const) {
        const ph = Math.sin(p + (s > 0 ? 0 : Math.PI));
        j.hip.rotation.x = -ph * 0.45 * a;
        j.knee.rotation.x = Math.max(0, Math.sin(p + (s > 0 ? 0 : Math.PI) + 1.2)) * 0.8 * a;
        j.ankle.rotation.x = -j.hip.rotation.x * 0.3 - j.knee.rotation.x * 0.4;
        j.sh.rotation.x = carrying ? -1.05 : ph * 0.4 * a;
        j.el.rotation.x = carrying ? -0.55 : -0.25 - (walking ? 0.15 : 0);
        j.sh.rotation.z = s * 0.06;
      }
      body.position.y = walking ? Math.abs(Math.sin(p)) * 0.025 : Math.sin(t * 1.5) * 0.004;
      head.rotation.y = walking ? 0 : Math.sin(t * 0.4) * 0.25;
    },
  };
}
