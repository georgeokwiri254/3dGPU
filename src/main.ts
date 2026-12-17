import { createOffice, type ViewName, type StationKey } from './office.ts';
import {
  evaluate, startProject, launchError, marketUnits, money, newGame, tick, rivalScore, score, share, dateLabel,
  hire, fire, buyUpgrade, upgradeCost, rates, capacity, designEffort,
  evalFor, fabFx, dcStats, buildRacks, rackCost, rackSlots, pue, MODELS, modelRevenue, startTraining, trainError, GPUS_PER_RACK,
  MEMS, NODES, RETICLE_MM2, SEGS, SEG_KEYS, TENSOR_RP, ROLES, UPGRADES,
  type Design, type Game, type Seg, type Staff, type UpgradeKey, type Area,
} from './sim.ts';
import { SKINS } from './avatar.ts';

const SAVE_KEY = 'ai-silicon-empire-v2';
const QUARTER_SECONDS = 40; // real seconds per in-game quarter at 1×
const DEFAULT_DESIGN: Design = { node: 0, sms: 24, tensor: 0, cacheMB: 4, mem: 0, channels: 8, clock: 1.0, powerLimit: 200 };

let game: Game, design: Design;
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
  ({ game, design } = saved ?? { game: newGame(), design: { ...DEFAULT_DESIGN } });
  const fresh = newGame();
  game = { ...fresh, ...game, upgrades: { ...fresh.upgrades, ...game.upgrades }, dc: game.dc ?? fresh.dc, ai: game.ai ?? fresh.ai, ceoSkin: game.ceoSkin ?? fresh.ceoSkin };
} catch {
  game = newGame(); design = { ...DEFAULT_DESIGN };
}
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ game, design }));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const office = createOffice($('stage'), {
  onStation: key => openStation(key),
  onNear: (key, name) => {
    const b = $<HTMLButtonElement>('near');
    b.hidden = !key;
    if (key) { b.textContent = `◈ ${name} · press E or tap`; b.dataset.key = key; $('hint').hidden = true; }
  },
});
$('near').addEventListener('click', e => openStation((e.currentTarget as HTMLElement).dataset.key as StationKey));
setTimeout(() => { $('hint').hidden = true; }, 20000);

// ---- Panels & dock -------------------------------------------------------
const drawer = $('drawer');
let tab = '';
function openTab(name: string, keepOpen = false) {
  tab = tab === name && !keepOpen ? '' : name;
  drawer.hidden = !tab;
  drawer.querySelectorAll<HTMLElement>('section').forEach(s => { s.hidden = s.dataset.tab !== tab; });
  document.querySelectorAll<HTMLElement>('.topnav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  renderPanels();
}
// process tabs fly the camera to that part of the company and keep their panel open
document.querySelectorAll<HTMLButtonElement>('.topnav button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.view) office.view(b.dataset.view as ViewName);
  openTab(b.dataset.tab!, !!b.dataset.view);
}));
$('close').addEventListener('click', () => openTab(tab));
document.querySelectorAll<HTMLButtonElement>('.views button').forEach(b => b.addEventListener('click', () => office.view(b.dataset.view as ViewName)));

let speed = 1;
document.querySelectorAll<HTMLButtonElement>('.speed button').forEach(b => b.addEventListener('click', () => {
  speed = Number(b.dataset.speed);
  document.querySelectorAll('.speed button').forEach(x => x.classList.toggle('on', x === b));
}));
document.querySelector('.speed button[data-speed="1"]')!.classList.add('on');

// ---- Design controls -------------------------------------------------------
type NumKey = 'sms' | 'tensor' | 'cacheMB' | 'channels' | 'clock' | 'powerLimit';
const SLIDERS: [NumKey, string, number, number, number, (v: number) => string][] = [
  ['sms', 'Compute units (SMs)', 4, 192, 4, v => `${v}`],
  ['tensor', 'Tensor cores per SM', 0, 8, 1, v => `${v}`],
  ['cacheMB', 'L2 cache', 2, 128, 2, v => `${v} MB`],
  ['channels', 'Memory channels', 1, 12, 1, v => `${v}`],
  ['clock', 'Target clock', 0.8, 3, 0.05, v => `${v.toFixed(2)} GHz`],
  ['powerLimit', 'Power / cooling limit', 75, 1000, 25, v => `${v} W`],
];
const controls = $('controls');
const nodeSel = document.createElement('select');
const memSel = document.createElement('select');
const addLabel = (text: string, el: HTMLElement, out?: HTMLElement) => {
  const l = document.createElement('label');
  l.append(text, ...(out ? [out] : []), el);
  controls.append(l);
};
addLabel('Process node', nodeSel);
addLabel('Memory type', memSel);
const inputs = {} as Record<NumKey, HTMLInputElement>;
const outputs = {} as Record<NumKey, HTMLSpanElement>;
for (const [key, label, min, max, step] of SLIDERS) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step });
  const out = document.createElement('span');
  input.addEventListener('input', () => { design[key] = Number(input.value); designChanged(); });
  inputs[key] = input; outputs[key] = out;
  addLabel(label, input, out);
}
nodeSel.addEventListener('change', () => { design.node = Number(nodeSel.value); designChanged(); });

/** Walking up to (or clicking) a floor station opens the Design panel at that part of the chip. */
function openStation(key: StationKey) {
  if (tab !== 'design') openTab('design');
  const targets: Record<StationKey, HTMLElement[]> = {
    node: [nodeSel], sms: [inputs.sms], tensor: [inputs.tensor], cacheMB: [inputs.cacheMB],
    mem: [memSel, inputs.channels], power: [inputs.clock, inputs.powerLimit],
  };
  const labels = targets[key].map(el => el.closest('label')!);
  labels[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
  for (const l of labels) { l.classList.remove('flash'); void l.offsetWidth; l.classList.add('flash'); }
}
memSel.addEventListener('change', () => { design.mem = Number(memSel.value); designChanged(); });

function syncControls() {
  nodeSel.innerHTML = NODES.map((n, i) =>
    `<option value="${i}" ${game.rp < n.rp ? 'disabled' : ''}>${n.name} · masks ${money(n.nre)}${game.rp < n.rp ? ` (needs ${n.rp} RP)` : ''}</option>`).join('');
  memSel.innerHTML = MEMS.map((m, i) =>
    `<option value="${i}" ${game.rp < m.rp ? 'disabled' : ''}>${m.name} · ${m.bw} GB/s per ${m.hbm ? 'stack' : 'chip'}${game.rp < m.rp ? ` (needs ${m.rp} RP)` : ''}</option>`).join('');
  nodeSel.value = String(design.node);
  memSel.value = String(design.mem);
  inputs.channels.max = String(MEMS[design.mem].maxCh);
  inputs.tensor.max = game.rp >= TENSOR_RP ? '8' : '0';
  design.channels = Math.min(design.channels, MEMS[design.mem].maxCh);
  if (game.rp < TENSOR_RP) design.tensor = 0;
  for (const [key, , , , , fmt] of SLIDERS) {
    inputs[key].value = String(design[key]);
    outputs[key].textContent = fmt(design[key]);
  }
}

const segSel = $<HTMLSelectElement>('seg'), priceIn = $<HTMLInputElement>('price'), nameIn = $<HTMLInputElement>('pname');
segSel.innerHTML = SEG_KEYS.map(k => `<option value="${k}">${SEGS[k].label}</option>`).join('');
const PREFIX: Record<Seg, string> = { gaming: 'GT', training: 'TX', inference: 'IX' };
const resetLaunchFields = () => {
  const seg = segSel.value as Seg;
  priceIn.value = String(SEGS[seg].refPrice);
  nameIn.value = `${PREFIX[seg]} ${100 + game.q}`;
};
segSel.addEventListener('change', () => { resetLaunchFields(); renderDesign(); });
priceIn.addEventListener('input', renderDesign);
$('launch').addEventListener('click', () => {
  const err = startProject(game, design, segSel.value as Seg, Number(priceIn.value), nameIn.value.trim() || 'Unnamed');
  $('lerr').textContent = err ?? '';
  if (!err) { save(); office.view('chip'); refresh(); }
});

function designChanged() {
  syncControls();
  office.showChip(design, evaluate(design));
  office.setStations(design);
  save();
  renderDesign();
}

function renderDesign() {
  const s = evalFor(game, design), seg = segSel.value as Seg;
  const specs: [string, string][] = [
    ['Die area', `${s.area.toFixed(0)} mm²`],
    ['Yield', `${(s.yieldRate * 100).toFixed(0)} %`],
    ['Good dies / wafer', `${Math.floor(s.diesPerWafer * s.yieldRate)} of ${s.diesPerWafer}`],
    ['Unit cost', money(s.unitCost)],
    ['Actual clock', `${s.clock.toFixed(2)} GHz${s.throttled ? ' (throttled)' : ''}`],
    ['Power', `${s.watts.toFixed(0)} W`],
    ['FP32', `${s.fp32.toFixed(1)} TFLOPS`],
    ['Tensor / FP16', `${s.tensorTF.toFixed(0)} TFLOPS`],
    ['Bandwidth', `${s.bandwidth} GB/s`],
    ['Memory', `${s.memGB} GB`],
    ['Design effort', `${designEffort(design)} EP`],
  ];
  $('specs').innerHTML = specs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('bench').className = 'bench';
  $('bench').innerHTML = SEG_KEYS.map(k => {
    const ratio = score(s, k) / rivalScore(k, game.q);
    return `<div>${SEGS[k].label}: <b>${ratio.toFixed(2)}×</b> <span class="muted">· ${s.work[k].bound}-bound</span></div>
      <div class="bar"><i style="width:${Math.min(100, ratio * 50)}%"></i></div>`;
  }).join('');
  const warn: string[] = [];
  if (s.area > RETICLE_MM2) warn.push(`Die exceeds the ${RETICLE_MM2} mm² reticle limit: it cannot be manufactured`);
  if (s.throttled) warn.push(`Power limit throttles clock to ${s.clock.toFixed(2)} GHz`);
  if (s.work[seg].bound === 'memory') warn.push(`${SEGS[seg].label} is memory-bound: add bandwidth or cache, not cores`);
  if (s.yieldRate < 0.4) warn.push(`Yield ${(s.yieldRate * 100).toFixed(0)}%: big dies are expensive`);
  $('warn').innerHTML = warn.map(w => `<li>⚠ ${w}</li>`).join('');

  const price = Number(priceIn.value);
  const err = launchError(game, design) ?? (price > 0 ? null : 'Price must be above zero');
  const ep = rates(game).ep;
  $('forecast').textContent = err ? '' :
    `Forecast at launch: ~${Math.round(marketUnits(seg, game.q) * share(s, seg, price, game.q)).toLocaleString()} units/quarter, ` +
    `profit ${money(marketUnits(seg, game.q) * share(s, seg, price, game.q) * (price - s.unitCost))}/quarter · ` +
    `your team needs ~${(designEffort(design) / Math.max(1, ep)).toFixed(1)} quarters`;
  const btn = $<HTMLButtonElement>('launch');
  btn.disabled = !!err;
  btn.textContent = `Start design · ${money(NODES[design.node].nre)} masks`;
  $('lerr').textContent = err ?? '';
}

// ---- Team, upgrades, market, news -----------------------------------------------
const skillPips = (n: number) => `<span class="skill">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const person = (s: Staff, action: string) => {
  const c = hex(s.id === 0 ? 0xffc857 : ROLES[s.role].color);
  const initials = s.id === 0 ? '★' : s.name.split(' ').map(w => w[0]).join('').slice(0, 2);
  return `<div class="person" style="--c:${c}"><div class="avatar">${initials}</div>
    <div><b>${s.name}</b><small>${ROLES[s.role].label}</small>${skillPips(s.skill)}<br><small>${s.salary ? `${money(s.salary)} / quarter` : 'no salary'}</small></div>${action}</div>`;
};

function renderTeam() {
  $('looks').innerHTML = SKINS.map((c, i) => `<button data-skin="${i}" class="${i === game.ceoSkin ? 'on' : ''}" style="--c:${hex(c)}" aria-label="Skin tone ${i + 1}"></button>`).join('');
  $('deskinfo').textContent = `· ${game.staff.length} / ${capacity(game)} desks`;
  $('staff').innerHTML = game.staff.map(s => person(s, s.id === 0 ? '' : `<button data-fire="${s.id}">Let go</button>`)).join('');
  const full = game.staff.length >= capacity(game);
  $('candidates').innerHTML = game.candidates.map(c =>
    person(c, `<button data-hire="${c.id}" ${full || game.cash < c.salary ? 'disabled' : ''}>Hire<br><small>${money(c.salary)}</small></button>`)).join('')
    || '<p class="muted">No candidates left this quarter.</p>';
}
$('staff').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-fire]');
  if (!b) return;
  if (b.textContent !== 'Confirm?') { b.textContent = 'Confirm?'; return; } // two-step: firing can't be undone
  fire(game, Number(b.dataset.fire));
  save(); refresh();
});
$('candidates').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hire]');
  if (!b) return;
  $('herr').textContent = hire(game, Number(b.dataset.hire)) ?? '';
  save(); refresh();
});

const upgradeCards = (area: Area) => (Object.keys(UPGRADES) as UpgradeKey[]).filter(k => UPGRADES[k].area === area).map(k => {
    const u = UPGRADES[k], lvl = game.upgrades[k], maxed = lvl >= u.max, cost = upgradeCost(k, lvl);
    return `<div class="upgrade"><div><b>${u.label}</b><br><small class="muted">${u.desc}</small></div>
      <button data-up="${k}" ${maxed || game.cash < cost ? 'disabled' : ''}>${maxed ? 'MAX' : money(cost)}</button>
      <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>`;
  }).join('');
function renderUpgrades() {
  $('upgrades').innerHTML = upgradeCards('office');
  const rd = $<HTMLInputElement>('rd');
  rd.value = String(game.rdBudget / 1e6);
  $('rdv').textContent = money(game.rdBudget);
  const locked = [
    ...NODES.map(n => [n.rp, `${n.name} process`] as const),
    ...MEMS.map(m => [m.rp, `${m.name} memory`] as const),
    [TENSOR_RP, 'Tensor cores'] as const,
  ].filter(([r]) => r > game.rp).sort((a, b) => a[0] - b[0]);
  $('unlocks').innerHTML = locked.slice(0, 5).map(([r, what]) => `<li>${what} <span class="muted">at ${r} RP</span></li>`).join('') || '<li>Everything researched</li>';
}
drawer.addEventListener('click', e => { // upgrade buttons live in several panels
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-up]');
  if (!b) return;
  const err = buyUpgrade(game, b.dataset.up as UpgradeKey);
  if (err) toast(err);
  save(); refresh();
});

// ---- Chip manufacturing, data centre, AI training --------------------------------------
const dl = (rows: [string, string][]) => rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
function renderFab() {
  const s = evalFor(game, design), foundry = evaluate(design), n = NODES[design.node], fx = fabFx(game);
  $('fabspecs').innerHTML = dl([
    ['Process node', n.name],
    ['Wafer cost', `${money(n.wafer * fx.wafer)}${game.upgrades.fab ? ` <span class="muted">(foundry ${money(n.wafer)})</span>` : ' (foundry)'}`],
    ['Defects', `${(n.d0 * fx.d0 * 100).toFixed(3)} per cm²`],
    ['Die area', `${s.area.toFixed(0)} mm²`],
    ['Good dies / wafer', `${Math.floor(s.diesPerWafer * s.yieldRate)} of ${s.diesPerWafer}`],
    ['Yield', `${(s.yieldRate * 100).toFixed(1)}%${fx.d0 < 1 ? ` <span class="muted">(was ${(foundry.yieldRate * 100).toFixed(1)}%)</span>` : ''}`],
    ['Cost per GPU', `${money(s.unitCost)}${s.unitCost < foundry.unitCost ? ` <span class="muted">(was ${money(foundry.unitCost)})</span>` : ''}`],
  ]);
  $('fabUpgrades').innerHTML = upgradeCards('fab');
  $('goods').innerHTML = game.products.map(p => {
    const ps = evalFor(game, p.design);
    return `<div class="upgrade"><div><b>${p.name}</b><br><small class="muted">${p.lastUnits.toLocaleString()} cards shipped last quarter · costs ${money(ps.unitCost)} to make</small></div><span>${money(p.price)}</span></div>`;
  }).join('') || '<p class="muted">Nothing in production yet: the line is running a prototype. Launch a chip from GPU Architecture to start selling.</p>';
}

const dcChip = $<HTMLSelectElement>('dcchip');
function renderDC() {
  const st = dcStats(game);
  $('dcspecs').innerHTML = dl([
    ['Racks', `${st.racks} / ${rackSlots(game)} slots · ${st.racks * GPUS_PER_RACK} GPUs`],
    ['PUE (power overhead)', pue(game).toFixed(2)],
    ['Rent revenue', `${money(st.rent)} / quarter`],
    ['Electricity', `${money(st.power)} / quarter`],
    ['Training compute', `${st.train.toFixed(0)} TFLOPS`],
  ]);
  const keep = dcChip.value;
  dcChip.innerHTML = game.products.map(p => `<option>${p.name}</option>`).join('') || '<option value="">Launch a chip first</option>';
  if (game.products.some(p => p.name === keep)) dcChip.value = keep;
  const p = game.products.find(x => x.name === dcChip.value);
  for (const [id, n] of [['rack1', 1], ['rack4', 4]] as const) {
    const b = $<HTMLButtonElement>(id);
    b.disabled = !p;
    b.textContent = p ? `+${n} rack${n > 1 ? 's' : ''} · ${money(rackCost(game, p.design) * n)}` : `+${n}`;
  }
  $('dcgroups').innerHTML = game.dc.groups.map(g => {
    const s = evalFor(game, g.design);
    return `<div class="upgrade"><div><b>${g.name}</b><br><small class="muted">${g.racks} racks · ${(s.watts * GPUS_PER_RACK).toFixed(0)} W per rack</small></div><span>${s.work.training.perf.toFixed(0)} TF/GPU</span></div>`;
  }).join('');
  $<HTMLInputElement>('tshare').value = String(Math.round(game.dc.trainShare * 100));
  $('tsv').textContent = `${Math.round(game.dc.trainShare * 100)}%`;
  $('dcUpgrades').innerHTML = upgradeCards('dc');
}
dcChip.addEventListener('change', renderDC);
document.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach(b => b.addEventListener('click', () => {
  office.view(b.dataset.goto as ViewName);
  if (matchMedia('(max-width: 700px)').matches) openTab('fab'); // on phones close the panel so the view is visible
}));
if (matchMedia('(pointer: coarse)').matches) $('hint').innerHTML = 'Move: <b>joystick</b> (bottom left) or tap the floor · Look: drag · Zoom: pinch · Walk to a glowing station to change that part of the GPU';
for (const [id, n] of [['rack1', 1], ['rack4', 4]] as const) $(id).addEventListener('click', () => {
  $('derr').textContent = buildRacks(game, dcChip.value, n) ?? '';
  save(); refresh();
});
$('tshare').addEventListener('input', e => {
  game.dc.trainShare = Number((e.target as HTMLInputElement).value) / 100;
  $('tsv').textContent = `${Math.round(game.dc.trainShare * 100)}%`;
  save();
});

function renderAIRun() {
  const run = game.ai.run, train = dcStats(game).train;
  if (!run) { $('airun').innerHTML = train > 0 ? '<p class="muted">No run in progress: pick a model below.</p>' : '<p class="muted">You have no training compute yet. Install racks in the Data Centre and give training a share of them.</p>'; return; }
  const m = MODELS[run.tier], f = Math.min(1, run.progress / m.compute);
  const eta = train > 0 ? `~${((m.compute - run.progress) / train).toFixed(1)} quarters left` : 'stalled: no training compute';
  $('airun').innerHTML = `<b>${m.name}</b> · ${(f * 100).toFixed(0)}% · <span class="muted">${eta}</span><div class="bar"><i style="width:${f * 100}%"></i></div>`;
}
function renderAI() {
  renderAIRun();
  $('aimodels').innerHTML = MODELS.map((m, i) => {
    const err = trainError(game, i);
    return `<div class="upgrade"><div><b>${m.name}</b><br><small class="muted">${m.compute.toLocaleString()} TFLOPS·quarters · earns ${money(m.revenue)}/q when new</small></div>
      <button data-train="${i}" ${err ? `disabled title="${err}"` : ''}>Train · ${money(m.cost)}</button></div>`;
  }).join('');
  $('aideployed').innerHTML = game.ai.models.map(m => `<div>${MODELS[m.tier].name} <span class="muted">· ${money(modelRevenue(m))}/q · ${m.age}q old</span></div>`).join('')
    || '<p class="muted">None yet. Models lose value as they age, so keep training new ones.</p>';
}
$('aimodels').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-train]');
  if (!b) return;
  $('aerr').textContent = startTraining(game, Number(b.dataset.train)) ?? '';
  save(); refresh();
});

$('looks').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-skin]');
  if (!b) return;
  game.ceoSkin = Number(b.dataset.skin);
  save(); refresh();
});
$('rd').addEventListener('input', e => {
  game.rdBudget = Number((e.target as HTMLInputElement).value) * 1e6;
  $('rdv').textContent = money(game.rdBudget);
  save();
});

function renderMarket() {
  $('products').innerHTML = game.products.length
    ? '<table><tr><th>Product</th><th>Price</th><th>Cost</th><th>vs rival</th><th>Units</th><th>Profit</th></tr>' +
      game.products.map((p, i) => {
        const ps = evalFor(game, p.design);
        return `<tr><td>${p.name}<br><small class="muted">${SEGS[p.seg].label}</small></td>
          <td><input type="number" min="1" value="${p.price}" data-price="${i}" aria-label="Price of ${p.name}" /></td>
          <td>${money(ps.unitCost)}</td><td>${(score(ps, p.seg) / rivalScore(p.seg, game.q)).toFixed(2)}×</td>
          <td>${p.lastUnits.toLocaleString()}</td><td>${money(p.lastProfit)}</td></tr>`;
      }).join('') + '</table><p class="muted">Rivals improve every quarter: replace old chips with new designs.</p>'
    : '<p class="muted">No products yet. Open Design, build an architecture and start a design project.</p>';
}
$('products').addEventListener('change', e => {
  const input = (e.target as HTMLElement).closest<HTMLInputElement>('[data-price]');
  const price = Number(input?.value);
  if (input && price > 0) { game.products[Number(input.dataset.price)].price = price; save(); }
});

function renderNews() { $('log').innerHTML = game.log.slice(0, 30).map(l => `<li>${l}</li>`).join(''); }
$('new').addEventListener('click', () => {
  if (!confirm('Start a new game? Your current company will be lost.')) return;
  game = newGame(); design = { ...DEFAULT_DESIGN };
  save(); resetLaunchFields(); designChanged(); refresh();
});

function renderPanels() {
  if (tab === 'design') { syncControls(); renderDesign(); }
  if (tab === 'team') renderTeam();
  if (tab === 'upgrades') renderUpgrades();
  if (tab === 'market') renderMarket();
  if (tab === 'news') renderNews();
  if (tab === 'fab') renderFab();
  if (tab === 'dc') renderDC();
  if (tab === 'ai') renderAI();
}

// ---- HUD & real-time loop ------------------------------------------------------------
let seenLog = game.log.length + game.log[0];
function toast(msg: string) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  $('toasts').prepend(el);
  setTimeout(() => el.remove(), 6000);
}

function renderHud() {
  const r = rates(game);
  $('date').textContent = dateLabel(game.q);
  $('qfill').style.width = `${game.qProgress * 100}%`;
  $('cash').textContent = money(game.cash);
  $('ep').textContent = `${r.ep.toFixed(0)} EP/q`;
  $('rp').textContent = `${game.rp.toFixed(0)} RP`;
  const p = game.project, banner = $('project');
  banner.hidden = !p && !game.over;
  if (game.over) banner.innerHTML = `<b style="color:#ff6b8b">${game.over}</b> · open News to start again`;
  else if (p) {
    const f = Math.min(1, p.progress / p.effort);
    banner.innerHTML = `Designing <b>${p.name}</b> for ${SEGS[p.seg].label} · ${(f * 100).toFixed(0)}% · ${p.progress.toFixed(0)}/${p.effort} EP
      <div class="bar"><i style="width:${f * 100}%"></i></div>`;
  }
}

function refresh() {
  office.sync(game);
  renderHud();
  renderPanels();
}

let wallClock = 0, saveClock = 0;
const STEP = 0.2;
setInterval(() => {
  if (speed > 0 && !game.over) tick(game, (STEP / QUARTER_SECONDS) * speed);
  const key = game.log.length + game.log[0];
  if (key !== seenLog) {
    toast(game.log[0]);
    seenLog = key;
    if (tab === 'design') syncControls(); // unlocks may have arrived
    if (tab !== 'design') renderPanels(); // don't rebuild the form the player is typing into
    else renderDesign();
  }
  office.sync(game);
  renderHud();
  if (tab === 'ai') renderAIRun(); // live progress
  if ((wallClock += STEP) >= 0.5) { wallClock = 0; office.drawWall(game, design, evalFor(game, design)); }
  if ((saveClock += STEP) >= 3) { saveClock = 0; save(); }
}, STEP * 1000);

resetLaunchFields();
designChanged();
refresh();
office.drawWall(game, design, evalFor(game, design));

// installable PWA + offline play; only in the built game, so the dev server never serves stale files
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);

// ---- Update button: every build has a new hashed script name, so compare ours with the live page's ----
const BUILD_RE = /assets\/index-[\w-]+\.js/;
const myBuild = [...document.scripts].map(s => s.src.match(BUILD_RE)?.[0]).find(Boolean);
const updateBtn = $<HTMLButtonElement>('update');
$('version').textContent = myBuild ? `Version ${myBuild.slice(13, -3)}` : 'Development version';
// returns true when a newer build is live; the button pulses then
async function checkForUpdate(manual = false) {
  if (!myBuild) { if (manual) toast('Updates are checked in the installed game, not the dev server'); return false; }
  try {
    const html = await (await fetch(`${import.meta.env.BASE_URL}?check=${Date.now()}`, { cache: 'no-store' })).text();
    const live = html.match(BUILD_RE)?.[0];
    if (live && live !== myBuild) {
      if (!updateBtn.classList.contains('ready')) toast('A new version is available: tap ⟳ Update');
      updateBtn.classList.add('ready');
      updateBtn.textContent = '⟳ Update now';
      return true;
    }
    if (manual) toast('You have the latest version');
  } catch {
    if (manual) toast('Offline: cannot check for updates right now');
  }
  return false;
}
updateBtn.addEventListener('click', async () => {
  updateBtn.textContent = 'Checking…';
  if (updateBtn.classList.contains('ready') || await checkForUpdate(true)) {
    save(); // progress is kept across the reload
    updateBtn.textContent = 'Updating…';
    location.reload();
  } else updateBtn.textContent = '⟳ Update';
});
$('checkUpdate').addEventListener('click', () => checkForUpdate(true));
checkForUpdate();
setInterval(checkForUpdate, 10 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
