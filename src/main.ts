import { createWorld } from './world.ts';
import {
  newGame, loadGame, tick, objective, buyUpgrade, upCost, upAvailable, price, carryCap, dcIncome, fmt,
  giveMillion, archPhase, ARCH_PHASES, lithoTier, LITHO_TIERS, NODE_BONUS, ZONES, ITEMS, UPGRADES, UP_KEYS, STATIONS, SELLABLE, type Game, type Up,
} from './game.ts';

const SAVE_KEY = 'gpu-tycoon-carry-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let game: Game;
try { const s = localStorage.getItem(SAVE_KEY); game = s ? loadGame(JSON.parse(s)) : newGame(); } catch { game = newGame(); }
if (giveMillion(game)) setTimeout(() => toast('$1,000,000 added to your cash'), 500);
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(game));

function toast(msg: string) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  $('toasts').prepend(el);
  setTimeout(() => el.remove(), 4000);
}

const world = createWorld($('stage'), game, {
  onSell() { renderHud(); },
  onChange() { renderHud(); },
  onUnlock(z) { toast(`${ZONES[z].name} unlocked!`); world.sync(); save(); renderHud(); },
});

// ---- HUD ----
const lastMult: Record<string, number> = {};
function renderHud() {
  $('cash').textContent = fmt(game.cash);
  $('goal').textContent = objective(game);
  const next = ZONES[game.zone + 1];
  $('zoneName').textContent = next ? `Next: ${next.name}` : 'All areas unlocked';
  $('zoneCost').textContent = next ? `$${fmt(next.cost)}` : game.dc ? `+$${fmt(dcIncome(game))}/s` : '';
  $('zoneFill').style.width = next ? `${Math.min(100, (game.cash + game.unlockPaid) / next.cost * 100)}%` : '100%';
  $('carry').textContent = game.carry.length ? `${game.carry.length}/${carryCap(game)}` : '';
  // the two most valuable items you can currently make
  const shown = SELLABLE.filter(it => Object.values(STATIONS).some(s => s.makes === it && s.zone <= game.zone)).slice(-2);
  $('marketPill').innerHTML = shown.map(it => {
    const m = game.market[it], dir = m >= (lastMult[it] ?? m) ? '▲' : '▼';
    return `<span>${ITEMS[it].name} <b class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)} ${dir}</b></span>`;
  }).join('');
  const canBuy = UP_KEYS.some(u => upAvailable(game, u) && game.up[u] < UPGRADES[u].max && game.cash >= upCost(game, u));
  document.querySelector('[data-open="upgrades"]')!.classList.toggle('can', canBuy);
  if (!$('upgrades').hidden) renderUpgrades();
  if (!$('market').hidden) renderMarket();
  if (!$('plan').hidden) renderPlan();
}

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
  if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }
}

// ---- full-screen GPU viewer (its 3D code loads on first open) ----
let viewer: Awaited<ReturnType<typeof import('./viewer.ts')['createViewer']>> | undefined;
$('gpuBtn').addEventListener('click', async () => {
  $('gpuView').hidden = false;
  viewer ??= (await import('./viewer.ts')).createViewer($('gpuStage'));
  viewer.start();
});
$('gpuClose').addEventListener('click', () => { $('gpuView').hidden = true; viewer?.stop(); });
document.querySelector('#gpuView .views')!.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
  if (!b || !viewer) return;
  viewer.show(b.dataset.view as 'card' | 'board' | 'chip');
  document.querySelectorAll('#gpuView [data-view]').forEach(x => x.classList.toggle('on', x === b));
});

const GENERAL: Up[] = ['carry', 'speed', 'workers', 'wspeed'], ROBOTICS: Up[] = ['bots', 'botsw'];
const DESC: Record<Up, string> = {
  arch: 'Faster photomasks, more engineers', wafers: 'Faster wafer deliveries', litho: 'Faster exposure, bigger buffer',
  dicer: 'Faster dicing and packaging', assembly: 'Faster card assembly', dc: '+15% data centre income',
  carry: 'Carry more items', speed: 'Walk faster', workers: 'Workers carry items for you', wspeed: 'Workers walk faster and carry more',
  bots: 'Autonomous robots that carry items between stations', botsw: 'IoT fleet software: robots drive faster and carry more',
};
function lithoNote() {
  const t = lithoTier(game), next = LITHO_TIERS[t + 1];
  return `<em class="tier">${LITHO_TIERS[t].spec}${t ? ` · chips +${t * NODE_BONUS * 100}%` : ''}</em>`
    + (next ? `<em class="tier next">Next: ${next.name} at Lv ${next.from + 1} (+${NODE_BONUS * 100}% chip value)</em>` : '');
}
function renderUpgrades() {
  const row = (u: Up) => {
    const lvl = game.up[u], max = UPGRADES[u].max, c = upCost(game, u);
    const btn = lvl >= max ? '<button class="buy max" disabled>Max</button>' : `<button class="buy" data-buy="${u}" ${game.cash < c ? 'disabled' : ''}>$${fmt(c)}</button>`;
    const img = world.thumb(u);
    const name = u === 'litho' ? LITHO_TIERS[lithoTier(game)].name : UPGRADES[u].name;
    return `<div class="up-row">${img ? `<img src="${img}" alt="">` : '<span class="img"></span>'}<div class="up-info"><b>${name}</b><small>${DESC[u]}</small>${u === 'litho' ? lithoNote() : ''}
      <span class="lvl">Lv ${lvl + 1}/${max + 1}<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></span></div>${btn}</div>`;
  };
  const shown = (u: Up) => upAvailable(game, u) || game.up[u] >= UPGRADES[u].max;
  const stations = UP_KEYS.filter(u => !GENERAL.includes(u) && !ROBOTICS.includes(u) && upAvailable(game, u));
  const robots = ROBOTICS.filter(shown);
  const html = `<h3>Production</h3>${stations.map(row).join('')}<h3>Robotics</h3>${robots.length ? robots.map(row).join('') : '<p class="muted">Unlock Chip Manufacturing to buy IoT factory robots.</p>'}<h3>Team</h3>${GENERAL.filter(shown).map(row).join('')}`;
  const list = $('upList');
  if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }
}
$('upList').addEventListener('click', e => {
  const u = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]')?.dataset.buy as Up | undefined;
  if (u && buyUpgrade(game, u)) { world.sync(); save(); renderHud(); }
});
function renderMarket() {
  $('marketList').innerHTML = SELLABLE.map(it => {
    const m = game.market[it];
    return `<div class="mk-row"><b>${ITEMS[it].name}</b><span>$${price(game, it)}</span><span class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)}</span></div>`;
  }).join('') + (game.dc ? `<div class="mk-row"><b>Data centre (${game.dc} cards)</b><span>$${fmt(dcIncome(game))}/s</span><span></span></div>` : '');
}

// ---- modals ----
const open = (id: string) => { $(id).hidden = false; renderHud(); };
document.querySelectorAll<HTMLElement>('[data-open]').forEach(b => b.addEventListener('click', () => open(b.dataset.open!)));
$('menuBtn').addEventListener('click', () => open('menu'));
document.querySelectorAll<HTMLElement>('.modal').forEach(m => m.addEventListener('click', e => {
  if (e.target === m || (e.target as HTMLElement).closest('[data-close]')) m.hidden = true;
}));
$('reset').addEventListener('click', () => {
  if (!confirm('Start a new game? Your progress will be lost.')) return;
  removeEventListener('beforeunload', save);
  clearInterval(autosave);
  localStorage.removeItem(SAVE_KEY);
  location.reload();
});

// ---- simulation clock ----
let hudT = 0;
setInterval(() => {
  tick(game, 0.1);
  if ((hudT += 0.1) >= 0.5) {
    hudT = 0;
    renderHud();
    for (const it of SELLABLE) lastMult[it] = game.market[it];
  }
}, 100);
const autosave = setInterval(save, 5000);
addEventListener('beforeunload', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
renderHud();
setTimeout(() => { $('hint').style.opacity = '0'; }, 12000);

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
