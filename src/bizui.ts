// HTML for the Market, Talent and station pop-ups (business layer). Buttons carry data-* attributes; main.ts handles clicks.
import {
  RIVALS, EVENTS, LOGO, WORTH, SEG_NAME, MKT_LEVELS, ROLES, ROLE_NAME, ROLE_EFFECT, MODEL_SIZES, SUBS, subMax, SUB_EFFECT, GPU_WATTS,
  shares, saleMult, activeSegs, MARKET, marketGrowth, reach, maker, worldSales, knowOf, knowCap, royalty, rivalQ, SEG_TRACKS, bestRival, segSection, knowGap, licenceCost, studyCost, quality, priceLevel, brandTarget, candidates, execFee, execSalary, maxTraitsCost, subCost, dcPower, trainTime, apiIncome, autoPlan,
  type Seg, type Role, type ModelSize, type Skills,
} from './biz.ts';
import {
  SPEEDS, dateText, year, companyValue, yourWorth, loanRate, loanOffer, LOAN_SHARES, debtLimit, ROUNDS, roundCash, IPO_MIN, IPO_PCTS, IPO_PRICES, ipoCash, marketCap,
  STOCKS, stockPx, stockPE, stockCap, portfolio, DIVS, DIV_PCTS, divValue, outside, type Div, revenueOf, opIncome, netIncome, quarterName, type Books, type Line,
  BUY_PCTS, ownPct } from './finance.ts';
import { advice, BUDGETS, CEO_BUDGETS } from './execs.ts';
import { ITEMS, STATIONS, SELLABLE, RESEARCH, DC_INCOME, basePrice, price, dcGross, dcIncome, runCost, fmt, type Game, type Key, type Item } from './game.ts';

const LOGO_URL = `${import.meta.env?.BASE_URL ?? "/"}assets/logos/`; // env is missing when tests run in Node
const hue = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360;
const initials = (co: string) => co.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase() || '?';
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); // player-typed names go into HTML
/** Original geometric marks for the player's logo (24×24, drawn in one colour). */
export const MARKS: Record<string, string> = {
  die: '<rect x="4" y="4" width="16" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  hex: '<path fill-rule="evenodd" d="M12 2l8.7 5v10L12 22l-8.7-5V7zM12 8l-3.5 2v4l3.5 2 3.5-2v-4z"/>',
  prism: '<path fill-rule="evenodd" d="M12 2l10 18H2zM12 10l-4 7h8z"/>',
  bars: '<rect x="3" y="14" width="4.5" height="7" rx="1"/><rect x="9.75" y="9" width="4.5" height="12" rx="1"/><rect x="16.5" y="3" width="4.5" height="18" rx="1"/>',
  orbit: '<circle cx="12" cy="12" r="4.5"/><ellipse cx="12" cy="12" rx="10.5" ry="4" transform="rotate(-30 12 12)" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  quad: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="4"/><rect x="3" y="13" width="8" height="8" rx="4"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  arc: '<path d="M3 21A18 18 0 0 1 21 3v5A13 13 0 0 0 8 21z"/><path d="M12 21a9 9 0 0 1 9-9v5a4 4 0 0 0-4 4z"/>',
  cube: '<path d="M12 2l9 5-9 5-9-5z"/><path d="M3 9l8 4.5V22l-8-4.5z" opacity=".75"/><path d="M21 9l-8 4.5V22l8-4.5z" opacity=".5"/>',
  node: '<path d="M12 5L5 18h14z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/>',
  stack: '<path d="M7 3h14l-4 5H3zM7 9.5h14l-4 5H3zM7 16h14l-4 5H3z"/>',
  chevron: '<path d="M2 4h7l6 8-6 8H2l6-8zM12 4h4l6 8-6 8h-4l6-8z"/>',
};
/** Dark ink on light colours, white ink on dark ones. */
export const inkOn = (hex: string) => { const n = parseInt(hex.slice(1), 16) || 0; return ((n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) > 150 ? '#0a0d12' : '#fff'; };
const markSvg = (k: string) => `<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">${MARKS[k]}</svg>`;
/** A company's logo; `mine` draws the player's own (their chosen mark on their colour, or their initials). */
export const logo = (co: string, mine?: { icon: string; color: string } | boolean) => mine ? `<span class="logo me" style="${typeof mine === 'object' ? `background:${esc(mine.color)};color:${inkOn(mine.color)}` : ''}">${typeof mine === 'object' && MARKS[mine.icon] ? markSvg(mine.icon) : esc(initials(co))}</span>`
  : LOGO[co] ? `<span class="logo"><img src="${LOGO_URL}logo_${LOGO[co]}.png" alt="${co}"></span>`
  : `<span class="logo txt" style="background:hsl(${hue(co)},55%,38%)">${initials(co)}</span>`;
const money = (n: number) => `$${fmt(n)}`;
const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;

const segName = (s: Seg) => s === 'compute' || s === 'ai' ? SEG_NAME[s] : ITEMS[s as Item].name;
const unitPrice = (g: Game, s: Seg, level: number) => s === 'compute' ? `${money(DC_INCOME * level)}/s per GPU` : s === 'ai' ? `×${level.toFixed(2)} API price` : money(basePrice(g, s as Item) * level);

export function marketHtml(g: Game): string {
  const b = g.biz;
  const ev = EVENTS[b.ev ?? -1], top = `${ev ? `<div class="seg-card"><b>🌍 This year</b> ${ev.t}<br><small class="muted">${Object.entries(ev.m).map(([k, v]) => `${k === 'all' ? 'all markets' : ITEMS[k as Item].name} ${v! > 1 ? '+' : ''}${Math.round((v! - 1) * 100)}%`).join(' · ')} demand until next year</small></div>` : ''}<div class="biz-top"><div><b>Your brand</b> ${b.brand.toFixed(0)}/100 <small class="muted">(heading to ${brandTarget(g).toFixed(0)})</small><span class="bar"><i style="width:${b.brand}%"></i></span></div>
    <div><b>Marketing budget</b> <small class="muted">share of every sale: builds brand, wins buyers</small><div class="seg">${MKT_LEVELS.map((m, i) => `<button data-mkt="${i}" class="${i === b.mkt ? 'on' : ''}">${m.name}${m.pct ? ` ${m.pct * 100}%` : ''}</button>`).join('')}</div></div>
    <small class="muted">Buyers choose by <b>price</b>, <b>quality</b> (research, lithography node), <b>brand</b> and <b>marketing</b>. Win more than a fair share and every sale earns more.${b.execs.cmo ? ` CMO ${b.execs.cmo.name} boosts your marketing.` : ' Hire a CMO in Talent to boost marketing.'}</small></div>`;
  return top + activeSegs(g).map(s => {
    const sh = shares(g, s), p = priceLevel(g, s), mult = saleMult(g, s);
    const earns = s === 'compute' ? `${money(dcIncome(g))}/s from ${g.dc} GPUs` : s === 'ai' ? `${money(apiIncome(g))}/s API revenue` : `each sale earns ${money(price(g, s as Item))}`;
    return `<div class="seg-card"><h3>${segName(s)}</h3>
      <div class="price-ctl"><button data-price="${s}:-" ${p <= 0.5 ? 'disabled' : ''}>−</button><span><b>Your price ${unitPrice(g, s, p)}</b><small>${earns} (×${mult.toFixed(2)} vs base)</small></span><button data-price="${s}:+" ${p >= 2 ? 'disabled' : ''}>+</button></div>
      ${worldHtml(g, s)}
      ${sh.map(x => `<div class="sh-row${x.me ? ' me' : ''}">${logo(x.co, x.me && (g.biz.logo ?? true))}<span class="sh-name"><b>${x.me ? `${esc(x.co)} (you)` : x.co}${!x.me && WORTH[x.co] ? ` <em class="worth">${money(WORTH[x.co])}</em>` : ''}</b><small>${x.me ? `quality ${x.q.toFixed(2)} · brand ${x.brand.toFixed(0)} · worth ${money(companyValue(g))}` : `${x.product} · ${unitPrice(g, s, x.p)} · brand ${x.brand} · quality ${x.q.toFixed(2)}`}</small></span><span class="bar"><i style="width:${x.share * 100}%"></i></span><b class="sh-pct">${pct(x.share)}</b></div>`).join('')}
    </div>`;
  }).join('');
}

/** World market line: its size, your share of the buyers, and how much of that your section can supply. */
function worldHtml(g: Game, s: Seg): string {
  const m = MARKET[s as Item]; if (!m) return segSection(s) && g.zone >= STATIONS[segSection(s)].zone ? knowHtml(g, s) : '';
  const it = s as Item, k = maker(it), size = m.b * 1e9 * marketGrowth(g, it), units = m.u * marketGrowth(g, it), sh = shares(g, s)[0].share, r = reach(g, k), v = worldSales(g, it);
  const n = (x: number) => x >= 1e9 ? `${(x / 1e9).toFixed(1)} billion` : x >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : Math.round(x).toLocaleString('en-US');
  return `<div class="world"><small>🌍 World market <b>${money(size)}/yr</b> · ${n(units)} units a year to ${m.who}.</small>
    <small>You win <b>${pct(sh)}</b> of buyers = ${n(units * sh)} units (${money(size * sh * priceLevel(g, s))}) a year. Your ${STATIONS[k].name} can supply <b>${(r * 100).toPrecision(2)}%</b> of that${v ? `: <b class="pos">+${money(v)}/s</b>` : g.st[k].t > 0 ? '' : ': <b>section idle, keep its output moving</b>'}.</small>
    <small class="muted">Upgrade the section to supply more (each level adds a lot); win buyers with price, quality, research and brand.</small></div>${knowHtml(g, it)}`;
}
/** Product knowledge: learn by making it, study it with research points, or license the leader's IP to make the best product. */
function knowHtml(g: Game, it: Seg): string {
  const kn = knowOf(g, it), cap = knowCap(g, it), roy = royalty(g, it), r = bestRival(g, it), q = quality(g, it), gap = knowGap(g, it), lc = licenceCost(g, it), sc = studyCost(g, it);
  return `<div class="world know"><small>🧠 Product knowledge <b>${kn.toFixed(0)}/${cap}</b> · your quality <b>${q.toFixed(2)}</b>${r ? ` vs best <b>${r.q.toFixed(2)}</b> (${r.co})` : ''}${gap ? '' : ' · <b class="pos">best in the market</b>'}</small>
    <span class="bar"><i style="width:${kn / cap * 100}%"></i></span>
    ${roy ? `<small>💰 Rivals license your IP: <b class="pos">+${money(roy)}/s</b> in royalties</small>` : ''}
    <div class="row-btns">${gap ? `<button class="buy sm" data-ip="${it}" ${g.cash < lc ? 'disabled' : ''}>📜 License IP from ${r?.co}: ${money(lc)}</button>` : ''}
      <button class="buy sm ghost" data-study="${it}" ${g.rp < sc || kn >= cap ? 'disabled' : ''}>🔬 Study +5 · ${sc.toLocaleString('en-US')} pts</button></div>
    <small class="muted">Sections learn while they work. Each research tier in ${(SEG_TRACKS[it] ?? []).map(t => RESEARCH[t].name).join(', ')} adds +10 and raises the cap (stronger IP). Lead the market and rivals pay you royalties; they launch new products every year. A licence buys the leader's know-how in one go (patents, process recipes, design kits). ${g.biz.execs.cto && g.biz.execs.cto.power !== 'advise' ? 'Your CTO licenses it automatically each month.' : 'Hire a CTO who acts on their own to license it for you.'}</small></div>`;
}

const SK: [keyof Skills, string][] = [['strat', 'Strategy'], ['tech', 'Technology'], ['mkt', 'Marketing'], ['ops', 'Operations']];
const skills = (sk: Skills) => `<div class="skills">${SK.map(([k, n]) => `<span><small>${n}</small><span class="bar"><i style="width:${sk[k]}%"></i></span><b>${sk[k]}</b></span>`).join('')}</div>`;
/** HQ: this month's decisions from executives without power to act, waiting for your approval. */
function hqHtml(g: Game): string {
  const p = g.biz.proposals ?? [], any = ROLES.some(r => g.biz.execs[r]);
  const u = g.biz.ctoUps;
  const ups = u ? `<div class="seg-card"><h3>🔧 CTO upgrades <small class="muted">latest month: ${u.n} levels in ${u.secs.length} sections, $${fmt(u.spent)}</small></h3>${u.secs.map(([sec, ss]) => `<small>• <b>${esc(sec)}</b>: ${ss.map(([n, l]) => `${esc(n)} → Lv ${l}`).join(' · ')}</small>`).join('')}</div>` : '';
  return `<div class="seg-card"><h3>🏢 ${esc(g.biz.company)}</h3><small class="muted">Founder & chair: <b>${esc(g.biz.founder)}</b> · rename in Menu</small></div>` + hqDecisions(g, p, any) + ups;
}
function hqDecisions(g: Game, p: typeof g.biz.proposals, any: boolean): string {
  if (!any) return '<div class="seg-card"><h3>🏢 HQ decisions</h3><small class="muted">Hire a CEO, CTO or CMO below. They act on their own each month; set one to Advise only and their decisions wait here for your approval.</small></div>';
  return `<div class="seg-card"><h3>🏢 HQ decisions <small class="muted">this month</small></h3>
    ${p.length ? p.map((d, i) => `<div class="dec"><span><b>${d.role.toUpperCase()}</b> ${d.text}<small class="muted">${d.why}</small></span>
      <button class="buy sm" data-dec="yes:${i}">Approve</button><button class="buy sm ghost" data-dec="no:${i}">Reject</button></div>`).join('')
      + `<div class="row-btns"><button class="buy" data-dec="all">Approve all</button><button class="buy ghost" data-dec="none">Reject all</button></div>`
      : '<small class="muted">Nothing waiting. Executives send new decisions at the start of each game month; those with power to act carry them out alone.</small>'}
    ${g.biz.execLog.length ? `<h3>Done</h3>${g.biz.execLog.map(l => `<small>• ${l}</small>`).join('')}` : ''}</div>`;
}

export function talentHtml(g: Game): string {
  return hqHtml(g) + `<p class="muted">Executives are paid every second. Hire the best you can afford; <b>Max traits</b> sends them through executive coaching so every skill reaches 100. New candidates arrive every 3 minutes.</p>` + ROLES.map((r: Role) => {
    const e = g.biz.execs[r];
    if (e) return `<div class="seg-card"><h3>${ROLE_NAME[r]}</h3><div class="exec"><b>${e.name}</b>${e.real ? ' <em class="realtag">real</em>' : ''}${e.bio ? `<small class="muted">${e.bio}</small>` : ''}
      ${skills(e.sk)}<small>${ROLE_EFFECT[r]} · pay ${money(execSalary(e))}/s</small>
      <div class="advice">💬 ${advice(g, r)}</div>
      <div><small class="muted">POWER</small><div class="seg"><button data-power="${r}:advise" class="${e.power === 'advise' ? 'on' : ''}">Advise only</button><button data-power="${r}:act" class="${e.power !== 'advise' ? 'on' : ''}">Act on own</button></div>
      ${e.power !== 'advise' ? `<div class="seg">${(r === 'ceo' ? CEO_BUDGETS : BUDGETS).map(b => `<button data-budget="${r}:${b}" class="${(e.budget ?? 0.1) === b ? 'on' : ''}">${b * 100}% of cash</button>`).join('')}</div>
      <small class="muted">${r === 'ceo' ? 'Once a month the CEO sets every price to stay #1 in each market at the most profitable price (or prices for profit where you cannot lead yet), and invests this share of cash + shares in the most promising stocks.' : r === 'cto' ? 'Once a month the CTO licenses IP wherever a rival makes a better product (keeping you on top), then reinvests the rest of this share of cash in research and section upgrades.' : 'Once a month the CMO tunes prices (the CEO does it when there is one), keeps marketing on and spends part of this share on a brand campaign.'}</small>` : ''}</div>
      <div class="row-btns"><button class="buy" data-max="${r}" ${Object.values(e.sk).every(v => v >= 100) ? 'disabled' : ''}>🚀 Max traits ${Object.values(e.sk).every(v => v >= 100) ? '(done)' : money(maxTraitsCost(e))}</button><button class="buy ghost" data-fire="${r}">Let go</button></div></div></div>`;
    return `<div class="seg-card"><h3>${ROLE_NAME[r]} <small class="muted">vacant</small></h3><small class="muted">${ROLE_EFFECT[r]}</small>` +
      candidates(g, r).slice(0, 6).map((c, i) => `<div class="exec cand"><b>${c.name}</b>${c.real ? ' <em class="realtag">real</em>' : ''}${c.bio ? `<small class="muted">${c.bio}</small>` : ''}${skills(c.sk)}
        <button class="buy" data-hire="${r}:${i}" ${g.cash < execFee(c) ? 'disabled' : ''}>Hire ${money(execFee(c))}<br><small>${money(execSalary(c))}/s</small></button></div>`).join('') + '</div>';
  }).join('');
}

function subsHtml(g: Game, k: Key, pic?: (id: string) => string): string {
  return `<h3>Upgrade the systems in this section</h3>` + SUBS[k].map(s => {
    const lvl = g.biz.sub[`${k}.${s.id}`] ?? 0, c = subCost(g, k, s.id);
    const img = pic?.(`${k}.${s.id}`);
    return `<div class="up-row sub">${img ? `<img src="${img}" alt="">` : ''}<div class="up-info"><b>${s.name}</b><small>${s.real}</small><em class="tier">${SUB_EFFECT[s.kind]}</em>
      <span class="lvl">Lv ${lvl}/${subMax(k, s.id)}<span class="pips">${Array.from({ length: subMax(k, s.id) }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></span></div>
      ${lvl >= subMax(k, s.id) ? '<button class="buy max" disabled>Max</button>' : `<button class="buy" data-sub="${k}.${s.id}" ${g.cash < c ? 'disabled' : ''}>${money(c)}</button>`}</div>`;
  }).join('');
}

function dcHtml(g: Game): string {
  const p = dcPower(g), gpu = RESEARCH.gpu.tiers[Math.min(g.res.gpu, GPU_WATTS.length - 1)].name;
  const row = (a: string, b: string) => `<div class="mk-row"><b>${a}</b><span>${b}</span><span></span></div>`;
  return `<h3>Power & cooling</h3>
    ${row('GPUs installed', `${g.dc.toLocaleString('en-US')} × ${gpu} at ${p.w} W each`)}
    ${row('IT load (GPUs + CPUs, network, storage)', `${(p.itMW * 1000).toFixed(p.itMW < 1 ? 1 : 0)} kW`)}
    ${row('PUE (cooling overhead)', `${p.pue.toFixed(2)} → total ${p.mw < 1 ? `${(p.mw * 1000).toFixed(0)} kW` : `${p.mw.toFixed(1)} MW`}`)}
    ${row('Power supply', `${p.cap.toFixed(1)} MW · ${pct(Math.min(1, p.mw / p.cap))} used`)}
    ${p.throttle < 1 ? `<p class="warn">⚠ Not enough power: GPUs throttled to ${pct(p.throttle)}. Upgrade Power & substations.</p>` : ''}
    ${row('Electricity', `$${p.kwh.toFixed(3)}/kWh → bill ${money(p.cost)}/s`)}
    ${row('Rent earned', `${money(dcGross(g))}/s − power ${money(p.cost)}/s = <b>${money(dcIncome(g))}/s</b>`)}`;
}

function labHtml(g: Game): string {
  const b = g.biz, t = b.training;
  const sizes = (Object.keys(MODEL_SIZES) as ModelSize[]).map(s => {
    const m = MODEL_SIZES[s], ok = !t && g.lab >= m.gpus && g.cash >= m.cost;
    return `<div class="up-row sub"><div class="up-info"><b>${m.name}</b><small>${money(m.cost)} · needs ${m.gpus} lab GPUs · ~${Math.ceil(trainTime(g, s))} s to train · quality ~${m.q}</small></div>
      <div class="row-btns col"><button class="buy" data-train="${s}:open" ${ok ? '' : 'disabled'}>🌍 Open weights</button><button class="buy" data-train="${s}:closed" ${ok ? '' : 'disabled'}>🔒 Closed API</button></div></div>`;
  }).join('');
  const board = [...(RIVALS.ai ?? []).map(r => ({ who: r.co, name: r.product, q: rivalQ(g, 'ai', r) * 90, open: r.product.includes('open'), me: false })),
    ...b.models.map(m => ({ who: b.company, name: m.name, q: m.q, open: m.open, me: true }))].sort((a, c) => c.q - a.q).slice(0, 10);
  const auto = b.autoTrain !== false, cto = b.execs.cto;
  const why = t || !auto ? '' : !cto ? 'Hire a CTO in HQ to run model training, or train one yourself below.' : cto.power === 'advise' ? 'Your CTO proposes a model in HQ each month for you to approve.' : (p => p in MODEL_SIZES ? '' : p)(autoPlan(g));
  return `<h3>Train & release an AI model</h3>
    <div class="seg"><button data-autotrain="on" class="${auto ? 'on' : ''}">🤖 CTO runs training</button><button data-autotrain="off" class="${auto ? '' : 'on'}">✋ I choose</button></div>
    ${why ? `<small class="muted">${why}</small>` : ''}
    <small class="muted"><b>Open weights</b>: developers build on your chips, so chip demand, brand and research rise. <b>Closed API</b>: you sell answers and earn money every second.</small>
    ${t ? `<div class="train"><b>Training a ${MODEL_SIZES[t.size].name} (${t.open ? 'open weights' : 'closed API'})</b><span class="bar"><i style="width:${(1 - t.left / t.total) * 100}%"></i></span><small>${Math.ceil(t.left)} s left</small></div>` : ''}
    ${sizes}
    <h3>Leaderboard</h3>${board.map((x, i) => `<div class="sh-row${x.me ? ' me' : ''}"><b class="rank">${i + 1}</b>${logo(x.who, x.me && (b.logo ?? true))}<span class="sh-name"><b>${x.name}</b><small>${x.me ? esc(x.who) : x.who}${!x.me && WORTH[x.who] ? ` (worth ${money(WORTH[x.who])})` : ''}${x.open ? ' · open weights' : ' · closed'}</small></span><b class="sh-pct">${x.q.toFixed(1)}</b></div>`).join('')}
    ${b.models.some(m => !m.open) ? `<p>API revenue now: <b>${money(apiIncome(g))}/s</b></p>` : ''}`;
}

/** Extra sections for a station pop-up: running cost, the section's own systems, and data-centre / lab controls. */
export function stationExtras(g: Game, k: Key, pic?: (id: string) => string): string {
  const rc = runCost(g, k);
  return (rc ? `<div class="mk-row"><b>Running cost</b><span>${money(rc)} a batch (power, chemicals, gases)</span><span></span></div>` : '')
    + (k === 'dc' ? dcHtml(g) : '') + (k === 'lab' ? labHtml(g) : '') + subsHtml(g, k, pic);
}

// ---------------------------------------------------------------- finance screen
/** Income statement, balance sheet and cash flow: this quarter so far and the last four quarters. */
function statementsHtml(g: Game): string {
  const f = g.fin, cols: [string, Books][] = [['This qtr', f.books], ...f.stmts.map(s => [quarterName(s.q), s.b] as [string, Books])];
  const m = (n: number) => `<span class="${n < 0 ? 'down' : ''}">${n < 0 ? '−' : ''}$${fmt(Math.abs(n))}</span>`;
  const tr = (name: string, fn: (b: Books) => number, cls = '') => `<tr class="${cls}"><td>${name}</td>${cols.map(([, b]) => `<td>${m(fn(b))}</td>`).join('')}</tr>`;
  const ln = (l: Line, sign = 1) => (b: Books) => sign * (b[l] ?? 0);
  const head = `<tr><th></th>${cols.map(([n]) => `<th>${n}</th>`).join('')}</tr>`;
  const assets = g.cash + portfolio(g) + f.plant;
  return `<div class="seg-card"><h3>📊 Income statement</h3><div class="fs-wrap"><table class="fs">${head}
      ${tr('Product sales', ln('sales'))}${tr('Cloud compute', ln('cloud'))}${tr('AI model API', ln('ai'))}${tr('Revenue', revenueOf, 'tot')}
      ${tr('Production costs', ln('cogs', -1))}${tr('Data-centre power', ln('power', -1))}${tr('Marketing', ln('marketing', -1))}${tr('Executives', ln('salaries', -1))}${tr('R&D', ln('rnd', -1))}
      ${tr('Operating income', opIncome, 'tot')}${tr('Interest', ln('interest', -1))}${tr('Minority shareholders', ln('minority', -1))}${tr('Contracts & one-offs', ln('oneoff'))}${tr('Net income', netIncome, 'tot')}</table></div></div>
    <div class="seg-card"><h3>💵 Cash flow</h3><div class="fs-wrap"><table class="fs">${head}
      ${tr('From operations', netIncome)}${tr('Plant & upgrades', ln('capex', -1))}${tr('Shares bought / sold', ln('invest', -1))}
      ${tr('Loans', ln('debt'))}${tr('Equity raised', ln('equity'))}
      ${tr('Net cash flow', b => netIncome(b) - (b.capex ?? 0) - (b.invest ?? 0) + (b.debt ?? 0) + (b.equity ?? 0), 'tot')}</table></div></div>
    <div class="seg-card"><h3>🏛️ Balance sheet <small class="muted">today</small></h3>
      <table class="fs"><tr><td>Cash</td><td>${m(g.cash)}</td></tr><tr><td>Shares in other companies</td><td>${m(portfolio(g))}</td></tr><tr><td>Plant & equipment (after depreciation)</td><td>${m(f.plant)}</td></tr>
      <tr class="tot"><td>Total assets</td><td>${m(assets)}</td></tr><tr><td>Bank debt</td><td>${m(-f.debt)}</td></tr><tr class="tot"><td>Shareholders' equity</td><td>${m(assets - f.debt)}</td></tr></table></div>`;
}

export function financeHtml(g: Game): string {
  const f = g.fin, v = companyValue(g), row = (a: string, b: string) => `<div class="mk-row"><b>${a}</b><span>${b}</span><span></span></div>`;
  const r = ROUNDS[f.round];
  return `<div class="biz-top">
      <div><b>📅 ${dateText(g)}</b> <small class="muted">game speed</small><div class="seg">${SPEEDS.map((d, i) => `<button data-speed="${i}" class="${f.speed === i ? 'on' : ''}">${d} day${d > 1 ? 's' : ''}/s</button>`).join('')}</div>
      <small class="muted">New GPU generations and research arrive in their real years; loan interest is charged every day.</small></div>
      ${row('Operating income', `${money(f.opPS)}/s`)}${row('Company value', money(v))}${row('Your stake', `${pct(f.stake)} = ${money(yourWorth(g))}`)}${row('Revenue', `${money(f.revPS)}/s`)}${row('Shares you own in others', money(portfolio(g)))}
    </div>
    ${statementsHtml(g)}
    <div class="seg-card"><h3>🏦 Bank loans</h3>
      ${row('Debt', `${money(f.debt)} of ${money(debtLimit(g))} limit`)}${row('Interest rate', `${(loanRate(g) * 100).toFixed(1)}% a year (${year(g) < 2022 ? 'cheap money era' : 'higher-rate era'})`)}
      <div class="row-btns">${LOAN_SHARES.map((_, i) => `<button class="buy" data-fin="loan:${i}" ${loanOffer(g, i) < 1000 ? 'disabled' : ''}>Borrow ${money(loanOffer(g, i))}</button>`).join('')}
      <button class="buy ghost" data-fin="repay" ${f.debt <= 0 ? 'disabled' : ''}>Repay ${money(Math.min(g.cash, f.debt))}</button></div></div>
    <div class="seg-card"><h3>🚀 Venture capital</h3>
      ${f.ipo ? '<small class="muted">You are public now: raise money on the stock market instead.</small>'
        : r ? `<small>${r.name} round led by <b>${r.lead}</b>: they invest ${money(roundCash(g, r))} for ${pct(r.pct)} of the company${v < r.min ? ` (once you are worth ${money(r.min)})` : ''}.</small>
          <button class="buy" data-fin="vc" ${v < r.min ? 'disabled' : ''}>Take ${money(roundCash(g, r))}</button>`
        : '<small class="muted">All private rounds done.</small>'}
      <small class="muted">Rounds so far: ${ROUNDS.slice(0, f.round).map(x => x.name).join(', ') || 'none'}</small></div>
    <div class="seg-card"><h3>📈 Stock market</h3>
      ${f.ipo ? `${row('Your share price', `$${f.ipo.px.toFixed(2)} · market cap ${money(marketCap(g))}`)}
        <div class="row-btns"><button class="buy" data-fin="offer">Sell 5% more shares (+${money(marketCap(g) * 0.05)})</button><button class="buy ghost" data-fin="buyback">Buy back 2% (${money(marketCap(g) * 0.02)})</button></div>`
        : `<small>IPO: list the company once it is worth ${money(IPO_MIN)}${v < IPO_MIN ? ` (now ${money(v)})` : ''}. Choose how much to sell and how to price it; the banks keep 7%.</small>
          ${IPO_PRICES.map((p, j) => `<small class="muted">${p.name}</small><div class="row-btns">${IPO_PCTS.map(x => `<button class="buy sm" data-fin="ipo:${x}:${p.k}" ${v < IPO_MIN ? 'disabled' : ''}>Sell ${pct(x)} · +${money(ipoCash(g, x, p.k))}</button>`).join('')}</div>`).join('')}`}
      <h3>List a division</h3><small class="muted">Take a division public on its own: you sell part of it (keeping at least 51%), the money comes to you, and the outside shareholders get their share of its sales from then on.</small>
      ${(Object.keys(DIVS) as Div[]).filter(d => g.zone >= DIVS[d].zone).map(d => { const dv = divValue(g, d), o = outside(g, d), L = f.divs[d];
        return `<div class="dec"><span><b>${DIVS[d].name}</b><small class="muted">worth ${money(dv)}${L ? ` · ${pct(o)} listed · share $${L.px.toFixed(2)}` : ''}</small></span>
          ${DIV_PCTS.filter(x => o + x <= 0.49 + 1e-9).slice(0, 2).map(x => `<button class="buy sm" data-fin="div:${d}:${x}" ${dv < 1e6 ? 'disabled' : ''}>Sell ${pct(x)}</button>`).join('')}
          ${o ? `<button class="buy sm ghost" data-fin="priv:${d}">Buy back ${money(dv * o * 1.25)}</button>` : ''}</div>`; }).join('')}
      <h3>Invest in other companies</h3><small class="muted">Prices start at their real 2017 levels and grow at roughly their real rates, with daily swings. Give your CEO power in Talent to invest for you.</small>
      ${stockTable(g)}
    </div>${richHtml(g)}`;
}

/** Sort order of the stocks table; main.ts changes it when a column header is tapped. */
export const stockSort = { key: 'cap' as StockCol, desc: true };
type StockCol = 'sym' | 'px' | 'pe' | 'cap' | 'held';
function stockTable(g: Game): string {
  const f = g.fin, rows = STOCKS.map(st => { const sh = f.stocks[st.sym]?.sh ?? 0, px = stockPx(g, st.sym);
    return { st, sh, px, pe: stockPE(g, st.sym), cap: stockCap(g, st.sym), held: sh * px, me: false }; });
  if (f.ipo) { const cap = marketCap(g), yr = f.opPS * 365 / SPEEDS[f.speed]; // your own listed company; f.speed is an index into SPEEDS
    rows.push({ st: { sym: g.biz.company.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'YOU', co: g.biz.company } as typeof STOCKS[number], sh: 0, px: f.ipo.px, pe: yr > 0 ? cap / yr : 0, cap, held: cap * f.stake, me: true }); }
  const k = stockSort.key, dir = stockSort.desc ? -1 : 1;
  rows.sort((a, b) => dir * (k === 'sym' ? a.st.sym.localeCompare(b.st.sym) : a[k] - b[k]));
  const th = (c: StockCol, t: string) => `<th><button data-ssort="${c}" class="${k === c ? 'on' : ''}">${t}${k === c ? (stockSort.desc ? ' ▼' : ' ▲') : ''}</button></th>`;
  const bp = f.buyPct ?? 0.01;
  return `<div class="row-btns"><small class="muted">Each Buy gets:</small>${BUY_PCTS.map(x => `<button class="buy sm${x === bp ? '' : ' ghost'}" data-bpct="${x}">${pct(x)}</button>`).join('')}<label class="muted">or type <input id="bpctIn" type="number" min="0.1" max="100" step="0.1" value="${+(bp * 100).toFixed(2)}" style="width:70px" inputmode="decimal" aria-label="Percentage of the company to buy">%</label></div>
  <div class="stkw"><table class="stk"><thead><tr>${th('sym', 'Stock')}${th('px', 'Price')}${th('pe', 'P/E')}${th('cap', 'Worth')}${th('held', 'Yours')}<th>Owned</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr${r.me ? ' class="me"' : ''}><td>${logo(r.st.co, r.me && (g.biz.logo ?? true))}<b>${esc(r.st.sym)}</b>${f.day - (r.st.born ?? -1e9) < 365 ? ' 🆕' : ''}</td><td>$${r.px < 1000 ? r.px.toFixed(2) : fmt(r.px)}</td><td>${r.pe.toFixed(1)}</td><td>${money(r.cap)}</td><td>${r.held ? money(r.held) : '·'}</td><td>${r.me ? pct(f.stake) : r.sh ? `${(ownPct(g, r.st.sym) * 100).toFixed(r.held / r.cap < 0.1 ? 2 : 1)}%${f.stocks[r.st.sym]?.mine ? ' 🔒' : ''}` : '·'}</td>
      <td>${r.me ? `<button class="buy sm" data-fin="buyback" ${g.cash < r.cap * 0.02 ? 'disabled' : ''}>Buy 2%</button><button class="buy sm ghost" data-fin="offer">Sell 5%</button>`
        : `<button class="buy sm" data-fin="buy:${r.st.sym}" ${g.cash < r.px || ownPct(g, r.st.sym) > 0.9999 ? 'disabled' : ''}>Buy ${pct(f.buyPct ?? 0.01)}</button><button class="buy sm ghost" data-fin="sell:${r.st.sym}" ${r.sh ? '' : 'disabled'}>Sell</button>`}</td></tr>`).join('')}
  </tbody></table></div><small class="muted">Tap a column to sort. Buy gets the chosen share of the company, as far as your cash goes. 🔒 = you bought it: the CEO never sells it or adds to it. P/E = share price ÷ a year's profit per share: lower is cheaper.</small>`;
}

// real tech founders and CEOs, net worth in $B (about 2025)
const RICH: [string, string, string, number][] = [
  ['Elon Musk', 'Founder & CEO', 'Tesla', 400], ['Larry Ellison', 'Founder', 'Oracle', 250], ['Mark Zuckerberg', 'Founder & CEO', 'Meta', 230],
  ['Jeff Bezos', 'Founder', 'Amazon', 230], ['Larry Page', 'Founder', 'Google', 160], ['Sergey Brin', 'Founder', 'Google', 150],
  ['Jensen Huang', 'Founder & CEO', 'NVIDIA', 140], ['Steve Ballmer', 'Former CEO', 'Microsoft', 140], ['Michael Dell', 'Founder & CEO', 'Dell', 120],
  ['Bill Gates', 'Founder', 'Microsoft', 110], ['Morris Chang', 'Founder', 'TSMC', 3], ['Tim Cook', 'CEO', 'Apple', 2.4],
  ['Sam Altman', 'CEO', 'OpenAI', 2], ['Lisa Su', 'CEO', 'AMD', 1.2], ['Satya Nadella', 'CEO', 'Microsoft', 1],
];
/** Rich list: you (your stake in the company) and your CEO (pay received so far) among real founders and CEOs. */
function richHtml(g: Game): string {
  const ceo = g.biz.execs.ceo, me = g.biz;
  const list = [
    ...RICH.filter(p => p[0] !== ceo?.name).map(([name, role, co, b]) => ({ name, role: `${role} · ${co}`, co, w: b * 1e9, you: false })),
    { name: esc(me.founder), role: `Founder · ${esc(me.company)} · owns ${pct(g.fin.stake)}`, co: me.company, w: yourWorth(g), you: true },
    ...ceo ? [{ name: ceo.name, role: `Your CEO · ${esc(me.company)}`, co: me.company, w: (RICH.find(p => p[0] === ceo.name)?.[3] ?? 0) * 1e9 + (ceo.paid ?? 0), you: true }] : [],
  ].sort((a, b) => b.w - a.w);
  return `<div class="seg-card"><h3>💰 Rich list: founders &amp; CEOs</h3><small class="muted">You are worth your stake in the company. Your CEO is worth the pay you have given them (plus their real fortune if they are a real person).</small>
    ${list.map((x, i) => `<div class="sh-row${x.you ? ' me' : ''}"><b class="rank">${i + 1}</b>${logo(x.co, x.you && (me.logo ?? true))}<span class="sh-name"><b>${x.name}</b><small>${x.role}</small></span><b class="sh-pct">${money(x.w)}</b></div>`).join('')}</div>`;
}
