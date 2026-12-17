// HTML for the Market, Talent and station pop-ups (business layer). Buttons carry data-* attributes; main.ts handles clicks.
import {
  RIVALS, LOGO, SEG_NAME, MKT_LEVELS, ROLES, ROLE_NAME, ROLE_EFFECT, MODEL_SIZES, SUBS, SUB_MAX, SUB_EFFECT, GPU_WATTS,
  shares, saleMult, priceLevel, brandTarget, candidates, execFee, execSalary, maxTraitsCost, subCost, dcPower, trainTime, apiIncome,
  type Seg, type Role, type ModelSize, type Skills,
} from './biz.ts';
import { ITEMS, STATIONS, SELLABLE, RESEARCH, DC_INCOME, basePrice, price, dcGross, dcIncome, runCost, fmt, type Game, type Key, type Item } from './game.ts';

const LOGO_URL = `${import.meta.env?.BASE_URL ?? "/"}assets/logos/`; // env is missing when tests run in Node
const hue = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360;
export const logo = (co: string) => co === 'You' ? '<span class="logo me">YOU</span>'
  : LOGO[co] ? `<span class="logo"><img src="${LOGO_URL}logo_${LOGO[co]}.png" alt="${co}"></span>`
  : `<span class="logo txt" style="background:hsl(${hue(co)},55%,38%)">${co.split(/\s+/).map(w => w[0]).join('').slice(0, 3)}</span>`;
const money = (n: number) => `$${fmt(n)}`;
const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;

/** Markets you are in: every product you can make, cloud rental once the data centre is open, the API once you have a closed model. */
export const activeSegs = (g: Game): Seg[] => [
  ...SELLABLE.filter(it => Object.values(STATIONS).some(s => s.makes === it && s.zone <= g.zone)),
  ...(g.zone >= STATIONS.dc.zone ? ['compute' as Seg] : []),
  ...(g.biz.models.some(m => !m.open) ? ['ai' as Seg] : []),
];
const segName = (s: Seg) => s === 'compute' || s === 'ai' ? SEG_NAME[s] : ITEMS[s as Item].name;
const unitPrice = (g: Game, s: Seg, level: number) => s === 'compute' ? `${money(DC_INCOME * level)}/s per GPU` : s === 'ai' ? `×${level.toFixed(2)} API price` : money(basePrice(g, s as Item) * level);

export function marketHtml(g: Game): string {
  const b = g.biz;
  const top = `<div class="biz-top"><div><b>Your brand</b> ${b.brand.toFixed(0)}/100 <small class="muted">(heading to ${brandTarget(g).toFixed(0)})</small><span class="bar"><i style="width:${b.brand}%"></i></span></div>
    <div><b>Marketing budget</b> <small class="muted">share of every sale: builds brand, wins buyers</small><div class="seg">${MKT_LEVELS.map((m, i) => `<button data-mkt="${i}" class="${i === b.mkt ? 'on' : ''}">${m.name}${m.pct ? ` ${m.pct * 100}%` : ''}</button>`).join('')}</div></div>
    <small class="muted">Buyers choose by <b>price</b>, <b>quality</b> (research, lithography node), <b>brand</b> and <b>marketing</b>. Win more than a fair share and every sale earns more.${b.execs.cmo ? ` CMO ${b.execs.cmo.name} boosts your marketing.` : ' Hire a CMO in Talent to boost marketing.'}</small></div>`;
  return top + activeSegs(g).map(s => {
    const sh = shares(g, s), p = priceLevel(g, s), mult = saleMult(g, s);
    const earns = s === 'compute' ? `${money(dcIncome(g))}/s from ${g.dc} GPUs` : s === 'ai' ? `${money(apiIncome(g))}/s API revenue` : `each sale earns ${money(price(g, s as Item))}`;
    return `<div class="seg-card"><h3>${segName(s)}</h3>
      <div class="price-ctl"><button data-price="${s}:-" ${p <= 0.5 ? 'disabled' : ''}>−</button><span><b>Your price ${unitPrice(g, s, p)}</b><small>${earns} (×${mult.toFixed(2)} vs base)</small></span><button data-price="${s}:+" ${p >= 2 ? 'disabled' : ''}>+</button></div>
      ${sh.map(x => `<div class="sh-row${x.me ? ' me' : ''}">${logo(x.co)}<span class="sh-name"><b>${x.me ? 'You' : x.co}</b><small>${x.me ? `quality ${x.q.toFixed(2)} · brand ${x.brand.toFixed(0)}` : `${x.product} · ${unitPrice(g, s, x.p)} · brand ${x.brand} · quality ${x.q.toFixed(2)}`}</small></span><span class="bar"><i style="width:${x.share * 100}%"></i></span><b class="sh-pct">${pct(x.share)}</b></div>`).join('')}
    </div>`;
  }).join('');
}

const SK: [keyof Skills, string][] = [['strat', 'Strategy'], ['tech', 'Technology'], ['mkt', 'Marketing'], ['ops', 'Operations']];
const skills = (sk: Skills) => `<div class="skills">${SK.map(([k, n]) => `<span><small>${n}</small><span class="bar"><i style="width:${sk[k]}%"></i></span><b>${sk[k]}</b></span>`).join('')}</div>`;
export function talentHtml(g: Game): string {
  return `<p class="muted">Executives are paid every second. Hire the best you can afford; <b>Max traits</b> sends them through executive coaching so every skill reaches 100. New candidates arrive every 3 minutes.</p>` + ROLES.map((r: Role) => {
    const e = g.biz.execs[r];
    if (e) return `<div class="seg-card"><h3>${ROLE_NAME[r]}</h3><div class="exec"><b>${e.name}</b>${e.real ? ' <em class="realtag">real</em>' : ''}${e.bio ? `<small class="muted">${e.bio}</small>` : ''}
      ${skills(e.sk)}<small>${ROLE_EFFECT[r]} · pay ${money(execSalary(e))}/s</small>
      <div class="row-btns"><button class="buy" data-max="${r}" ${Object.values(e.sk).every(v => v >= 100) ? 'disabled' : ''}>🚀 Max traits ${Object.values(e.sk).every(v => v >= 100) ? '(done)' : money(maxTraitsCost(e))}</button><button class="buy ghost" data-fire="${r}">Let go</button></div></div></div>`;
    return `<div class="seg-card"><h3>${ROLE_NAME[r]} <small class="muted">vacant</small></h3><small class="muted">${ROLE_EFFECT[r]}</small>` +
      candidates(g, r).slice(0, 6).map((c, i) => `<div class="exec cand"><b>${c.name}</b>${c.real ? ' <em class="realtag">real</em>' : ''}${c.bio ? `<small class="muted">${c.bio}</small>` : ''}${skills(c.sk)}
        <button class="buy" data-hire="${r}:${i}" ${g.cash < execFee(c) ? 'disabled' : ''}>Hire ${money(execFee(c))}<br><small>${money(execSalary(c))}/s</small></button></div>`).join('') + '</div>';
  }).join('');
}

function subsHtml(g: Game, k: Key): string {
  return `<h3>Upgrade the systems in this section</h3>` + SUBS[k].map(s => {
    const lvl = g.biz.sub[`${k}.${s.id}`] ?? 0, c = subCost(g, k, s.id);
    return `<div class="up-row sub"><div class="up-info"><b>${s.name}</b><small>${s.real}</small><em class="tier">${SUB_EFFECT[s.kind]}</em>
      <span class="lvl">Lv ${lvl}/${SUB_MAX}<span class="pips">${Array.from({ length: SUB_MAX }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></span></div>
      ${lvl >= SUB_MAX ? '<button class="buy max" disabled>Max</button>' : `<button class="buy" data-sub="${k}.${s.id}" ${g.cash < c ? 'disabled' : ''}>${money(c)}</button>`}</div>`;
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
  const board = [...(RIVALS.ai ?? []).map(r => ({ who: r.co, name: r.product, q: r.q * 90, open: r.product.includes('open'), me: false })),
    ...b.models.map(m => ({ who: 'You', name: m.name, q: m.q, open: m.open, me: true }))].sort((a, c) => c.q - a.q).slice(0, 10);
  return `<h3>Train & release an AI model</h3>
    <small class="muted"><b>Open weights</b>: developers build on your chips, so chip demand, brand and research rise. <b>Closed API</b>: you sell answers and earn money every second.</small>
    ${t ? `<div class="train"><b>Training a ${MODEL_SIZES[t.size].name} (${t.open ? 'open weights' : 'closed API'})</b><span class="bar"><i style="width:${(1 - t.left / t.total) * 100}%"></i></span><small>${Math.ceil(t.left)} s left</small></div>` : ''}
    ${sizes}
    <h3>Leaderboard</h3>${board.map((x, i) => `<div class="sh-row${x.me ? ' me' : ''}"><b class="rank">${i + 1}</b>${logo(x.who)}<span class="sh-name"><b>${x.name}</b><small>${x.who}${x.open ? ' · open weights' : ' · closed'}</small></span><b class="sh-pct">${x.q.toFixed(1)}</b></div>`).join('')}
    ${b.models.some(m => !m.open) ? `<p>API revenue now: <b>${money(apiIncome(g))}/s</b></p>` : ''}`;
}

/** Extra sections for a station pop-up: running cost, the section's own systems, and data-centre / lab controls. */
export function stationExtras(g: Game, k: Key): string {
  const rc = runCost(g, k);
  return (rc ? `<div class="mk-row"><b>Running cost</b><span>${money(rc)} a batch (power, chemicals, gases)</span><span></span></div>` : '')
    + (k === 'dc' ? dcHtml(g) : '') + (k === 'lab' ? labHtml(g) : '') + subsHtml(g, k);
}
