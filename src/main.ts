import { createWorld } from './world.ts';
import { PROCESSES, STATION_INFO } from './process.ts';
import { MODELS } from './tools3d.ts';
import { marketHtml, talentHtml, stationExtras, financeHtml, logo, esc, stockSort, MARKS } from './bizui.ts';
import { shopHtml, shopAct } from './shop.ts';
import { missionsHtml, missionAct, attention, MILESTONES } from './missions.ts';
import { listDivision, takePrivate, buyPct, ownPct, type Div } from './finance.ts';
import { apply as applyDecision, setPower } from './execs.ts';
import { companyValue, borrow, repay, raise, goPublic, secondary, buyback, buyStock, sellStock, dateText, quarterOf, quarterName, SPEEDS, year } from './finance.ts';
import { saleMult, candidates, hire, fire, maxTraits, buySub, train, buyLicence, study, ROLE_NAME, MODEL_SIZES, type Seg, type Role, type ModelSize } from './biz.ts';
import {
  newGame, loadGame, tick, objective, whCap, whStock, buyUpgrade, upCost, upAvailable, price, carryCap, dcIncome, fmt,
  KEYS, inCap, outCap, cycleTime, offlineEarn, OFFLINE_CAP, archPhase, ARCH_PHASES, ROADMAP, RESEARCH, TRACKS, resCost, resYear, buyResearch, labRP, rpRate, DC_RP, secRP, dcBots, botCap, unlocked, unlockRP, type Track, lithoTier, LITHO_TIERS, NODE_BONUS, ZONES, ITEMS, UPGRADES, UP_KEYS, STATIONS, SELLABLE, type Game, type Up, type Key, type Item,
} from './game.ts';

const SAVE_KEY = 'gpu-tycoon-carry-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let game: Game;
try { const s = localStorage.getItem(SAVE_KEY); game = s ? loadGame(JSON.parse(s)) : newGame(); } catch { game = newGame(); }
let leaving = false; // set while resetting or loading a slot, so the page can't save the old game on its way out
const save = () => { if (!leaving) { game.savedAt = Date.now(); localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } };
/** Pay what the factory earned while the game was closed or in the background (over a minute away). */
const awayPay = () => {
  const secs = game.savedAt ? (Date.now() - game.savedAt) / 1000 : 0;
  if (secs < 60) return;
  const e = offlineEarn(game, secs), h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60);
  if (e >= 1) setTimeout(() => toast(`While you were away (${h ? `${h}h ` : ''}${m}m) your factory earned $${fmt(e)}${secs > OFFLINE_CAP ? ' (8 h max)' : ''}`), 600);
  save();
};

function toast(msg: string) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  $('toasts').prepend(el);
  setTimeout(() => el.remove(), 4000);
}

let paused = false;
const world = createWorld($('stage'), game, {
  paused: () => paused,
  onSell() { renderHud(); },
  onChange() { renderHud(); },
  onStation(k) { showStation(k); },
  onProcess(sec, j, k) { procKey = k; void showProcess(sec, j); },
  onUnlock(z) { toast(`${ZONES[z].name} unlocked! +${fmt(unlockRP(z))} research points`); world.sync(); save(); renderHud(); },
});

// ---- HUD ----
let modelsSeen = game.biz.models.length; // announce each model the lab releases
function renderHud() {
  if (game.biz.models.length > modelsSeen) { const m = game.biz.models[game.biz.models.length - 1]; modelsSeen = game.biz.models.length; toast(`🧠 Your lab released ${m.name} (${m.open ? 'open weights' : 'closed API'}), quality ${m.q}`); }
  if (game.miss.news) { toast(game.miss.news); game.miss.news = undefined; }
  document.querySelector('[data-open="missions"]')!.classList.toggle('can', attention(game));
  if (!$('missions').hidden) setHtml('missionList', missionsHtml(game, it => world.thumb(it)));
  if (game.fin.news) { toast(`🆕 ${game.fin.news} just listed on the stock market: buy in from the stock table`); game.fin.news = undefined; }
  $('cash').textContent = `$${fmt(game.cash)}`;
  $('goal').textContent = objective(game);
  const next = ZONES[game.zone + 1];
  $('zoneName').textContent = next ? `Next: ${next.name}` : 'All areas unlocked';
  $('zoneCost').textContent = next ? `$${fmt(next.cost)}` : game.dc ? `+$${fmt(dcIncome(game))}/s` : '';
  $('zoneFill').style.width = next ? `${Math.min(100, (game.cash + game.unlockPaid) / next.cost * 100)}%` : '100%';
  $('carry').textContent = game.carry.length ? `${game.carry.length}/${carryCap(game)}` : '';
  // operating income, as in CPU vs GPU (revenue minus production, power, marketing, executives and R&D)
  const op = game.fin.opPS;
  $('marketPill').innerHTML = `<span><small>Op. income</small> <b class="${op >= 0 ? 'up' : 'down'}">${op < 0 ? '−' : '+'}$${fmt(Math.abs(op))}/s</b></span><span><small>Revenue</small> <b>$${fmt(game.fin.revPS)}/s</b></span><span><small>Net worth</small> <b>$${fmt(companyValue(game))}</b></span>`; // what the company is worth: cash − debt + value of its earnings
  const canBuy = UP_KEYS.some(u => upAvailable(game, u) && game.up[u] < UPGRADES[u].max && game.cash >= upCost(game, u));
  document.querySelector('[data-open="upgrades"]')!.classList.toggle('can', canBuy);
  if (!$('upgrades').hidden) renderUpgrades();
  if (!$('robots').hidden) renderRobots();
  if (!$('stock').hidden) renderStock();
  if (!$('market').hidden) renderMarket();
  if (!$('talent').hidden) setHtml('talentList', talentHtml(game));
  if (!$('finance').hidden && document.activeElement?.id !== 'bpctIn') setHtml('financeList', financeHtml(game)); // don't redraw under a typed percentage
  if (!$('shop').hidden) setHtml('shopList', shopHtml(game));
  $('date').innerHTML = `<small>Speed <em>${SPEEDS[game.fin.speed]}×</em></small><b>${dateText(game)}</b>`;
  if (!$('stInfo').hidden && stKey) setHtml('stExtra', stationExtras(game, stKey, subPic));
  if (!$('plan').hidden) renderPlan();
  if (!$('research').hidden) renderResearch();
}

/** Replace a list's HTML only when it changed, so buttons keep working while the HUD refreshes. */
function setHtml(id: string, html: string) { const el = $(id); if (el.dataset.html !== html) { const top = el.scrollTop; el.innerHTML = html; el.dataset.html = html; el.scrollTop = top; } }
function renderPlan() {
  const now = archPhase(game);
  const html = ARCH_PHASES.map((p, i) => {
    const state = i < now ? 'done' : i === now ? 'now' : '';
    const tag = i < now ? '✓ Done' : i === now ? 'In progress' : `Lab Lv ${i * 2 + 1}`;
    return `<div class="phase ${state}"><b>${i + 1}. ${p.name}</b><em>${tag}</em>
      <small>${p.work}</small>
      <span class="facts"><span>🖥 ${p.stations} workstations</span><span>🔬 ${p.labs} research lab${p.labs > 1 ? 's' : ''} (${p.lab})</span><span>👥 ~${p.team} engineers</span><span>⏱ ${p.months} months</span></span></div>`;
  }).join('');
  const list = $('planList');
  if (list.dataset.html !== html) { const top = list.scrollTop; list.innerHTML = html; list.dataset.html = html; list.scrollTop = top; } // keep your place after a buy
}

const VIEW_SPECS: Record<string, string> = {
  card: '132 SMs · tensor cores · 50 MB L2 cache · 6 HBM3 stacks · PCIe 5.0 x16',  // replaced on open by the researched generation
  board: 'Bare board: 16+3 phase power delivery (VRM), GPU package, PCIe 5.0 edge connector',
  chip: '<b style="color:#00e5ff">Cyan</b> = reads: HBM stack → memory controller at the die edge → L2 cache → an SM\'s tensor cores. <b style="color:#ff2bd6">Magenta</b> = results written back. Packets from the card edge come from the host CPU over PCIe.',
  cpu: 'CPU, lid removed: 2 core dies (8 cores, L1/L2 each, shared L3) + 1 I/O die. <b style="color:#00e5ff">Cyan</b> = DDR5 memory → memory controller → fabric → core. <b style="color:#ff2bd6">Magenta</b> = writes back. Same fab steps as the GPU; chiplets keep each die small for better yield.',
};
const RES_ICON: Record<Track, string> = { gpu: '🖥️', hbm: '🧱', sw: '💻', cpu: '🔲', robot: '🤖', fab: '🧪', model: '🧠', quantum: '⚛️', future: '🚀', mobile: '📱', net: '🔀', auto: '🚗', space: '🛰️', bio: '🧬', logistics: '📦', pack: '🧩', mem: '💾', equip: '🔭', eda: '📐', cloud: '☁️', games: '🎮', security: '🛡️', os: '🪟', apps: '📲', data: '🗃️', asic: '🔧', devtools: '🛠️', systems: '🗄️', energy: '⚡', phones: '📲', laptops: '💻', drones: '🚁', servers: '🖥️', batteries: '🔋', nuclear: '☢️', robotaxi: '🚕', xr: '🥽', iot: '🔌', agents: '🤖', streaming: '📺' };
function renderResearch() {
  $('rpInfo').innerHTML = `<b>🔬 ${fmt(game.rp)} research points</b> (a second currency, earned by GPUs and every section's R&D team) · +${(rpRate(game)).toFixed(1)}/s<br>`
    + `${game.dc} data centre GPUs earn ${DC_RP} each per second · section R&D teams earn ${fmt(secRP(game))}/s · each new sector and section upgrade adds 1 point per $1,000 spent` + (game.zone >= STATIONS.lab.zone ? ` · ${game.lab} lab GPUs earn ${fmt(labRP(game))}/s` : ` · the ${ZONES[STATIONS.lab.zone].name} earns 10× more per GPU`);
  const html = TRACKS.map((t: Track) => {
    const R = RESEARCH[t], i = game.res[t], cur = R.tiers[i], next = R.tiers[i + 1], c = resCost(game, t);
    const btn = !next ? '<button class="buy max" disabled>Max</button>'
      : `<button class="buy" data-res="${t}" ${game.rp < c.rp || game.cash < c.cash || year(game) < resYear(t, i + 1) ? 'disabled' : ''}>🔬 ${fmt(c.rp)} pts<br>+ $${fmt(c.cash)}</button>`;
    return `<div class="up-row">${(img => img ? `<img src="${img}" alt="">` : `<span class="img res-ico">${RES_ICON[t]}</span>`)(world.thumb(`res:${t}`))}<div class="up-info"><b>${R.name}: ${cur.name}</b><small>${cur.spec}</small>
      ${next ? `<em class="tier next">Next: ${next.name} · ${next.spec}${year(game) < resYear(t, i + 1) ? ` <b class="down">(from ${Math.floor(resYear(t, i + 1))})</b>` : ''}</em>` : ''}<em class="tier">Boosts ${R.effect}</em>
      <span class="lvl">Tier ${i + 1}/${R.tiers.length}${R.tiers.length <= 12 ? `<span class="pips">${R.tiers.slice(1).map((_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('')}</span>` : ''}</span>
      <details class="roadmap"><summary>Full roadmap</summary>${R.tiers.map((x, k) => `<small class="${k <= i ? 'done' : ''}">${k <= i ? '✓' : Math.floor(resYear(t, k))} · <b>${x.name}</b> — ${x.spec}</small>`).join('')}</details></div>${btn}</div>`;
  }).join('');
  const list = $('resList');
  if (list.dataset.html !== html) { const top = list.scrollTop; list.innerHTML = html; list.dataset.html = html; list.scrollTop = top; } // keep your place after a buy
}
$('resList').addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-res]')?.dataset.res as Track | undefined;
  if (t && buyResearch(game, t)) { toast(`Researched ${RESEARCH[t].tiers[game.res[t]].name}`); save(); renderHud(); }
});

let stKey: Key | null = null;
function showStation(k: Key) {
  stKey = k;
  const def = STATIONS[k], info = STATION_INFO[k];
  const ins = Object.entries(def.needs).map(([it, n]) => `${n} ${ITEMS[it as Item].name}`).join(' + ') || 'nothing';
  const out = def.makes ? `${def.n} ${ITEMS[def.makes].name} (sells for $${fmt(price(game, def.makes))} each)` : k === 'dc' ? `$${fmt(dcIncome(game))}/s rent` : k === 'warehouse' ? `Stores ${whStock(game)}/${whCap(game)} products for online orders` : `${fmt(labRP(game))} research points/s`;
  $('stTitle').textContent = k === 'litho' ? LITHO_TIERS[lithoTier(game)].name : def.name;
  $('stBody').innerHTML = `<p><b>${info.does}</b></p>
    <div class="mk-row"><b>Takes in</b><span>${ins}</span><span></span></div>
    <div class="mk-row"><b>Makes</b><span>${out}</span><span></span></div>
    ${def.makes ? `<div class="mk-row"><b>Speed</b><span>every ${cycleTime(game, k).toFixed(1)} s · Lv ${game.up[k] + 1}</span><span></span></div>` : ''}
    <h3>In the real world</h3><p class="muted" style="font-size:14px">${info.real}</p>
    ${STATIONS[k].makes ? moreBtn(k) : ''}
    ${info.proc >= 0 ? `<button class="row" id="stMore">Read every step: ${PROCESSES[info.proc].name}</button>` : ''}<div id="stExtra"></div>`;
  setHtml('stExtra', stationExtras(game, k, subPic));
  const mb = document.getElementById('stMoreN');
  if (mb) mb.onclick = () => { if (buyUpgrade(game, `${k}N`)) { toast(`New ${k === 'litho' ? 'scanner' : 'line'} installed at ${STATIONS[k].name}`); world.sync(); save(); renderHud(); showStation(k); } };
  const more = document.getElementById('stMore');
  if (more) more.onclick = () => {
    $('stInfo').hidden = true;
    open('howto');
    const d = $('procList').children[info.proc] as HTMLDetailsElement;
    d.open = true; d.scrollIntoView({ block: 'start' });
  };
  open('stInfo');
}

// ---- full-screen GPU viewer (its 3D code loads on first open) ----
let viewer: Awaited<ReturnType<typeof import('./viewer.ts')['createViewer']>> | undefined;
const loadViewer = async () => viewer ??= (await import('./viewer.ts')).createViewer($('gpuStage'), (name, text) => { $('gpuInfo').innerHTML = `<b>${name}</b><span>${text}</span>`; $('gpuInfo').hidden = false; });
/** Product mode (the showroom) or process mode (one machine of a production line, opened by tapping it on the floor). */
const viewerMode = (proc: boolean) => {
  $('gpuView').hidden = false; $('gpuInfo').hidden = true;
  document.querySelector<HTMLElement>('#gpuView .views:not(.steps)')!.hidden = proc; $('procSteps').hidden = $('procUp').hidden = !proc;
  if (!proc) $('gpuTitle').textContent = 'Product showroom';
};
// the section a tapped machine belongs to: its upgrades are one tap away from the machine's explanation
let procKey: Key = 'arch';
$('procUp').addEventListener('click', () => { $('gpuView').hidden = true; viewer?.stop(); showStation(procKey); });
const clean = (t: string) => t.replace(/\s*\(.*?\)/g, '');
/** Explain one process step: its machine in 3D, what goes in, what it does, what comes out, and the whole line as tappable steps. */
async function showProcess(sec: number, j: number) {
  const p = PROCESSES[sec], [title, text, key] = p.steps[j], make = MODELS[key];
  if (!make) return;
  viewerMode(true);
  const v = await loadViewer(); v.start();
  const prev = p.steps[j - 1], next = p.steps[j + 1];
  v.showModel(make(), [
    { name: `In: ${prev ? clean(prev[0]) : 'start of the line'}`, text: prev ? `Arrives from the step before: ${prev[1]}` : p.intro },
    { name: title, text },
    { name: `Out: ${next ? clean(next[0]) : 'next section'}`, text: next ? `Goes on to the next step: ${next[1]}` : 'The finished output leaves this section and is carried to the next one on the factory floor.' },
  ]);
  $('gpuTitle').textContent = clean(title);
  $('gpuSpecs').innerHTML = `<b>${p.name.replace(/^\d+\.\s*/, '')} · step ${j + 1} of ${p.steps.length}</b><br>${text}`;
  $('procSteps').innerHTML = p.steps.map(([t], i) => `<button data-proc="${sec}:${i}" class="${i === j ? 'on' : ''}">${i + 1}. ${clean(t)}</button>`).join('<span class="arrow">→</span>');
  $('procSteps').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
$('procSteps').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-proc]');
  if (b) { const [s, i] = b.dataset.proc!.split(':'); void showProcess(+s, +i); }
});
$('gpuBtn').addEventListener('click', async () => {
  viewerMode(false);
  VIEW_SPECS.card = `${RESEARCH.gpu.tiers[game.res.gpu].name}: ${RESEARCH.gpu.tiers[game.res.gpu].spec}`;
  const v = await loadViewer(); v.start();
  const on = document.querySelector<HTMLElement>('#gpuView .views:not(.steps) .on')?.dataset.view ?? 'card'; // back from a machine to the product
  const spec = v.show(on as import('./viewer.ts').View);
  $('gpuSpecs').innerHTML = VIEW_SPECS[on] ?? spec;
});
$('gpuClose').addEventListener('click', () => { $('gpuView').hidden = true; viewer?.stop(); });
document.querySelector('#gpuView .views')!.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
  if (!b || !viewer) return;
  const spec = viewer.show(b.dataset.view as import('./viewer.ts').View);
  $('gpuSpecs').innerHTML = VIEW_SPECS[b.dataset.view!] ?? spec;
  $('gpuInfo').hidden = true;
  document.querySelectorAll('#gpuView [data-view]').forEach(x => x.classList.toggle('on', x === b));
});

const GENERAL: Up[] = ['carry', 'speed'], ROBOTICS: Up[] = ['bots', 'botsw'];
const DESC = {
  arch: 'Faster photomasks, more engineers', wafers: 'Faster wafer deliveries', litho: '+1x wafers per exposure, faster', lithoN: 'Another scanner beside the first: one more wafer every cycle', assemblyN: 'Another card assembly line beside the first: one more batch of graphics cards every cycle, and bigger chip and card bins',
  dicer: '+1x GPU chips per wafer, and faster', assembly: '+1x graphics cards per run, and faster', dc: '+15% data centre income', cpufab: 'Faster CPU production', mcufab: 'Faster microcontroller production', socfab: 'Faster phone chip production', mobo: 'Faster motherboard production', pcline: 'Faster gaming PC assembly', robots: 'Faster humanoid assembly', lab: '+20% research points', qfab: 'Faster quantum computer builds', xr: 'Faster AR glasses assembly', net: 'Faster network switch builds', auto: 'Faster self-driving computer builds', soft: 'More software licences, faster', stream: 'More streaming subscribers per rack', memfab: 'More memory chips, and a bigger boost to your GPUs', equip: 'More tools, and a bigger boost to your fabs', eda: 'More licences, and more research points', games: 'More games, and more graphics card and PC sales', enginefab: 'Faster rocket engine production', boosterfab: 'Faster booster production', satfab: 'Faster satellite production', launch: 'More launches and subscribers', neuro: 'Faster brain implant production', bionics: 'Faster bionic limb production', secops: 'More cybersecurity customers', biotech: 'More medicines found', phonefab: 'More smartphones', laptopline: 'More laptops', dronefab: 'More drones', serverfab: 'More AI server racks', solarfab: 'More solar panels', batteryfab: 'More battery packs', reactor: 'More reactors', robotaxi: 'More robotaxi rides', warehouse: '+200 storage slots for products waiting for online orders',
  carry: 'Carry more items', speed: 'Walk faster', workers: 'Workers carry items for you', wspeed: 'Workers walk faster and carry more', wcarry: 'Each worker carries 2 more items',
  bwMask: 'Write your own photomasks instead of waiting on Photronics or Toppan: +1× photomasks per run, −10% running cost', bwSilicon: 'Refine sand into polysilicon and grow your own ingots, like Shin-Etsu and SUMCO: +1× wafers per run, −10% running cost',
  bwResist: 'Make your own photoresist and EUV mask blanks, like JSR and Hoya: +1× patterned wafers per run, −10% running cost', bwSubstrate: 'Make your own ABF substrates and run your own CoWoS packaging: +1× GPU chips per run, −10% running cost',
  bwHbm: 'Stack your own HBM and make your own board parts, like SK hynix and Foxconn: +1× graphics cards per run, −10% running cost',
  bots: 'Autonomous floor robots that carry items between stations (the only haulers on the floor)', botsw: 'Fleet software: robots drive 10% faster and carry 25 more items',
} as Record<Up, string>;
for (const u of UP_KEYS) DESC[u] ??= 'Another machine beside the first: one more batch every cycle, and bigger input and output bins';
/** Station pop-up button: buy one more machine (scanner or line) for a section. */
function moreBtn(k: Key) {
  const u = `${k}N` as Up, n = game.up[u], m = UPGRADES[u].max, what = k === 'litho' ? 'scanner' : 'line';
  return `<button class="row" id="stMoreN" ${n >= m || game.cash < upCost(game, u) ? 'disabled' : ''}>${n >= m ? `All ${m + 1} ${what}s built` : `➕ Buy another ${what} ($${fmt(upCost(game, u))}) · now ${n + 1}`}</button>`;
}
function lithoNote() {
  const t = lithoTier(game), next = LITHO_TIERS[t + 1];
  return `<em class="tier">${LITHO_TIERS[t].spec}${t ? ` · chips +${t * NODE_BONUS * 100}%` : ''}</em>`
    + (next ? `<em class="tier next">Next: ${next.name} at Lv ${next.from + 1} (+${NODE_BONUS * 100}% chip value)</em>` : '');
}
const upRow = (u: Up) => {
    const lvl = game.up[u], max = UPGRADES[u].max, c = upCost(game, u);
    const btn = lvl >= max ? '<button class="buy max" disabled>Max</button>' : `<button class="buy" data-buy="${u}" ${game.cash < c ? 'disabled' : ''}>$${fmt(c)}</button>`;
    const img = world.thumb(u);
    const name = u === 'litho' ? LITHO_TIERS[lithoTier(game)].name : UPGRADES[u].name;
    return `<div class="up-row">${img ? `<img src="${img}" alt="">` : '<span class="img"></span>'}<div class="up-info"><b>${name}</b><small>${DESC[u]}${u in STATIONS && STATIONS[u as Key].makes && !['litho', 'dicer', 'assembly'].includes(u) ? ` · +1× output per run (now ×${1 + game.up[u]})` : ''}</small>${u === 'litho' ? lithoNote() : ''}
      <span class="lvl">Lv ${lvl + 1}/${max + 1}${max > 12 ? `<span class="track miss"><i style="width:${lvl / max * 100}%"></i></span>` : `<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span>`}</span></div>${u === 'bots' && lvl < max ? `<div class="row-btns col">${btn}<button class="buy sm ghost" data-buy="bots" data-n="10" ${game.cash < c ? 'disabled' : ''}>+10</button></div>` : btn}</div>`;
};
const shown = (u: Up) => upAvailable(game, u) || game.up[u] >= UPGRADES[u].max;
function renderUpgrades() {
  const row = upRow;
  const stations = UP_KEYS.filter(u => !GENERAL.includes(u) && !ROBOTICS.includes(u) && upAvailable(game, u));
  const extra = stations.filter(u => u.endsWith('N') && u.slice(0, -1) in STATIONS);
  const html = `<h3>Production</h3>${stations.filter(u => !extra.includes(u)).map(row).join('')}<h3>Extra machines</h3><p class="muted">Each one adds another machine beside the first: one more batch every cycle.</p>${extra.map(row).join('')}<p class="muted">🤖 Factory robots are in the <b>Robots</b> tab.</p><h3>Team</h3>${GENERAL.filter(shown).map(row).join('')}`;
  const list = $('upList');
  if (list.dataset.html !== html) { const top = list.scrollTop; list.innerHTML = html; list.dataset.html = html; list.scrollTop = top; } // keep your place after a buy
}
/** Stock tab: every open section's input bins and finished products, and why it is stopped. */
function renderStock() {
  const rows = KEYS.filter(k => unlocked(game, k)).sort((a, b) => STATIONS[a].zone - STATIONS[b].zone).map(k => {
    const d = STATIONS[k], s = game.st[k];
    if (k === 'dc' || k === 'lab') return `<tr><td><b>${d.name}</b><br><small class="up">${k === 'dc' ? 'earning rent' : 'training and researching'}</small></td><td>${fmt(k === 'dc' ? game.dc : game.lab)} GPUs racked</td><td>·</td></tr>`;
    if (k === 'warehouse') { const w = Object.entries(s.inbox).filter(([, n]) => n).map(([it, n]) => `${ITEMS[it as Item].name} ${fmt(n!)}`).join(', '); return `<tr><td><b>${d.name}</b><br><small class="muted">for online orders</small></td><td>${w || 'empty'}</td><td>${fmt(whStock(game))}/${fmt(whCap(game))}</td></tr>`; }
    const cap = inCap(game, k), ins = Object.entries(d.needs).map(([it, n]) => { const have = s.inbox[it as Item] ?? 0; return `<span class="${have < n! ? 'down' : ''}">${ITEMS[it as Item].name} ${fmt(have)}/${fmt(cap)}</span>`; }).join('<br>');
    const short = Object.entries(d.needs).filter(([it, n]) => (s.inbox[it as Item] ?? 0) < n!).map(([it]) => ITEMS[it as Item].name), full = s.out >= outCap(game, k) * 0.95;
    const status = short.length ? `<span class="down">waiting for ${short.join(', ')}</span>` : full ? '<span class="down">output full: needs collecting</span>' : '<span class="up">working</span>';
    return `<tr><td><b>${d.name}</b><br><small>${status}</small></td><td>${ins || '<span class="muted">no inputs</span>'}</td><td>${ITEMS[d.makes!].name}<br><b>${fmt(s.out)}/${fmt(outCap(game, k))}</b></td></tr>`;
  }).join('');
  setHtml('stockList', `<p class="muted">Every open section: what is in its input bins (red = not enough for the next batch), finished products waiting to be collected, and whether it is working.</p><div class="stkw"><table class="stk stock"><thead><tr><th>Section</th><th>Inputs</th><th>Products</th></tr></thead><tbody>${rows}</tbody></table></div>`);
}
/** Robots tab: fleet upgrades, data centre robots and what every robot is doing. */
function renderRobots() {
  const fleet = ROBOTICS.filter(shown);
  if (!fleet.length) return setHtml('robotList', '<p class="muted">Unlock Chip Manufacturing to buy IoT factory robots.</p>');
  const n = game.up.bots, d = dcBots(game), jobs = world.robotJobs();
  const dcRow = unlocked(game, 'dc') && n ? `<div class="up-row"><img src="${world.thumb('dc')}" alt=""><div class="up-info"><b>Data centre robots: ${d} of ${n}</b><small>Only carry graphics cards from Card assembly to the data centre (${fmt(game.dc)} GPUs racked). The other ${n - d} robots work every other section.</small></div>
    <div class="row-btns">${[-5, -1, 1, 5].map(s => `<button class="buy sm${s < 0 ? ' ghost' : ''}" data-dcbots="${s}" ${(s < 0 ? d > 0 : d < n) ? '' : 'disabled'}>${s > 0 ? '+' : '−'}${Math.abs(s)}</button>`).join('')}</div></div>` : '';
  const work = Object.entries(jobs).sort((a, b) => b[1] - a[1]).map(([k, c]) => `<small>• <b>${c}</b> ${k === 'dcbots' ? 'Card assembly → Data centre (dedicated)' : k === 'idle' ? 'waiting' : `at ${STATIONS[k as Key].name}`}</small>`).join('');
  setHtml('robotList', `<h3>Fleet</h3><p class="muted">${n} robots, each carrying up to <b>${fmt(botCap(game))}</b> items.</p>${fleet.map(upRow).join('')}${dcRow ? `<h3>Dedicated</h3>${dcRow}` : ''}<h3>At work now</h3><div class="seg-card">${work || '<small class="muted">No robots yet.</small>'}</div>`);
}
$('robotList').addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-dcbots],[data-buy]');
  if (!t) return;
  if (t.dataset.dcbots) game.dcBots = Math.max(0, Math.min(game.up.bots, dcBots(game) + Number(t.dataset.dcbots)));
  else {
    let bought = 0;
    for (const want = Number(t.dataset.n ?? 1); bought < want && buyUpgrade(game, t.dataset.buy as Up); bought++);
    if (!bought) return;
  }
  world.sync(); save(); renderRobots(); renderHud();
});
$('upList').addEventListener('click', e => {
  const u = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]')?.dataset.buy as Up | undefined;
  if (u && buyUpgrade(game, u)) { world.sync(); save(); renderHud(); }
});
const subPic = (id: string) => world.thumb(`sub:${id}`);
function renderMarket() { setHtml('marketList', marketHtml(game)); }
// typed share of a company to buy (0.1% to 100%)
document.addEventListener('change', e => { const el = e.target as HTMLInputElement; if (el.id !== 'bpctIn') return; const v = +el.value; if (v >= 0.1 && v <= 100) { game.fin.buyPct = v / 100; toast(`Each Buy now gets ${v}% of the company`); save(); renderHud(); } else toast('Type a percentage from 0.1 to 100'); });
// one click handler for every business button (market, talent, station pop-up)
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-price],[data-mkt],[data-hire],[data-fire],[data-max],[data-sub],[data-train],[data-power],[data-budget],[data-fin],[data-speed],[data-dec],[data-autotrain],[data-ssort],[data-bpct],[data-ip],[data-study],[data-shop],[data-miss]');
  if (!b) return;
  const d = b.dataset;
  let msg = '';
  if (d.price) { const [seg, dir] = d.price.split(':'); const cur = game.biz.price[seg as Seg] ?? 1; game.biz.price[seg as Seg] = Math.round(Math.min(2, Math.max(0.5, cur + (dir === '+' ? 0.05 : -0.05))) * 100) / 100; }
  else if (d.mkt) game.biz.mkt = +d.mkt;
  else if (d.hire) { const [r, i] = d.hire.split(':'); const c = candidates(game, r as Role)[+i]; msg = c ? hire(game, c) || `${c.name} is your new ${ROLE_NAME[r as Role]}` : ''; }
  else if (d.fire) { fire(game, d.fire as Role); msg = 'Seat is vacant again'; }
  else if (d.max) msg = maxTraits(game, d.max as Role) || 'Coaching done: every skill is now 100';
  else if (d.sub) { const [k, id] = d.sub.split('.'); if (buySub(game, k as Key, id)) world.sync(); }
  else if (d.autotrain) game.biz.autoTrain = d.autotrain === 'on';
  else if (d.train) { const [s, o] = d.train.split(':'); msg = train(game, s as ModelSize, o === 'open') || `Training started: ${MODEL_SIZES[s as ModelSize].name}`; }
  else if (d.power) { const [r, p] = d.power.split(':'); const done = setPower(game, r as Role, p as 'advise' | 'act'); if (done.length) toast(`${r.toUpperCase()} carried out ${done.length} waiting decision${done.length > 1 ? 's' : ''}`); }
  else if (d.budget) { const [r, v] = d.budget.split(':'); const e = game.biz.execs[r as Role]; if (e) e.budget = +v; }
  else if (d.speed) game.fin.speed = +d.speed;
  else if (d.ip) msg = buyLicence(game, d.ip as Item) || 'IP licensed: you now make the best product';
  else if (d.shop) msg = shopAct(game, d.shop);
  else if (d.miss) msg = missionAct(game, d.miss);
  else if (d.study) msg = study(game, d.study as Item) || 'Product knowledge +5';
  else if (d.bpct) game.fin.buyPct = +d.bpct;
  else if (d.ssort) { stockSort.desc = stockSort.key === d.ssort ? !stockSort.desc : d.ssort !== 'sym'; stockSort.key = d.ssort as typeof stockSort.key; }
  else if (d.dec) { // HQ: approve or reject executives' decisions
    const [a, i] = d.dec.split(':'), p = game.biz.proposals;
    const pick = a === 'all' || a === 'none' ? p.splice(0) : p.splice(+i, 1);
    if (a === 'yes' || a === 'all') { const ok = pick.filter(x => applyDecision(game, x)); game.biz.execLog = [...ok.map(x => `${x.role.toUpperCase()}: ${x.text}`), ...game.biz.execLog].slice(0, 12); msg = ok.length ? `Approved ${ok.length}` : 'Could not be done any more'; }
    world.sync();
  }
  else if (d.fin) {
    const [a, x] = d.fin.split(':');
    msg = a === 'loan' ? borrow(game, +x) || 'Loan received' : a === 'repay' ? repay(game) || 'Debt repaid' : a === 'vc' ? raise(game) || 'Investment received'
      : a === 'ipo' ? goPublic(game, +x, +d.fin.split(':')[2]) || 'You are now listed on the stock market!'
      : a === 'div' ? listDivision(game, x as Div, +d.fin.split(':')[2]) || 'Division listed' : a === 'priv' ? takePrivate(game, x as Div) || 'Division is fully yours again' : a === 'offer' ? secondary(game) || 'Shares sold' : a === 'buyback' ? buyback(game) || 'Shares bought back'
      : a === 'buy' ? buyPct(game, x) || `You now own ${(ownPct(game, x) * 100).toFixed(1)}% of ${x}` : sellStock(game, x) || `Sold ${x}`;
  }
  if (msg) toast(msg);
  save(); renderHud();
});
// tap the date to change the game speed
$('date').addEventListener('click', () => { game.fin.speed = (game.fin.speed + 1) % SPEEDS.length; renderHud(); });
// a short report every quarter
let lastQ = quarterOf(game), qEarned = game.earned;
setInterval(() => {
  const q = quarterOf(game);
  if (q === lastQ) return;
  toast(`${quarterName(lastQ)} report: revenue $${fmt(game.earned - qEarned)}`);
  lastQ = q; qEarned = game.earned;
}, 1000);

// ---- modals ----
const open = (id: string) => { $(id).hidden = false; renderHud(); };
document.querySelectorAll<HTMLElement>('[data-open]').forEach(b => b.addEventListener('click', () => open(b.dataset.open!)));
// every screen's title carries the icon of the button that opens it
for (const [id, btn] of [...[...document.querySelectorAll<HTMLElement>('[data-open]')].map(b => [b.dataset.open!, b] as const), ['menu', $('menuBtn')] as const])
  document.querySelector(`#${id} .sheet header`)!.prepend(Object.assign(document.createElement('i'), { className: 'hico', innerHTML: btn.querySelector('svg')!.outerHTML }));
/** Top of the menu: your logo, names and the numbers that matter. */
function renderHero() {
  const b = game.biz, stat = (name: string, v: string) => `<span><small>${name}</small><b>${v}</b></span>`;
  $('menuHero').innerHTML = `<div class="who">${logo(b.company, b.logo ?? true)}<div><b>${esc(b.company)}</b><small>${esc(b.founder)} · ${dateText(game)}</small></div></div>
    <div class="stats">${stat('Net worth', `$${fmt(companyValue(game))}`)}${stat('Revenue', `$${fmt(game.fin.revPS)}/s`)}${stat('Areas open', `${game.zone + 1}/${ZONES.length}`)}${stat('Milestones', `${game.miss.claimed.length}/${MILESTONES.length}`)}</div>`;
}
$('menuBtn').addEventListener('click', () => {
  renderHero();
  $('menuPrices').innerHTML = SELLABLE.map(it => {
    const made = Object.values(STATIONS).some(s => s.makes === it && s.zone <= game.zone);
    const m = saleMult(game, it);
    return `<div class="mk-row"><b>${ITEMS[it].name}${made ? '' : ' <small class="muted">(locked)</small>'}</b><span>$${fmt(price(game, it))}</span><span class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)}</span></div>`;
  }).join('') + `<div class="mk-row"><b>Compute rental, per GPU</b><span>$${fmt(game.dc ? dcIncome(game) / game.dc : 0)}/s</span><span></span></div>`;
  open('menu');
});
$('procList').innerHTML = PROCESSES.map(p => `<details class="proc"><summary>${p.name}</summary><p class="muted">${p.intro}</p><ol>${p.steps.map(([t, d]) => `<li><b>${t}.</b> ${d}</li>`).join('')}</ol></details>`).join('');
$('roadmapBtn').addEventListener('click', () => {
  $('menu').hidden = true;
  const tag = { in: '✓ In game', part: '◐ Partly', todo: '○ Missing' };
  const all = ROADMAP.flatMap(r => r.steps), n = (st: string) => all.filter(x => x.s === st).length;
  $('roadmapSum').textContent = `${n('in')} in game · ${n('part')} partly · ${n('todo')} missing, of ${all.length} real steps`;
  $('roadmapList').innerHTML = ROADMAP.map(r => `<h3>${r.stage}</h3>` + r.steps.map(x =>
    `<div class="phase road-${x.s}"><b>${x.name}</b><em>${tag[x.s]}</em>${x.note || x.se ? `<span class="facts">${x.note ? `<span>${x.note}</span>` : ''}${x.se ? '<span>In Silicon Empire</span>' : ''}</span>` : ''}</div>`).join('')).join('');
  open('roadmap');
});
document.querySelectorAll<HTMLElement>('.modal').forEach(m => m.addEventListener('click', e => {
  if (e.target === m || (e.target as HTMLElement).closest('[data-close]')) m.hidden = true;
}));
$('addCash').addEventListener('click', () => { game.cash += 10_000_000; save(); toast('$10,000,000 added to your cash'); });
// restart with a fresh save; `leaving` stops the autosave, beforeunload and visibility handlers writing the old game back
const restart = (next: string | null) => { leaving = true; if (next) localStorage.setItem(SAVE_KEY, next); else localStorage.removeItem(SAVE_KEY); location.reload(); };
// reset needs a second tap (confirm() dialogs are blocked in some installed web apps)
let resetArmed = 0;
$('reset').addEventListener('click', () => {
  if (Date.now() - resetArmed < 4000) { restart(null); return; }
  resetArmed = Date.now();
  $('reset').textContent = '⚠️ Tap again to erase your progress and start over';
  setTimeout(() => { $('reset').textContent = '🔄 Reset game (start over)'; }, 4000);
});
// three save slots: save the current game into a slot, or load one (the current game is replaced)
const SLOTS = 3, slotKey = (i: number) => `${SAVE_KEY}-slot${i}`;
function renderSlots() {
  $('slots').innerHTML = Array.from({ length: SLOTS }, (_, i) => {
    let info = '<small class="muted">Empty</small>';
    try { const s = JSON.parse(localStorage.getItem(slotKey(i)) ?? 'null'); if (s) info = `<small>${s.label}</small><small class="muted">saved ${new Date(s.at).toLocaleString()}</small>`; } catch { /* broken slot shows as empty */ }
    const full = !!localStorage.getItem(slotKey(i));
    return `<div class="dec"><span><b>Slot ${i + 1}</b>${info}</span><button class="buy sm" data-slot="save:${i}">Save here</button><button class="buy sm ghost" data-slot="load:${i}" ${full ? '' : 'disabled'}>Load</button></div>`;
  }).join('');
}
$('slots').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]');
  if (!b) return;
  const [a, i] = b.dataset.slot!.split(':');
  if (a === 'save') {
    localStorage.setItem(slotKey(+i), JSON.stringify({ at: Date.now(), label: `${dateText(game)} · $${fmt(game.cash)} · ${ZONES[game.zone].name}`, game }));
    toast(`Saved to slot ${+i + 1}`); renderSlots();
  } else {
    try { const s = JSON.parse(localStorage.getItem(slotKey(+i))!); save(); s.game.savedAt = Date.now(); /* no offline pay for time the slot sat unused */ restart(JSON.stringify(s.game)); } catch { toast('That slot could not be read'); }
  }
});
$('menuBtn').addEventListener('click', renderSlots);
// company and founder names: filled when the menu opens, saved as you type (blank keeps the old name)
// your logo: an emoji (or your initials) on a colour, shown in the market and leaderboards
const LOGO_ICONS = ['', ...Object.keys(MARKS)], LOGO_COLORS = ['#b6ff00', '#00e5ff', '#ff2bd6', '#ffd34d', '#ff6b35', '#8b5cf6', '#e8edf2', '#1d4ed8', '#0f766e', '#d62839', '#14161a'];
function renderLogoPick() {
  const cur = game.biz.logo ?? { icon: '', color: LOGO_COLORS[0] };
  $('logoPick').innerHTML = `<span class="logo-now">${logo(game.biz.company, cur)}</span>`
    + `<span class="logo-row">${LOGO_ICONS.map(i => `<button data-logo-icon="${i}" class="${i === cur.icon ? 'on' : ''}" aria-label="${i || 'initials'}">${i ? `<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">${MARKS[i]}</svg>` : 'Aa'}</button>`).join('')}</span>`
    + `<span class="logo-row">${LOGO_COLORS.map(c => `<button data-logo-color="${c}" class="sw${c === cur.color ? ' on' : ''}" style="background:${c}" aria-label="colour"></button>`).join('')}</span>`;
}
$('logoPick').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-logo-icon],[data-logo-color]');
  if (!b) return;
  const cur = game.biz.logo ?? { icon: '', color: LOGO_COLORS[0] };
  game.biz.logo = { icon: b.dataset.logoIcon ?? cur.icon, color: b.dataset.logoColor ?? cur.color };
  save(); renderLogoPick(); renderHero();
});
$('menuBtn').addEventListener('click', renderLogoPick);
$('menuBtn').addEventListener('click', () => { ($('companyName') as HTMLInputElement).value = game.biz.company; ($('founderName') as HTMLInputElement).value = game.biz.founder; });
for (const [id, f] of [['companyName', 'company'], ['founderName', 'founder']] as const)
  $(id).addEventListener('input', e => { const v = (e.target as HTMLInputElement).value.trim(); if (v) { game.biz[f] = v.slice(0, 28); save(); renderHero(); } });

// ---- simulation clock ----
let hudT = 0;
$('pauseBtn').addEventListener('click', () => {
  paused = !paused;
  document.body.classList.toggle('paused', paused);
  $('pauseBtn').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  toast(paused ? '⏸ Paused' : '▶ Resumed');
});
setInterval(() => {
  if (paused) return;
  tick(game, 0.1);
  if ((hudT += 0.1) >= 0.5) {
    hudT = 0;
    renderHud();
  }
}, 100);
setInterval(save, 5000);
addEventListener('beforeunload', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else awayPay(); });
awayPay();
renderHud();
setTimeout(() => { $('hint').style.opacity = '0'; }, 12000);

// installable PWA + offline play; only in the built game, so the dev server never serves stale files
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
// dev server: drop any worker left by a built copy on this origin, its cache-first files would mix old CSS with new HTML
else if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => { if (rs.length) Promise.all([...rs.map(r => r.unregister()), caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k))))]).then(() => location.reload()); });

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
