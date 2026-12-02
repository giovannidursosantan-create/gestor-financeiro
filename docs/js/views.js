// Telas do sistema. Cada função devolve HTML e registra gráficos em `mounts`.
import { state, CATEGORIES_OUT, isDemo } from './core.js';
import * as F from './finance.js';
import * as I from './invest.js';
import { analyze } from './insights.js';
import { esc, opt, chart, palette } from './ui.js';
import * as H from './hud.js';

export const ui = { scope: 'ALL', month: F.monthKey(), period: 'mes', investTab: 'perguntar', lancFilter: { type: '', cat: '', q: '' }, compare: null };
export const mounts = [];
const SC = { ALL: 'Consolidado', PF: 'Pessoal (PF)', PJ: 'Empresa (PJ)' };
const LEVEL = { alerta: ['🔴', 'Alerta'], atencao: ['🟠', 'Atenção'], dica: ['💡', 'Dica'], info: ['ℹ️', 'Info'], positivo: ['🟢', 'Bom sinal'] };

const kpi = (label, value, sub = '', cls = '') => `<div class="kpi ${cls}"><span class="kpi-l">${label}</span><strong class="kpi-v">${value}</strong>${sub ? `<span class="kpi-s">${sub}</span>` : ''}</div>`;
const bar = (p, cls = '') => `<div class="bar ${cls}"><span style="width:${Math.max(0, Math.min(100, (p || 0) * 100)).toFixed(1)}%"></span></div>`;
const empty = (text, action = '') => `<div class="empty"><p>${text}</p>${action}</div>`;
const clean = (t) => String(t).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '');
const sec = (title, body, extra = '') => `<section class="card"><header class="card-h"><h3>${clean(title)}</h3>${extra}</header>${body}</section>`;
const scopeTabs = (cur, act = 'scope') => `<div class="seg">${['ALL', 'PF', 'PJ'].map((s) => `<button class="${cur === s ? 'on' : ''}" data-act="${act}" data-v="${s}">${s === 'ALL' ? 'Tudo' : s}</button>`).join('')}</div>`;
const monthNav = () => `<div class="month-nav"><button class="icon-btn" data-act="month" data-v="-1" aria-label="Mês anterior">‹</button><span>${F.monthLabel(ui.month, true)}</span><button class="icon-btn" data-act="month" data-v="1" aria-label="Próximo mês">›</button></div>`;
const insightItem = (i) => `<li class="ins ${i.level}"><span class="ins-ico">${LEVEL[i.level][0]}</span><div><b>${esc(i.title)}</b><p>${esc(i.text)}</p></div></li>`;
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const txLabel = (t) => ({ in: 'Entrada', out: 'Saída', transfer: 'Transferência', invest: 'Aplicação', redeem: 'Resgate', card_payment: 'Pagamento de fatura', adjust: 'Ajuste de saldo' }[t.type]);

// =====================================================================
export function dashboard() {
  const s = ui.scope;
  const mk = F.monthKey();
  const nw = F.netWorth(s);
  const sum = F.monthSummary(mk, s);
  const av = F.availability();
  const prevSnap = state.snapshots[F.addMonths(mk, -1)];
  const delta = prevSnap ? nw.total - (s === 'ALL' ? prevSnap.netWorth : s === 'PF' ? prevSnap.pf : prevSnap.pj) : null;
  const billsSoon = F.billsOfMonth(mk, s).concat(F.billsOfMonth(F.addMonths(mk, 1), s)).filter((b) => !b.paid && F.daysUntil(b.due) <= 7);
  const invSoon = F.cardsOf(s).flatMap((c) => F.cardInvoices(c).filter((i) => !i.paid && F.daysUntil(i.due) <= 7 && i.total > 0).map((i) => ({ ...i, card: c })));
  const rs = F.reserveStatus('PF');
  const goalsNeed = state.goals.filter((g) => g.active !== false && ['acumular', 'reserva'].includes(g.kind)).reduce((a, g) => a + (I.goalStatus(g).need.intermediario || 0), 0);
  const ins = analyze('mes', s === 'ALL' ? 'PF' : s).items;
  const debtsNow = F.round2(nw.debt + F.billsOfMonth(mk, s).filter((b) => !b.paid && !b.bill.cardId).reduce((a, b) => a + b.amount, 0));
  const advice = I.productAdvice('reserva', 'PF', Math.max(av.freeToInvest, 100));
  const noData = !state.accounts.length;
  const hl = H.health();
  ui.coreMetrics = [
    { k: `Patrimônio · ${SC[s].toLowerCase()}`, v: F.brl(nw.total), s: delta != null ? `${delta >= 0 ? '▲' : '▼'} ${F.brl(Math.abs(delta))} desde o fim do mês passado` : 'Contas + investimentos − faturas de cartão em aberto' },
    { k: 'Livre para gastar', v: F.brl(av.freeToSpend), s: 'Conta PF menos contas e faturas dos próximos 30 dias' },
    { k: 'Livre para investir', v: F.brl(av.freeToInvest), s: 'Sobra após os gastos previstos até o fim do mês' },
    { k: 'Saúde financeira', v: hl ? `${hl.score}/100` : '—', s: hl ? hl.parts.map(([n, , v]) => `${n} ${Math.round(v * 100)}%`).join(' · ') : 'Informe saldos para calcular' },
  ];
  let flowMk = mk, flowD = H.flowData(mk);
  if (!(flowD.total > 0)) { const pd = H.flowData(F.addMonths(mk, -1)); if (pd.total > 0) { flowMk = F.addMonths(mk, -1); flowD = pd; } }
  ui.topTip = ins[0] ? ins[0].title : '';
  const cm = ui.coreMetrics[(ui.coreIdx || 0) % ui.coreMetrics.length];

  const dc = ui.dashChart || 'io';
  const sp = F.splitProgress();
  const CH = { io: 'Entradas × saídas', nw: 'Patrimônio', cat: 'Categorias', inv: 'Investimentos', cmp: 'Mês a mês' };
  mounts.push(() => {
    const pal = palette();
    if (dc === 'io') {
      const months = Array.from({ length: 6 }, (_, i) => F.addMonths(mk, i - 5));
      const sums = months.map((m) => F.monthSummary(m, s));
      chart('ch-main', { type: 'bar', data: { labels: months.map((m) => F.monthLabel(m)), datasets: [{ label: 'Entradas', data: sums.map((x) => x.income), backgroundColor: pal[1] }, { label: 'Saídas', data: sums.map((x) => x.expense), backgroundColor: pal[3] }] } });
    } else if (dc === 'nw') {
      const series = F.netWorthSeries(12);
      chart('ch-main', { type: 'line', data: { labels: series.map((x) => F.monthLabel(x.mk)), datasets: [{ label: 'Patrimônio', data: series.map((x) => x.value), borderColor: pal[0], fill: true }] } });
    } else if (dc === 'cat') {
      const cats = Object.entries(sum.byCat).sort((a, b) => b[1] - a[1]);
      if (cats.length) chart('ch-main', { type: 'doughnut', data: { labels: cats.map((c) => c[0]), datasets: [{ data: cats.map((c) => c[1]), backgroundColor: cats.map((_, i) => pal[i % pal.length]) }] }, options: { cutout: '68%', plugins: { legend: { position: 'bottom' } } } });
    } else if (dc === 'inv') {
      const invS = Object.keys(state.snapshots).sort().slice(-12);
      chart('ch-main', { type: 'line', data: { labels: invS.map((m) => F.monthLabel(m)), datasets: [{ label: 'Investido', data: invS.map((m) => state.snapshots[m].invested), borderColor: pal[1] }, { label: 'Reserva PF', data: invS.map((m) => state.snapshots[m].reserve), borderColor: pal[2] }] } });
    } else {
      const prev = F.monthSummary(F.addMonths(mk, -1), s);
      const allCats = [...new Set([...Object.keys(sum.byCat), ...Object.keys(prev.byCat)])];
      if (allCats.length) chart('ch-main', { type: 'bar', data: { labels: allCats, datasets: [{ label: F.monthLabel(F.addMonths(mk, -1)), data: allCats.map((c) => prev.byCat[c] || 0), backgroundColor: pal[5] }, { label: F.monthLabel(mk), data: allCats.map((c) => sum.byCat[c] || 0), backgroundColor: pal[0] }] }, options: { indexAxis: 'y', scales: { x: { ticks: { callback: (v) => 'R$ ' + v } }, y: { grid: { display: false } } } } });
    }
  });
  const row = (label, value, sub = '', cls = '') => `<li><div><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div><b class="${cls}">${value}</b></li>`;
  const daysTxt = (d) => (F.daysUntil(d) < 0 ? `<span class="neg">atrasada ${-F.daysUntil(d)} dia(s)</span>` : F.daysUntil(d) === 0 ? '<span class="warn-c">vence hoje</span>' : `em ${F.daysUntil(d)} dia(s)`);

  if (noData) return `<section class="card hero-empty">${H.core({ size: 180, mood: 'idle' })}<h2>Vamos montar seu painel</h2><p class="muted">Comece pelo cadastro inicial: contas, renda, gastos fixos e metas.</p><a class="btn primary big" href="#/inicio">Fazer cadastro inicial</a></section>`;
  return `
  <section class="hud-hero">
    <div class="hud-greet">${greet()}${state.profile.name ? `, <b>${esc(state.profile.name.split(' ')[0])}</b>` : ''}</div>
    ${H.core({ size: 230, mood: hl ? hl.mood : 'idle', progress: hl ? hl.score / 100 : null, label: hl ? `Saúde ${hl.score}` : '', act: 'core-tap' })}
    <div class="hud-k" id="core-k">${esc(cm.k)}</div>
    <h1 class="hud-value" id="core-v">${cm.v}</h1>
    <div class="hud-sub" id="core-s">${cm.s}</div>
    <div class="hud-dots">${ui.coreMetrics.map((_, i) => `<i class="${i === (ui.coreIdx || 0) % ui.coreMetrics.length ? 'on' : ''}"></i>`).join('')}</div>
  </section>
  <div class="hero-actions">
    <button class="btn in big" data-act="new-in">${H.icon('plus')} Recebi</button>
    <button class="btn out big" data-act="new-out">${H.icon('minus')} Gastei</button>
  </div>
  <div class="stat-strip">
    <div><span>Nas contas</span><b>${F.brl(nw.cash)}</b></div>
    <div><span>Investido</span><b class="pos">${F.brl(nw.invested)}</b></div>
    <div><span>Cartões</span><b class="neg">${F.brl(nw.debt)}</b></div>
  </div>
  <div class="quick-links"><a href="#/checkup">${H.icon('scan')}<span>Meu dinheiro hoje</span></a><a href="#/dividir">${H.icon('split')}<span>Porcentagens</span></a><button data-act="speak">${H.icon('volume')}<span>Ouvir resumo</span></button></div>

  ${!state.investments.length ? `<section class="card cta"><div><b>Seu dinheiro está bem aplicado?</b><p class="muted small">Informe saldo e investimentos. Eu mostro o que rende pouco e para onde mover.</p></div><a class="btn primary" href="#/checkup">Começar</a></section>` : ''}

  <section class="card feature"><header class="card-h"><h3>Minhas porcentagens</h3><a class="small" href="#/dividir">Editar</a></header>
  ${sp.rows.length ? `<p class="muted small">Recebido em ${F.monthLabel(mk, true).toLowerCase()}: <b class="txt-strong">${F.brl(sp.base)}</b></p><div class="ring-grid">${sp.rows.map((r) => `<div class="ring-cell">${H.ring(r.done == null || !r.target ? 0 : r.done / r.target, `${String(r.rule.pct).replace('.', ',')}%`, { size: 78, warn: r.missing > 0 })}<b>${esc(r.rule.name)}</b><span>${F.brl(r.target)}</span><span class="${r.missing > 0 ? 'neg' : 'pos'}">${!r.target ? 'aguardando entradas' : r.done == null ? '' : r.missing > 0 ? `falta ${F.brl(r.missing)}` : 'separado ✔'}</span></div>`).join('')}</div>`
    : `<p>Defina quanto separar de tudo que você recebe, por exemplo <b>dízimo 10%</b> e <b>guardar 25%</b>.</p><a class="btn primary" href="#/dividir">Definir minhas porcentagens</a>`}
  </section>

  ${billsSoon.length || invSoon.length ? sec('Vencendo em 7 dias', `<ul class="list roomy">${billsSoon.map((b) => `<li><div><b>${esc(b.bill.name)}</b><small>${F.fmtDate(b.due)} · ${daysTxt(b.due)}</small></div><b>${F.brl(b.amount)}</b><button class="btn sm" data-act="pay-bill" data-id="${b.bill.id}" data-mk="${b.due.slice(0, 7)}">Pagar</button></li>`).join('')}${invSoon.map((i) => `<li><div><b>Fatura ${esc(i.card.name)}</b><small>${F.fmtDate(i.due)} · ${daysTxt(i.due)}</small></div><b>${F.brl(i.total)}</b><a class="btn sm" href="#/cartoes">Ver</a></li>`).join('')}</ul>`, '<span class="pill warn">Atenção</span>') : ''}

  ${sec('Em resumo', `<ul class="statement">
      ${row('Quanto dinheiro tenho', F.brl(nw.cash + nw.invested), `${F.brl(nw.cash)} em contas + ${F.brl(nw.invested)} investidos`)}
      ${row('Quanto devo', F.brl(debtsNow), 'Faturas em aberto + contas do mês não pagas', 'neg')}
      ${row('Quanto posso gastar', F.brl(av.freeToSpend), 'Conta PF menos contas dos próximos 30 dias', av.freeToSpend < 0 ? 'neg' : 'pos')}
      ${row('Quanto guardar por mês', goalsNeed ? F.brl(goalsNeed) : '—', goalsNeed ? 'Para cumprir suas metas no prazo' : '<a href="#/metas">Cadastre suas metas</a>')}
      ${row('Quanto investir agora', F.brl(av.freeToInvest), 'Sobra após gastos previstos do mês', 'pos')}
      ${row('Onde investir', rs.missing > 0 ? 'Reserva' : 'Metas', esc(advice.best ? advice.best.offer.name : advice.generic), 'txt')}
      ${row('Quanto guardei este mês', sum.savingsRate != null ? F.pct(sum.savingsRate) : '—', 'da renda do mês')}
      ${row('O que mudar', ins[0] ? esc(ins[0].title) : 'Registrar mais dados', '<a href="#/analise">Ver análise completa</a>', 'txt')}
    </ul>`)}

  ${sec('Fluxo do dinheiro · ' + F.monthLabel(flowMk, true), H.flow(flowD) + (flowMk !== mk ? '<p class="muted small">Este mês ainda não tem entradas, por isso mostro o mês passado.</p>' : ''))}

  ${ins.length ? sec('Análise rápida', `<ul class="insights">${ins.slice(0, 3).map(insightItem).join('')}</ul><a class="link" href="#/analise">Ver todas as análises →</a>`) : ''}

  <section class="card"><header class="card-h"><h3>Gráficos</h3></header>
    <div class="tabs">${Object.entries(CH).map(([k, l]) => `<button class="${dc === k ? 'on' : ''}" data-act="dash-chart" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="chart tall"><canvas id="ch-main"></canvas></div>
    ${dc === 'nw' ? '<p class="muted small">Meses antes do primeiro registro mostram só o saldo em contas.</p>' : ''}
  </section>

  <details class="card more"><summary>Todos os números do mês</summary><ul class="statement">
    ${row('Saldo conta pessoal (PF)', F.brl(F.cashOf('PF')))}
    ${row('Saldo conta empresa (PJ)', F.brl(F.cashOf('PJ')), 'Não é dinheiro pessoal')}
    ${row('Recebido no mês', F.brl(sum.income), SC[s], 'pos')}
    ${row('Gasto no mês', F.brl(sum.expense), `${sum.ex.length} lançamentos`, 'neg')}
    ${row('Gastos fixos', F.brl(sum.fixed), 'contas e recorrentes')}
    ${row('Gastos variáveis', F.brl(sum.variable), 'dia a dia')}
    ${row('Total investido', F.brl(F.investedTotal(s)), `aplicado no mês: ${F.brl(sum.investedMonth)}`)}
    ${row('Reserva', F.brl(F.reserveTotal('PF') + (s !== 'PF' ? F.reserveTotal('PJ') : 0)), rs.coveredMonths != null ? `${rs.coveredMonths.toFixed(1)} meses cobertos` : '')}
    ${row('Comprometido em cartões', F.brl(F.cardDebt(s)), 'todas as parcelas em aberto', 'neg')}
    ${row('Saldo do mês', F.brl(sum.balance), 'entradas − saídas', sum.balance < 0 ? 'neg' : 'pos')}
  </ul></details>
  ${s !== 'PF' ? mei() : ''}`;
}

function mei() {
  const rev = F.meiRevenueYear(); const lim = state.profile.meiAnnualLimit || 81000;
  return sec('MEI — faturamento do ano', `${bar(rev / lim, rev / lim > 0.8 ? 'warn' : '')}<p>${F.brl(rev)} de ${F.brl(lim)} (${F.pct(rev / lim, 0)}). Média mensal permitida: ${F.brl(lim / 12)}.</p><p class="muted small">Considera entradas nas contas PJ. Limite anual do MEI editável em Ajustes.</p>`);
}

// =====================================================================
export function lancamentos() {
  const f = ui.lancFilter;
  let list = state.transactions.filter((t) => F.monthKey(t.date) === ui.month);
  if (ui.scope !== 'ALL') list = list.filter((t) => F.txScope(t) === ui.scope || (t.type === 'transfer' && F.scopeOfAccount(t.toAccountId) === ui.scope));
  if (f.type) list = list.filter((t) => t.type === f.type);
  if (f.cat) list = list.filter((t) => t.category === f.cat);
  if (f.q) { const q = f.q.toLowerCase(); list = list.filter((t) => `${t.description} ${t.client || ''} ${t.category}`.toLowerCase().includes(q)); }
  list.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const groups = {};
  list.forEach((t) => (groups[t.date] = groups[t.date] || []).push(t));
  const sum = F.monthSummary(ui.month, ui.scope);
  const accName = (id) => state.accounts.find((a) => a.id === id)?.name || '';
  const cardName = (id) => state.cards.find((c) => c.id === id)?.name || '';
  const row = (t) => {
    const sign = t.type === 'adjust' ? (t.amount >= 0 ? '+' : '') : t.type === 'in' || t.type === 'redeem' ? '+' : t.type === 'transfer' ? '⇄' : '−';
    const cls = t.type === 'in' ? 'pos' : t.type === 'out' ? 'neg' : '';
    const meta = [t.type === 'transfer' ? `${accName(t.accountId)} → ${accName(t.toAccountId)}` : t.cardId ? `${cardName(t.cardId)}${t.installments > 1 ? ` · ${t.installments}x de ${F.brl(t.amount / t.installments)}` : ''}` : accName(t.accountId), t.client, t.imported ? 'importado' : '', t.recurring ? 'recorrente' : ''].filter(Boolean).join(' · ');
    return `<li class="tx" data-act="edit-tx" data-id="${t.id}"><span class="tx-cat">${esc((t.category || txLabel(t)).slice(0, 2))}</span><div><b>${esc(t.description || txLabel(t))}</b><small>${esc(t.category || txLabel(t))} · ${esc(meta)} <span class="badge ${F.txScope(t)}">${F.txScope(t)}</span></small></div><span class="amt ${cls}">${sign} ${F.brl(t.amount)}</span></li>`;
  };
  return `<div class="toolbar">${monthNav()}${scopeTabs(ui.scope)}</div>
  <div class="kpis three">${kpi('Entradas', F.brl(sum.income), '', 'pos')}${kpi('Saídas', F.brl(sum.expense), 'parcelas só no mês correspondente', 'neg')}${kpi('Resultado', F.brl(sum.balance), '', sum.balance < 0 ? 'neg' : 'pos')}</div>
  <div class="filters">
    <input type="search" placeholder="Buscar…" value="${esc(f.q)}" data-filter="q">
    <select data-filter="type">${opt('', 'Todos os tipos', f.type)}${['in', 'out', 'transfer', 'invest', 'redeem', 'card_payment'].map((v) => opt(v, txLabel({ type: v }), f.type)).join('')}</select>
    <select data-filter="cat">${opt('', 'Todas as categorias', f.cat)}${[...new Set([...CATEGORIES_OUT, ...state.transactions.map((t) => t.category).filter(Boolean)])].map((c) => opt(c, c, f.cat)).join('')}</select>
  </div>
  <div class="row gap wrap"><button class="btn in sm" data-act="new-in">+ Entrada</button><button class="btn out sm" data-act="new-out">+ Saída</button><button class="btn sm" data-act="new-transfer">⇄ Transferência</button><button class="btn sm ghost" data-act="export-month-csv">Exportar CSV</button></div>
  ${list.length ? Object.entries(groups).map(([d, ts]) => `<h4 class="day">${F.fmtDate(d)}</h4><ul class="txs">${ts.map(row).join('')}</ul>`).join('') : empty('Nenhum lançamento neste mês com esses filtros.')}
  <p class="muted small">Compras parceladas aparecem no mês da compra com o valor total; nos totais e análises, cada parcela conta no seu mês.</p>`;
}

// =====================================================================
export function entradas() {
  const mk = ui.month;
  const sum = F.monthSummary(mk, ui.scope);
  const clients = F.clientsReport(12);
  const last6 = Array.from({ length: 6 }, (_, i) => F.monthSummary(F.addMonths(F.monthKey(), -i), ui.scope).income);
  const withData = last6.filter((v) => v > 0);
  const avg = withData.length ? withData.reduce((a, b) => a + b, 0) / withData.length : null;
  const byCat = {}; sum.inc.forEach((e) => (byCat[e.category] = (byCat[e.category] || 0) + e.amount));
  mounts.push(() => {
    const months = Array.from({ length: 12 }, (_, i) => F.addMonths(F.monthKey(), i - 11));
    chart('ch-inc', { type: 'bar', data: { labels: months.map((m) => F.monthLabel(m)), datasets: [{ label: 'Recebido', data: months.map((m) => F.monthSummary(m, ui.scope).income), backgroundColor: palette()[1], borderRadius: 4 }] } });
    if (clients.length) chart('ch-cli', { type: 'doughnut', data: { labels: clients.slice(0, 8).map((c) => c.client), datasets: [{ data: clients.slice(0, 8).map((c) => c.total), backgroundColor: palette(), borderWidth: 0 }] }, options: { cutout: '60%', plugins: { legend: { position: 'right' } } } });
  });
  return `<div class="toolbar">${monthNav()}${scopeTabs(ui.scope)}</div>
  <div class="kpis three">${kpi('Recebido no mês', F.brl(sum.income), '', 'pos')}${kpi('Média (meses com renda)', avg ? F.brl(avg) : '—', `${withData.length} de 6 meses`)}${kpi('Variação', withData.length > 1 ? `${F.brl(Math.min(...withData))} a ${F.brl(Math.max(...withData))}` : '—', 'menor e maior mês')}</div>
  <div class="row gap"><button class="btn in" data-act="new-in">+ Registrar entrada</button></div>
  ${sec('Entradas do mês por categoria', Object.keys(byCat).length ? `<ul class="list">${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<li><span>${esc(c)}</span><b>${F.brl(v)}</b></li>`).join('')}</ul>` : empty('Nenhuma entrada neste mês.'))}
  <div class="grid-charts">${sec('Renda mês a mês', '<div class="chart"><canvas id="ch-inc"></canvas></div><p class="muted small">Renda variável: planeje pelo mês mais fraco, não pelo melhor.</p>')}
  ${sec('Principais fontes (12 meses)', clients.length ? '<div class="chart"><canvas id="ch-cli"></canvas></div>' : empty('Registre entradas com o nome do cliente.'))}</div>
  ${sec('Quanto cada cliente paga (últimos 12 meses)', clients.length ? `<div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Total</th><th>%</th><th>Meses</th><th>Média/mês ativo</th></tr></thead><tbody>${clients.map((c) => `<tr><td>${esc(c.client)}</td><td>${F.brl(c.total)}</td><td>${F.pct(c.share, 0)}</td><td>${c.months}</td><td>${F.brl(c.avg)}</td></tr>`).join('')}</tbody></table></div>${clients[0]?.share > 0.5 ? `<p class="warn-text">⚠️ ${esc(clients[0].client)} representa ${F.pct(clients[0].share, 0)} da sua renda. Depender muito de um cliente aumenta o risco — mais um motivo para uma reserva robusta.</p>` : ''}` : empty('Sem dados de clientes ainda.'))}`;
}

// =====================================================================
export function contas() {
  const mk = ui.month;
  const list = F.billsOfMonth(mk, ui.scope);
  const paid = list.filter((b) => b.paid), pending = list.filter((b) => !b.paid);
  const income = F.avgMonthly(ui.scope === 'ALL' ? 'PF' : ui.scope, 3, 'income') || state.profile.monthlyIncomeEstimate;
  const fixed = F.monthlyFixed(ui.scope);
  const proj = Array.from({ length: 6 }, (_, i) => {
    const m = F.addMonths(F.monthKey(), i);
    const bills = F.billsOfMonth(m, ui.scope).filter((b) => !b.bill.cardId).reduce((s, b) => s + b.amount, 0);
    const cards = F.cardsOf(ui.scope).reduce((s, c) => s + (F.cardInvoices(c).find((x) => x.key === m && !x.paid)?.total || 0), 0);
    return { m, bills: F.round2(bills), cards: F.round2(cards), total: F.round2(bills + cards) };
  });
  mounts.push(() => chart('ch-proj', { type: 'bar', data: { labels: proj.map((p) => F.monthLabel(p.m)), datasets: [{ label: 'Contas fixas', data: proj.map((p) => p.bills), backgroundColor: palette()[0], stack: 'a' }, { label: 'Faturas (parcelas e compras)', data: proj.map((p) => p.cards), backgroundColor: palette()[3], stack: 'a' }] }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } }));
  const li = (b) => {
    const d = F.daysUntil(b.due);
    const st = b.paid ? '<span class="pill ok">Paga</span>' : d < 0 ? `<span class="pill bad">Atrasada ${-d}d</span>` : d <= 5 ? `<span class="pill warn">Vence em ${d}d</span>` : '<span class="pill">Pendente</span>';
    return `<li><div><b>${esc(b.bill.name)}</b><small>dia ${b.bill.dueDay} · ${esc(b.bill.frequency)} · ${esc(b.bill.cardId ? 'no cartão' : state.accounts.find((a) => a.id === b.bill.accountId)?.name || '')} <span class="badge ${b.bill.scope}">${b.bill.scope}</span></small></div><span>${F.brl(b.amount)}</span>${st}<button class="btn sm ${b.paid ? 'ghost' : ''}" data-act="pay-bill" data-id="${b.bill.id}" data-mk="${mk}">${b.paid ? 'Desfazer' : 'Pagar'}</button><button class="icon-btn" data-act="edit-bill" data-id="${b.bill.id}" aria-label="Editar">✎</button></li>`;
  };
  const inactive = state.bills.filter((b) => (ui.scope === 'ALL' || b.scope === ui.scope) && !list.some((x) => x.bill.id === b.id));
  return `<div class="toolbar">${monthNav()}${scopeTabs(ui.scope)}</div>
  <div class="kpis three">${kpi('Total do mês', F.brl(F.sum(list)), `${list.length} contas`)}${kpi('Pagas', F.brl(F.sum(paid)), `${paid.length}`, 'pos')}${kpi('Pendentes', F.brl(F.sum(pending)), `${pending.length}`, pending.length ? 'neg' : '')}</div>
  ${sec('Renda comprometida com contas fixas', income ? `${bar(fixed / income, fixed / income > 0.5 ? 'warn' : '')}<p><b>${F.pct(fixed / income, 0)}</b> da renda média (${F.brl(income)}) já está comprometida com ${F.brl(fixed)}/mês em contas fixas.${fixed / income > 0.5 ? ' Acima de 50% sobra pouco para imprevistos e investimentos.' : ''}</p>` : '<p class="muted">Registre entradas ou informe sua renda estimada em Ajustes para calcular.</p>')}
  <div class="row gap"><button class="btn primary" data-act="new-bill">+ Nova conta fixa</button></div>
  ${sec(`Contas de ${F.monthLabel(mk, true)}`, list.length ? `<ul class="list bills">${pending.map(li).join('')}${paid.map(li).join('')}</ul>` : empty('Nenhuma conta fixa para este mês.', '<button class="btn" data-act="new-bill">Cadastrar conta fixa</button>'))}
  ${inactive.length ? sec('Outras contas cadastradas (não vencem neste mês ou inativas)', `<ul class="list">${inactive.map((b) => `<li><div><b>${esc(b.name)}</b><small>${esc(b.frequency)} · ${b.active ? 'ativa' : 'inativa'}</small></div><span>${F.brl(b.amount)}</span><button class="icon-btn" data-act="edit-bill" data-id="${b.id}">✎</button></li>`).join('')}</ul>`) : ''}
  ${sec('Compromissos dos próximos 6 meses', `<div class="chart"><canvas id="ch-proj"></canvas></div><div class="table-wrap"><table><thead><tr><th>Mês</th><th>Contas fixas</th><th>Faturas</th><th>Total</th></tr></thead><tbody>${proj.map((p) => `<tr><td>${F.monthLabel(p.m)}</td><td>${F.brl(p.bills)}</td><td>${F.brl(p.cards)}</td><td><b>${F.brl(p.total)}</b></td></tr>`).join('')}</tbody></table></div><p class="muted small">Faturas futuras incluem as parcelas já assumidas. Compras ainda não feitas não entram.</p>`)}`;
}

// =====================================================================
export function cartoes() {
  const cards = F.cardsOf(ui.scope);
  if (!cards.length) return `<div class="toolbar">${scopeTabs(ui.scope)}</div>${empty('Nenhum cartão cadastrado.', '<button class="btn primary" data-act="new-card">Cadastrar cartão</button>')}`;
  return `<div class="toolbar">${scopeTabs(ui.scope)}<button class="btn primary sm" data-act="new-card">+ Cartão</button></div>
  <div class="kpis three">${kpi('Total comprometido', F.brl(F.cardDebt(ui.scope)), 'todas as faturas em aberto', 'neg')}${kpi('Limite total', F.brl(cards.reduce((s, c) => s + (c.limit || 0), 0)))}${kpi('Próximas faturas', F.brl(cards.reduce((s, c) => s + F.cardNextInvoice(c).total, 0)))}</div>
  ${cards.map((c) => {
    const out = F.cardOutstanding(c); const next = F.cardNextInvoice(c); const invs = F.cardInvoices(c);
    const items = F.cardItems(c);
    const active = items.filter((i) => i.n > 1 && !c.paidInvoices?.[i.invoice]).reduce((m, i) => { const k = i.tx.id; m[k] = m[k] || { tx: i.tx, left: 0, per: i.amount, n: i.n, nextNo: i.no }; m[k].left++; m[k].nextNo = Math.min(m[k].nextNo, i.no); return m; }, {});
    const subs = state.bills.filter((b) => b.cardId === c.id && b.active).concat(state.transactions.filter((t) => t.cardId === c.id && t.category === 'Assinaturas' && !t.billId && F.daysUntil(t.date) > -40));
    return sec(`💳 ${esc(c.name)} <span class="badge ${c.scope}">${c.scope}</span>`, `
      <p class="muted small">Fecha dia ${c.closingDay} · vence dia ${c.dueDay}</p>
      ${c.limit ? `${bar(out / c.limit, out / c.limit > 0.7 ? 'warn' : '')}<p>${F.brl(out)} comprometidos de ${F.brl(c.limit)} · <b>disponível ${F.brl(c.limit - out)}</b></p>` : ''}
      <div class="kpis two">${kpi('Próxima fatura', F.brl(next.total), `${F.monthLabel(next.key)} · vence ${F.fmtDate(next.due)}`)}${kpi('Parcelas futuras', F.brl(out - next.total), 'depois da próxima fatura')}</div>
      <h4>Faturas</h4><ul class="list">${invs.filter((i) => !i.paid || F.daysUntil(i.due) > -60).map((i) => `<li><div><b>${F.monthLabel(i.key)}</b><small>vence ${F.fmtDate(i.due)}</small></div><span>${F.brl(i.total)}</span>${i.paid ? '<span class="pill ok">Paga</span>' : ''}<button class="btn sm ${i.paid ? 'ghost' : ''}" data-act="pay-invoice" data-id="${c.id}" data-key="${i.key}">${i.paid ? 'Desfazer' : 'Pagar'}</button><button class="btn sm ghost" data-act="invoice-detail" data-id="${c.id}" data-key="${i.key}">Itens</button></li>`).join('') || '<li class="muted">Sem faturas.</li>'}</ul>
      ${Object.keys(active).length ? `<h4>Compras parceladas em andamento</h4><ul class="list">${Object.values(active).map((a) => `<li><div><b>${esc(a.tx.description)}</b><small>${F.brl(a.tx.amount)} em ${a.n}x · faltam ${a.left} parcela(s)</small></div><span>${F.brl(a.per)}/mês</span></li>`).join('')}</ul>` : ''}
      ${subs.length ? `<h4>Assinaturas cobradas neste cartão</h4><ul class="list">${subs.map((s) => `<li><span>${esc(s.name || s.description)}</span><b>${F.brl(s.amount)}</b></li>`).join('')}</ul>` : ''}
      <div class="row gap"><button class="btn sm" data-act="new-out-card" data-id="${c.id}">+ Compra</button><button class="btn sm ghost" data-act="edit-card" data-id="${c.id}">Editar cartão</button></div>`);
  }).join('')}`;
}
export function invoiceDetail(card, key) {
  const items = F.cardItems(card).filter((i) => i.invoice === key);
  return `<ul class="list">${items.map((i) => `<li data-act="edit-tx" data-id="${i.tx.id}"><div><b>${esc(i.tx.description)}</b><small>${F.fmtDate(i.tx.date)} · ${esc(i.tx.category)}${i.n > 1 ? ` · parcela ${i.no}/${i.n}` : ''}</small></div><span>${F.brl(i.amount)}</span></li>`).join('') || '<li>Sem itens</li>'}</ul><p><b>Total: ${F.brl(F.sum(items))}</b></p>`;
}

// =====================================================================
export function analise() {
  const sc = ui.scope === 'ALL' ? 'PF' : ui.scope;
  const r = analyze(ui.period, sc);
  mounts.push(() => {
    const cats = [...new Set([...Object.keys(r.byCatCur), ...Object.keys(r.byCatPrev)])];
    if (cats.length) chart('ch-an', { type: 'bar', data: { labels: cats, datasets: [{ label: r.prev.label, data: cats.map((c) => r.byCatPrev[c] || 0), backgroundColor: palette()[5], borderRadius: 3 }, { label: r.cur.label, data: cats.map((c) => r.byCatCur[c] || 0), backgroundColor: palette()[0], borderRadius: 3 }] }, options: { indexAxis: 'y', scales: { x: { ticks: { callback: (v) => 'R$ ' + v } }, y: { grid: { display: false } } } } });
  });
  return `<h2 class="page-title">Análise inteligente do meu dinheiro</h2>
  <div class="toolbar"><div class="seg">${['semana', 'mes', 'trimestre'].map((p) => `<button class="${ui.period === p ? 'on' : ''}" data-act="period" data-v="${p}">${{ semana: 'Semanal', mes: 'Mensal', trimestre: 'Trimestral' }[p]}</button>`).join('')}</div>
  <div class="seg">${['PF', 'PJ'].map((s) => `<button class="${sc === s ? 'on' : ''}" data-act="scope" data-v="${s}">${s}</button>`).join('')}</div></div>
  <div class="kpis two">${kpi(`Gastos (${r.cur.label})`, F.brl(r.totCur), `${r.prev.label}: ${F.brl(r.totPrev)}`, 'neg')}${kpi(`Entradas (${r.cur.label})`, F.brl(r.incCur), `${r.prev.label}: ${F.brl(r.incPrev)}`, 'pos')}</div>
  ${sec('Diagnóstico', r.items.length ? `<ul class="insights">${r.items.map(insightItem).join('')}</ul>` : empty('Nada a destacar neste período.'))}
  ${sec('Gastos por categoria: período atual × anterior', Object.keys(r.byCatCur).length + Object.keys(r.byCatPrev).length ? '<div class="chart tall"><canvas id="ch-an"></canvas></div>' : empty('Sem gastos nos períodos.'))}
  <p class="muted small">Todas as análises usam somente os seus lançamentos. ${ui.period === 'mes' ? 'O mês atual ainda está em andamento; comparações levam isso em conta.' : ''}</p>`;
}

// =====================================================================
export function investir() {
  const tabs = { perguntar: 'Perguntar', meus: 'Meus investimentos', ofertas: 'Ofertas do Inter', comparar: 'Comparador', guia: 'Guia de produtos' };
  const body = { perguntar: investAsk, meus: investMine, ofertas: investOffers, comparar: investCompare, guia: investGuide }[ui.investTab]();
  return `<h2 class="page-title">Estrategista de investimentos</h2>
  <div class="tabs">${Object.entries(tabs).map(([k, v]) => `<button class="${ui.investTab === k ? 'on' : ''}" data-act="invest-tab" data-v="${k}">${v}</button>`).join('')}</div>
  ${body}
  <p class="disclaimer">Este sistema organiza seus dados e faz cálculos educativos; não é recomendação de uma instituição financeira autorizada. Nenhuma aplicação é feita automaticamente — a decisão e a execução são suas. Rentabilidades passadas ou simuladas não garantem resultados futuros.</p>`;
}
function investMine() {
  const list = F.investmentsOf(ui.scope);
  return `<div class="toolbar">${scopeTabs(ui.scope)}<button class="btn primary sm" data-act="new-investment">+ Investimento</button></div>
  <div class="kpis three">${kpi('Total investido', F.brl(F.investedTotal(ui.scope)))}${kpi('Reserva PF', F.brl(F.reserveTotal('PF')))}${kpi('Reserva PJ', F.brl(F.reserveTotal('PJ')))}</div>
  ${list.length ? `<ul class="list inv">${list.map((i) => {
    const k = I.KINDS[i.kind]; const fgcWarn = k?.fgc && i.balance > I.FGC_LIMIT;
    return `<li><div><b>${esc(i.name)}</b><small>${esc(k?.label || i.kind)} · ${i.rate ? (i.rateType === 'cdi' ? `${i.rate}% do CDI` : i.rateType === 'pre' ? `${i.rate}% a.a.` : `IPCA + ${i.rate}%`) : 'taxa não informada'} · ${{ reserva: 'Reserva', meta: 'Meta', longo: 'Longo prazo' }[i.purpose]} · atualizado ${F.fmtDate(i.updatedAt)} <span class="badge ${i.scope}">${i.scope}</span>${fgcWarn ? ' · <span class="neg">acima do limite do FGC</span>' : ''}</small></div><b>${F.brl(i.balance)}</b>
    <div class="row gap"><button class="btn sm" data-act="inv-move" data-id="${i.id}" data-v="aplicar">Aplicar</button><button class="btn sm" data-act="inv-move" data-id="${i.id}" data-v="resgatar">Resgatar</button><button class="btn sm ghost" data-act="inv-move" data-id="${i.id}" data-v="atualizar">Atualizar saldo</button><button class="icon-btn" data-act="edit-investment" data-id="${i.id}">✎</button></div></li>`;
  }).join('')}</ul>` : empty('Nenhum investimento cadastrado.', '<button class="btn primary" data-act="new-investment">Cadastrar investimento</button>')}
  <p class="muted small">Atualize o saldo pelo app do Inter de vez em quando — o sistema não acessa sua conta de investimentos automaticamente.</p>`;
}
function investAsk() {
  const q = ui.ask || { amount: '', mode: 'income', scope: 'PF', covers: false };
  let result = '';
  if (q.amount > 0) result = renderPlan(I.distribute({ amount: q.amount, scope: q.scope, mode: q.mode, coversCommitments: q.covers }));
  return `<section class="card ask"><form data-form="ask">
    <p class="lead">Pergunte ao sistema:</p>
    <div class="seg wide">${['income', 'stock'].map((m) => `<button type="button" class="${q.mode === m ? 'on' : ''}" data-act="ask-mode" data-v="${m}">${m === 'income' ? '“Recebi R$ X. O que faço?”' : '“Tenho R$ X guardados. Onde deixo?”'}</button>`).join('')}</div>
    <div class="grid2"><label>Valor<input name="amount" inputmode="decimal" required value="${q.amount ? String(q.amount).replace('.', ',') : ''}" placeholder="Ex.: 1.500,00"></label>
    <label>Dinheiro de<select name="scope">${opt('PF', 'Pessoa Física', q.scope)}${opt('PJ', 'Empresa (MEI)', q.scope)}</select></label></div>
    <label class="switch"><input type="checkbox" name="covers" ${q.covers ? 'checked' : ''}> As contas e faturas dos próximos 30 dias já estão garantidas com outro dinheiro</label>
    <button class="btn primary block">Analisar</button></form></section>${result}`;
}
export function renderPlan(plan) {
  const k = { imposto: '🧾', compromisso: '📌', prolabore: '👤', reserva: '🛟', meta: '🎯', longo: '📈', livre: '🎉', dizimo: '⛪' };
  const adv = (a) => {
    if (!a) return '';
    if (!a.best) return `<div class="advice"><b>Onde aplicar:</b> ${esc(a.generic)}.<br><span class="muted small">${esc(a.why)}</span></div>`;
    return `<div class="advice"><b>Onde aplicar:</b> ${esc(a.best.offer.name)} <span class="muted small">(taxa informada em ${F.fmtDate(a.best.offer.verifiedAt)})</span><br><span class="small">${esc(a.why)}</span>${a.ranked.length > 1 ? `<details><summary>Alternativas comparadas</summary><ul>${a.ranked.slice(0, 4).map((r) => `<li>${esc(r.offer.name)} — ${F.pct(r.sim.annualNet, 2)} líquido a.a.${r.sim.exempt ? ' (isento de IR)' : ` (IR ${F.pct(r.sim.irRate, 1)})`}</li>`).join('')}</ul></details>` : ''}</div>`;
  };
  return `<section class="card plan"><header class="card-h"><h3>Proposta para ${F.brl(plan.amount)} (${plan.scope === 'PF' ? 'pessoal' : 'empresa'})</h3></header>
    ${plan.warning ? `<p class="warn-text">${esc(plan.warning)}</p>` : ''}
    <ol class="steps">${plan.steps.map((s) => `<li><div class="step-h"><span>${k[s.kind] || '•'} ${esc(s.label)}</span><b>${F.brl(s.value)}</b></div>${bar(s.value / plan.amount)}<p class="small">${esc(s.why)}</p>${adv(s.advice)}</li>`).join('')}</ol>
    <p class="muted small">Ordem usada: obrigações primeiro (imposto, dízimo, contas e faturas), depois reserva, metas e longo prazo. Percentuais e prioridades podem ser ajustados em "Dividir meu dinheiro".</p>
    <button class="btn ghost sm" data-act="save-plan">Salvar esta proposta no histórico</button></section>`;
}
function investOffers() {
  return `<section class="card"><p>Aqui você registra as taxas <b>que vê no app do Inter</b> (PF e PJ). O sistema não inventa rentabilidades: as recomendações usam estas ofertas, com a data da consulta.</p>
  <p class="muted small">Como fazer: abra o app Inter › Investir › Renda fixa (ou Porquinho / Tesouro Direto), anote nome, taxa, prazo, liquidez e mínimo. Faça isso nas contas PF e PJ — os produtos podem ser diferentes.</p>
  <button class="btn primary" data-act="new-offer">+ Cadastrar oferta</button></section>
  ${state.offers.length ? `<ul class="list">${state.offers.map((o) => { const old = F.daysUntil(o.verifiedAt) < -30; const sim = I.simulate({ amount: 1000, days: o.liquidity === 'vencimento' && o.maturity ? Math.max(30, F.daysUntil(o.maturity)) : 365, kind: o.kind, rateType: o.rateType, rate: o.rate, scope: 'PF' }); return `<li data-act="edit-offer" data-id="${o.id}"><div><b>${esc(o.name)}</b><small>${esc(I.KINDS[o.kind]?.label)} · ${o.rateType === 'cdi' ? `${o.rate}% do CDI` : o.rateType === 'pre' ? `${o.rate}% a.a.` : `IPCA + ${o.rate}%`} · ${{ diaria: 'liquidez diária', carencia: `carência ${o.graceDays || '?'} dias`, vencimento: `vence ${F.fmtDate(o.maturity)}` }[o.liquidity]} · mín. ${F.brl(o.minimum || 0)} · ${[o.pf !== false ? 'PF' : '', o.pj ? 'PJ' : ''].filter(Boolean).join('/')}</small><small class="${old ? 'neg' : 'muted'}">Consultado em ${F.fmtDate(o.verifiedAt)}${old ? ' — desatualizado, confira de novo' : ''}</small></div><span class="small">${F.pct(sim.annualNet, 2)}<br><span class="muted">líquido a.a. (PF)</span></span></li>`; }).join('')}</ul>` : empty('Nenhuma oferta cadastrada ainda.')}`;
}
function investCompare() {
  const c = ui.compare || (ui.compare = { amount: 5000, days: 365, scope: 'PF', items: [
    { name: 'CDB 100% do CDI (exemplo)', kind: 'cdb_diaria', rateType: 'cdi', rate: 100 },
    { name: 'CDB 105% do CDI (exemplo)', kind: 'cdb_prazo', rateType: 'cdi', rate: 105 },
    { name: 'LCI 90% do CDI (exemplo)', kind: 'lci', rateType: 'cdi', rate: 90 },
  ] });
  const cdi = state.profile.cdiAnnual ?? I.MARKET_REF.cdiApprox;
  const res = c.items.map((it) => ({ it, r: I.simulate({ amount: c.amount, days: c.days, kind: it.kind, rateType: it.rateType, rate: Number(it.rate), scope: c.scope }) }));
  const best = res.reduce((a, b) => (b.r.net > (a?.r.net ?? -1) ? b : a), null);
  mounts.push(() => chart('ch-cmpinv', { type: 'bar', data: { labels: res.map((x) => x.it.name), datasets: [{ label: 'Rendimento líquido', data: res.map((x) => x.r.yieldNet), backgroundColor: palette()[1], borderRadius: 4 }, { label: 'Impostos e taxas', data: res.map((x) => x.r.ir + x.r.iof + x.r.custody), backgroundColor: palette()[3], borderRadius: 4 }] }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } }));
  return `<section class="card"><form data-form="compare">
    <div class="grid3"><label>Valor<input name="amount" inputmode="decimal" value="${String(c.amount).replace('.', ',')}"></label>
    <label>Prazo (dias)<input type="number" name="days" min="1" value="${c.days}"></label>
    <label>Titular<select name="scope">${opt('PF', 'Pessoa Física', c.scope)}${opt('PJ', 'Empresa', c.scope)}</select></label></div>
    <div class="row gap wrap">${[30, 90, 180, 365, 720, 1095].map((d) => `<button type="button" class="chip ${c.days === d ? 'on' : ''}" data-act="cmp-days" data-v="${d}">${d < 365 ? d + ' dias' : d / 365 + (d === 365 ? ' ano' : ' anos')}</button>`).join('')}</div>
    <div class="cmp-items">${c.items.map((it, i) => `<div class="cmp-item"><input name="n${i}" value="${esc(it.name)}" aria-label="Nome"><select name="k${i}" aria-label="Tipo">${Object.entries(I.KINDS).map(([k, v]) => opt(k, v.label, it.kind)).join('')}</select><select name="t${i}" aria-label="Indexador">${opt('cdi', '% CDI', it.rateType)}${opt('pre', '% a.a.', it.rateType)}${opt('ipca', 'IPCA+', it.rateType)}</select><input name="r${i}" inputmode="decimal" value="${String(it.rate).replace('.', ',')}" aria-label="Taxa"><button type="button" class="icon-btn" data-act="cmp-del" data-v="${i}" aria-label="Remover">✕</button></div>`).join('')}</div>
    <div class="row gap"><button type="button" class="btn sm" data-act="cmp-add">+ Produto</button>${state.offers.length ? '<button type="button" class="btn sm" data-act="cmp-offers">Usar minhas ofertas do Inter</button>' : ''}<button class="btn primary sm">Calcular</button></div>
    <p class="muted small">CDI usado: ${String(cdi).replace('.', ',')}% a.a. (altere em Ajustes). IPCA usado: ${String(state.profile.ipcaAnnual ?? 4.5).replace('.', ',')}% a.a. Supõe CDI constante no período.</p></form></section>
  <section class="card"><div class="table-wrap"><table class="cmp"><thead><tr><th>Produto</th><th>Bruto</th><th>IR</th><th>IOF</th><th>Custódia</th><th>Valor final líquido</th><th>Líquido a.a.</th><th>Liquidez / FGC</th></tr></thead><tbody>
    ${res.map((x) => `<tr class="${x === best ? 'best' : ''}"><td>${esc(x.it.name)}${x === best ? ' 🏆' : ''}</td><td>${F.brl(x.r.yieldGross)}</td><td>${x.r.exempt ? 'Isento' : `${F.brl(x.r.ir)} (${F.pct(x.r.irRate, 1)})`}</td><td>${F.brl(x.r.iof)}</td><td>${F.brl(x.r.custody)}</td><td><b>${F.brl(x.r.net)}</b></td><td>${F.pct(x.r.annualNet, 2)}</td><td class="small">${esc(I.KINDS[x.it.kind].liquidity)} · ${I.KINDS[x.it.kind].fgc ? 'FGC' : x.it.kind.startsWith('tesouro') ? 'Tesouro Nacional' : 'sem FGC'}</td></tr>`).join('')}
  </tbody></table></div><div class="chart"><canvas id="ch-cmpinv"></canvas></div>
  ${res.filter((x) => I.KINDS[x.it.kind].taxExemptPF && x.it.rateType === 'cdi').map((x) => `<p class="small">💡 ${esc(x.it.name)} isento equivale a um CDB de <b>${I.cdbEquivalent(Number(x.it.rate), c.days).toFixed(1).replace('.', ',')}% do CDI</b> nesse prazo (${c.scope === 'PJ' ? 'atenção: para CNPJ não há isenção' : 'pessoa física'}).</p>`).join('')}
  <p class="muted small">Regras aplicadas: IR regressivo (22,5% até 180 dias; 20% até 360; 17,5% até 720; 15% acima), IOF regressivo nos primeiros 29 dias, isenção de IR de LCI/LCA/CRI/CRA só para pessoa física, taxa B3 de 0,20% a.a. no Tesouro (Tesouro Selic isento até R$ 10 mil). Fundos podem ter taxa de administração e come-cotas, não incluídos aqui.</p></section>`;
}
function investGuide() {
  const date = I.MARKET_REF.date;
  return `<section class="card"><p>Ficha de cada tipo de investimento disponível em bancos como o Inter. <b>Rentabilidade e valor mínimo vêm das ofertas que você cadastrar</b> (as taxas mudam diariamente e variam entre PF e PJ). Regras gerais conferidas em ${F.fmtDate(date)}.</p>
  <p class="muted small">${esc(I.MARKET_REF.selicNote)} ${esc(I.MARKET_REF.cdiNote)}</p></section>
  ${Object.entries(I.KINDS).map(([key, k]) => {
    const offers = state.offers.filter((o) => o.kind === key);
    const row = (n, l, v) => `<tr><th>${n}. ${l}</th><td>${v}</td></tr>`;
    return sec(esc(k.label), `<div class="table-wrap"><table class="spec">
      ${row(1, 'Nome', esc(k.label) + (offers.length ? `<br><small>${offers.map((o) => esc(o.name)).join(', ')}</small>` : ''))}
      ${row(2, 'Rentabilidade', offers.length ? offers.map((o) => `${o.rateType === 'cdi' ? `${o.rate}% do CDI` : o.rateType === 'pre' ? `${o.rate}% a.a.` : `IPCA + ${o.rate}%`} <small class="muted">(${F.fmtDate(o.verifiedAt)})</small>`).join('<br>') : '<span class="muted">Consulte no app do Inter e cadastre em "Ofertas"</span>')}
      ${row(3, '% do CDI', key.startsWith('tesouro_ipca') || key === 'tesouro_pre' ? 'Não se aplica (prefixado ou inflação)' : 'Quando pós-fixado, em % do CDI')}
      ${row(4, 'Prazo', key.includes('diaria') || key === 'porquinho' ? 'Sem prazo mínimo' : key === 'lci' || key === 'lca' ? 'Mínimo de 6 meses (pós/prefixadas, regra CMN vigente desde 2025)' : key.startsWith('tesouro') ? 'Vencimento do título (pode vender antes)' : 'Definido na oferta')}
      ${row(5, 'Liquidez', esc(k.liquidity))}
      ${row(6, 'Valor mínimo', offers.length ? offers.map((o) => F.brl(o.minimum || 0)).join(' / ') : '<span class="muted">Ver na oferta</span>')}
      ${row(7, 'Tributação', k.taxExemptPF ? 'PF: isento de IR. PJ: IR pela tabela regressiva.' : key.startsWith('fundo') ? 'IR regressivo + come-cotas semestral' : 'IR regressivo: 22,5% → 15% conforme o prazo; IOF se resgatar antes de 30 dias')}
      ${row(8, 'Riscos', esc(k.risk))}
      ${row(9, 'FGC', k.fgc ? 'Sim, até R$ 250 mil por CPF/CNPJ por instituição' : key.startsWith('tesouro') ? 'Não precisa: garantido pelo Tesouro Nacional' : 'Não')}
      ${row(10, 'Vantagens', k.pros.map(esc).join('; '))}
      ${row(11, 'Desvantagens', k.cons.map(esc).join('; '))}
      <tr><th>PF / PJ</th><td>PF: ${k.pf ? 'sim' : 'não'} · PJ: ${k.pj === null ? 'confirmar no app PJ' : k.pj ? 'em geral sim — confirme no app PJ' : 'não (só CPF)'}</td></tr>
    </table></div>${k.note ? `<p class="muted small">${esc(k.note)}</p>` : ''}`);
  }).join('')}`;
}

// =====================================================================
export function reserva() {
  const blocks = ['PF', 'PJ'].map((sc) => {
    const r = F.reserveStatus(sc);
    const savings = F.avgMonthly(sc, 3, 'balance');
    const monthsTo = r.missing > 0 && savings > 0 ? Math.ceil(r.missing / savings) : null;
    const suggestMonthly = r.missing > 0 ? F.round2(r.missing / 12) : 0;
    const adv = I.productAdvice('reserva', sc, Math.max(suggestMonthly, 100));
    const invs = F.investmentsOf(sc).filter((i) => i.purpose === 'reserva');
    return sec(sc === 'PF' ? '🛟 Reserva pessoal' : '🏢 Reserva da empresa', `
      <div class="ring-row">${H.ring(r.ideal > 0 ? r.progress : 0, r.ideal > 0 ? F.pct(r.progress, 0) : '—', { size: 104, warn: r.ideal > 0 && r.progress < 0.34 })}<div><b>${r.ideal > 0 ? (r.missing > 0 ? `Faltam ${F.brl(r.missing)}` : 'Reserva completa ✔') : 'Informe seus gastos essenciais'}</b><p class="muted small">${r.coveredMonths != null ? `Cobre ${r.coveredMonths.toFixed(1)} de ${r.months} meses de despesas` : 'Defina a base em Meu dinheiro hoje'}</p></div></div>
      <div class="kpis two">${kpi('Valor atual', F.brl(r.current))}${kpi('Valor ideal', r.ideal ? F.brl(r.ideal) : '—', `${r.months} meses × ${F.brl(r.base.total)}`)}${kpi('Quanto falta', F.brl(r.missing), '', r.missing ? 'neg' : 'pos')}${kpi('Meses cobertos', r.coveredMonths != null ? r.coveredMonths.toFixed(1) : '—', `meta: ${r.months}`)}${kpi('Guardar por mês (meta em 12 meses)', F.brl(suggestMonthly))}${kpi('Previsão no ritmo atual', monthsTo ? `${monthsTo} meses` : r.missing === 0 && r.ideal ? 'Completa ✔' : '—', monthsTo ? `por volta de ${F.monthLabel(F.addMonths(F.monthKey(), monthsTo), true)}` : savings != null ? `sobra média: ${F.brl(savings)}/mês` : 'sem histórico')}</div>
      <p class="small">Base de cálculo: ${sc === 'PF' ? `despesas essenciais de ${F.brl(r.base.total)}/mês (contas fixas ${F.brl(r.base.fixed)} + essenciais variáveis ${F.brl(r.base.variable)}, ${esc(r.base.basis)})` : `despesas fixas da empresa (${F.brl(r.base.total)}/mês)`}.</p>
      ${sc === 'PF' ? '<p class="muted small">Para renda variável (prestador de serviço), o recomendado é de 6 a 12 meses de despesas essenciais. Ajuste em Ajustes › Reserva.</p>' : '<p class="muted small">A reserva da empresa fica no CNPJ e cobre meses fracos de faturamento (DAS, softwares, manutenção). Não misture com a reserva pessoal.</p>'}
      <h4>Onde deixar a reserva</h4><div class="advice">${adv.best ? `<b>${esc(adv.best.offer.name)}</b> — ${esc(adv.why)}` : `${esc(adv.generic)}.<br><span class="muted small">${esc(adv.why)}</span>`}</div>
      <p class="small">Requisitos de uma boa reserva: <b>liquidez diária</b>, <b>baixo risco</b> (FGC ou Tesouro) e render pelo menos ~100% do CDI. Evite LCI/LCA (carência), Tesouro Prefixado/IPCA+ (oscilam) e fundos com taxa.</p>
      ${invs.length ? `<h4>Investimentos marcados como reserva</h4><ul class="list">${invs.map((i) => `<li><span>${esc(i.name)}</span><b>${F.brl(i.balance)}</b></li>`).join('')}</ul>` : `<p class="muted">Nenhum investimento marcado como reserva (${sc}). <button class="btn sm" data-act="new-investment">Cadastrar</button></p>`}`);
  });
  return `<h2 class="page-title">Reserva de emergência</h2>${blocks.join('')}`;
}

// =====================================================================
export function dividir() {
  const p = state.profile, d = p.distribution;
  const recent = state.transactions.filter((t) => t.type === 'in').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const plan = ui.divPlan ? renderPlan(ui.divPlan) : '';
  const saved = Array.isArray(p.splitRules);
  // Se ainda não salvou, já começa com o que você pediu: dízimo 10% e guardar 25% (editável).
  const draft = ui.splitDraft || (saved ? p.splitRules.map((r) => ({ ...r })) : [{ name: 'Dízimo', kind: 'dizimo', pct: p.tithePct || 10 }, { name: 'Guardar', kind: 'guardar', pct: 25 }]);
  ui.splitDraft = draft;
  const sp = F.splitAmount(1000, draft);
  const colors = ['#fbbf24', '#2dd4bf', '#60a5fa', '#c084fc', '#fb7185', '#a3e635'];
  const prog = F.splitProgress();
  mounts.push(() => {
    const inp = document.getElementById('split-try'); const out = document.getElementById('split-out');
    if (!inp || !out) return;
    const show = () => { const v = F.parseMoney(inp.value); out.innerHTML = splitList(F.splitAmount(v > 0 ? v : 0, F.splitRules()), colors); };
    inp.addEventListener('input', show); show();
  });
  return `<header class="page-head"><h2 class="page-title">Minhas porcentagens</h2><p class="muted">Defina quanto separar de tudo que você recebe. A cada entrada, eu mostro o valor de cada parte.</p></header>

  <section class="card"><header class="card-h"><h3>Minhas regras</h3>${saved ? '<span class="pill ok">Salvas</span>' : '<span class="pill warn">Ainda não salvas</span>'}</header>
  <form data-form="split-rules" class="split-form">
    <div class="split-stack" aria-hidden="true">${sp.items.map((i, k) => `<span style="flex:${i.rule.pct};background:${colors[k % colors.length]};color:${colors[k % colors.length]}"></span>`).join('')}<span style="flex:${Math.max(0, 100 - sp.totalPct)}" class="free"></span></div>
    <div class="split-rows">${draft.map((r, k) => `<div class="split-row">
      <i class="dot" style="background:${colors[k % colors.length]};color:${colors[k % colors.length]}"></i>
      <input name="name_${k}" value="${esc(r.name)}" placeholder="Nome" aria-label="Nome">
      <select name="kind_${k}" aria-label="Tipo">${Object.entries(F.SPLIT_KINDS).map(([v, x]) => opt(v, x.label, r.kind)).join('')}</select>
      <label class="pct-in"><input name="pct_${k}" type="number" inputmode="decimal" min="0" max="100" step="0.5" value="${r.pct}" aria-label="Porcentagem"><span>%</span></label>
      <button type="button" class="icon-btn" data-act="split-del" data-v="${k}" aria-label="Remover">✕</button></div>`).join('')}</div>
    <button type="button" class="btn ghost" data-act="split-add">+ Adicionar porcentagem</button>
    <div class="split-total"><span>Separando</span><b class="${sp.totalPct > 100 ? 'neg' : ''}">${String(sp.totalPct).replace('.', ',')}%</b><span>Fica livre para contas e gastos</span><b class="pos">${String(Math.max(0, 100 - sp.totalPct)).replace('.', ',')}%</b></div>
    <label>Calcular as porcentagens sobre<select name="splitBase">${opt('ALL', 'Tudo que eu recebo (PF + PJ)', p.splitBase || 'ALL')}${opt('PF', 'Só o que entra na conta PF', p.splitBase)}</select></label>
    <button class="btn primary big">Salvar minhas porcentagens</button>
  </form></section>

  <section class="card"><header class="card-h"><h3>Recebi um valor. Quanto separo?</h3></header>
    <input id="split-try" class="amount in" inputmode="decimal" placeholder="0,00" aria-label="Valor recebido">
    <div id="split-out"></div>
  </section>

  ${prog.rows.length ? `<section class="card"><header class="card-h"><h3>Este mês</h3><span class="muted small">Recebido: <b>${F.brl(prog.base)}</b></span></header>
    <div class="ring-grid">${prog.rows.map((r, k) => `<div class="ring-cell">${H.ring(r.done == null || !r.target ? 0 : r.done / r.target, r.done == null ? `${String(r.rule.pct).replace('.', ',')}%` : F.pct(r.target ? Math.min(1, r.done / r.target) : 0, 0), { size: 84, warn: r.missing > 0 })}
      <b>${esc(r.rule.name)} · ${String(r.rule.pct).replace('.', ',')}%</b><span>Meta: ${F.brl(r.target)}</span><span class="${r.missing > 0 ? 'neg' : 'pos'}">${!r.target ? 'aguardando entradas' : r.done == null ? 'sem acompanhamento' : r.missing > 0 ? `Falta ${F.brl(r.missing)}` : 'Separado ✔'}</span></div>`).join('')}</div>
    <p class="muted small">Dízimo: conta os gastos na categoria "Igreja e dízimo". Guardar e investir: contam as aplicações registradas em Investir › Aplicar.</p></section>` : ''}

  ${recent.length ? sec('Últimas entradas', `<ul class="list roomy">${recent.map((t) => { const x = F.splitAmount(t.amount); return `<li><div><b>${esc(t.description)}</b><small>${F.fmtDate(t.date)} · ${F.brl(t.amount)} <span class="badge ${F.txScope(t)}">${F.txScope(t)}</span></small>${x.items.length ? `<small>${x.items.map((i) => `${esc(i.rule.name)} ${F.brl(i.value)}`).join(' · ')} · livre ${F.brl(x.rest)}</small>` : ''}</div><button class="btn sm ghost" data-act="divide-tx" data-id="${t.id}">Plano</button></li>`; }).join('')}</ul>`) : ''}

  ${plan}
  <details class="card more"><summary>Plano detalhado (avançado)</summary>
  <p class="muted small">Considera contas a pagar, DAS, pró-labore, reserva e metas para sugerir para onde vai o que sobra.</p>
  <form data-form="divide" class="row gap wrap end"><label>Valor<input name="amount" inputmode="decimal" placeholder="0,00"></label><label>Conta<select name="scope">${opt('PF', 'PF')}${opt('PJ', 'PJ')}</select></label><button class="btn primary">Gerar plano</button></form>
  <form data-form="dist-config">
    <p class="small">Depois das obrigações, o que sobra é dividido assim:</p>
    <div class="grid2"><label>% livre para gastar (do que sobra)<input type="number" name="freePctOfSurplus" min="0" max="100" value="${d.freePctOfSurplus}"></label>
    <label>Peso: reserva de emergência<input type="number" name="reservePct" min="0" max="100" value="${d.reservePct}"></label>
    <label>Peso: metas<input type="number" name="goalsPct" min="0" max="100" value="${d.goalsPct}"></label>
    <label>Peso: longo prazo<input type="number" name="longTermPct" min="0" max="100" value="${d.longTermPct}"></label></div>
    <button class="btn">Salvar pesos</button></form>
  ${state.plans.length ? `<h4>Histórico de propostas</h4><ul class="list">${state.plans.slice(0, 15).map((pl) => `<li><div><b>${F.brl(pl.amount)} (${pl.scope})</b><small>${F.fmtDate(pl.date)} · ${pl.steps.map((s) => `${s.label}: ${F.brl(s.value)}`).join(' · ')}</small></div></li>`).join('')}</ul>` : ''}
  </details>`;
}
export function splitList(x, colors = ['#fbbf24', '#2dd4bf', '#60a5fa', '#c084fc', '#fb7185', '#a3e635']) {
  if (!x.items.length) return '<p class="muted">Salve suas porcentagens acima para ver a divisão.</p>';
  return `<ul class="split-list">${x.items.map((i, k) => `<li><i class="dot" style="background:${colors[k % colors.length]};color:${colors[k % colors.length]}"></i><span>${esc(i.rule.name)} <small>${String(i.rule.pct).replace('.', ',')}%</small></span><b>${F.brl(i.value)}</b></li>`).join('')}
    <li class="rest"><i class="dot"></i><span>Livre para contas e gastos</span><b>${F.brl(x.rest)}</b></li></ul>`;
}

// =====================================================================
export function metas() {
  const goals = state.goals.filter((g) => g.active !== false);
  const rates = I.scenarioRates();
  const months = Math.max(1, F.monthsBetween(F.monthKey(), '2027-12'));
  const nw = F.netWorth('ALL').total;
  const savings = F.avgMonthly('ALL', 3, 'balance');
  const monthly = savings != null ? Math.max(0, savings) : 0;
  const proj = { conservador: I.projectValue(nw, monthly * 0.8, months, rates.conservador), intermediario: I.projectValue(nw, monthly, months, rates.intermediario), otimista: I.projectValue(nw, monthly * 1.2, months, rates.otimista) };
  mounts.push(() => {
    const labels = Array.from({ length: months }, (_, i) => F.monthLabel(F.addMonths(F.monthKey(), i + 1)));
    const pal = palette();
    chart('ch-proj27', { type: 'line', data: { labels, datasets: [{ label: 'Conservador', data: proj.conservador, borderColor: pal[3], tension: 0.2, pointRadius: 0 }, { label: 'Intermediário', data: proj.intermediario, borderColor: pal[0], tension: 0.2, pointRadius: 0 }, { label: 'Otimista', data: proj.otimista, borderColor: pal[1], tension: 0.2, pointRadius: 0 }] } });
    const snaps = Object.keys(state.snapshots).sort();
    if (snaps.length) chart('ch-evo', { type: 'bar', data: { labels: snaps.map((m) => F.monthLabel(m)), datasets: [{ label: 'Patrimônio', data: snaps.map((m) => state.snapshots[m].netWorth), backgroundColor: pal[0], borderRadius: 4 }, { label: 'Reserva', data: snaps.map((m) => state.snapshots[m].reserve), backgroundColor: pal[2], borderRadius: 4 }] } });
  });
  const goalCard = (g) => {
    if (g.kind === 'aporte') {
      const done = F.monthSummary(F.monthKey(), 'ALL').investedMonth;
      return sec(`🎯 ${esc(g.name)}`, `${bar(g.target ? done / g.target : 0)}<p>Aplicado neste mês: <b>${F.brl(done)}</b> de ${F.brl(g.target)} · prazo ${F.fmtDate(g.deadline)}</p><button class="btn sm ghost" data-act="edit-goal" data-id="${g.id}">Editar</button>`);
    }
    if (g.kind === 'reduzir') {
      const spent = F.monthSummary(F.monthKey(), 'PF').byCat[g.category] || 0;
      return sec(`🎯 ${esc(g.name)}`, `${bar(g.target ? spent / g.target : 0, spent > g.target ? 'warn' : '')}<p>${esc(g.category)} neste mês: <b>${F.brl(spent)}</b> / limite ${F.brl(g.target)}</p><button class="btn sm ghost" data-act="edit-goal" data-id="${g.id}">Editar</button>`);
    }
    const st = I.goalStatus(g);
    return sec(`🎯 ${esc(g.name)}`, `<div class="ring-row">${H.ring(st.progress, st.progress != null ? F.pct(st.progress, 0) : '—', { size: 96 })}<div><b>${F.brl(st.current)}</b><p class="muted small">de ${F.brl(st.target)}</p></div></div><p>Faltam ${F.brl(st.missing)} · prazo ${F.fmtDate(g.deadline)} (${st.months} meses)</p>
      <div class="kpis three">${kpi('Conservador', F.brl(st.need.conservador), 'por mês')}${kpi('Intermediário', F.brl(st.need.intermediario), 'por mês')}${kpi('Otimista', F.brl(st.need.otimista), 'por mês')}</div>
      <button class="btn sm ghost" data-act="edit-goal" data-id="${g.id}">Editar</button>`);
  };
  return `<h2 class="page-title">Minha evolução até dezembro de 2027</h2>
  <section class="card"><div class="kpis three">${kpi('Patrimônio hoje', F.brl(nw))}${kpi('Meses até dez/2027', months)}${kpi('Sobra média mensal', savings != null ? F.brl(savings) : '—', 'últimos 3 meses (PF+PJ)')}</div>
  <div class="kpis three">${kpi('Projeção conservadora', F.brl(proj.conservador.at(-1)), `sobra −20%, ${F.pct(rates.conservador)} a.a. líq.`)}${kpi('Intermediária', F.brl(proj.intermediario.at(-1)), `sobra atual, ${F.pct(rates.intermediario)} a.a. líq.`)}${kpi('Otimista', F.brl(proj.otimista.at(-1)), `sobra +20%, ${F.pct(rates.otimista)} a.a. líq.`)}</div>
  <div class="chart"><canvas id="ch-proj27"></canvas></div>
  <p class="disclaimer">Projeções são estimativas, não garantias. Supõem que você mantenha a sobra média dos últimos meses e rendimentos líquidos de ${state.profile.scenarios.conservador}%, ${state.profile.scenarios.intermediario}% e ${state.profile.scenarios.otimista}% do CDI atual (após IR de 17,5%). Mudanças na Selic, na sua renda ou nos gastos mudam o resultado.</p></section>
  <div class="row gap"><button class="btn primary" data-act="new-goal">+ Nova meta</button></div>
  ${goals.length ? goals.map(goalCard).join('') : empty('Nenhuma meta ainda. Sugestões: completar a reserva, juntar para equipamento, atingir um patrimônio, investir todo mês, reduzir delivery.')}
  ${sec('Evolução mês a mês', Object.keys(state.snapshots).length ? '<div class="chart"><canvas id="ch-evo"></canvas></div>' : empty('O registro mensal começa a partir de agora.'))}`;
}

// =====================================================================
export function relatorioData(mk) {
  const s = F.monthSummary(mk, 'ALL'), pf = F.monthSummary(mk, 'PF'), pj = F.monthSummary(mk, 'PJ');
  const prev = F.monthSummary(F.addMonths(mk, -1), 'ALL');
  const snap = state.snapshots[mk], psnap = state.snapshots[F.addMonths(mk, -1)];
  const biggest = [...s.ex].sort((a, b) => b.amount - a.amount).slice(0, 8);
  const small = s.ex.filter((e) => e.amount <= 40 && !e.fixed && !['Saúde e medicamentos', 'Impostos e MEI'].includes(e.category));
  const isCurrent = mk === F.monthKey();
  const ins = isCurrent ? analyze('mes', 'PF').items : [];
  return { mk, s, pf, pj, prev, snap, psnap, biggest, small, ins, isCurrent };
}
export function relatorios() {
  const r = relatorioData(ui.month);
  const d = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${F.pct(Math.abs(a / b - 1), 0)}` : '');
  return `<div class="toolbar">${monthNav()}</div>
  <section class="card report" id="report"><h2>Relatório de ${F.monthLabel(ui.month, true)}${r.isCurrent ? ' <small class="muted">(parcial)</small>' : ''}</h2>
  <div class="kpis">${kpi('Total recebido', F.brl(r.s.income), `${d(r.s.income, r.prev.income)} vs mês anterior`, 'pos')}${kpi('Total gasto', F.brl(r.s.expense), `${d(r.s.expense, r.prev.expense)} vs mês anterior`, 'neg')}${kpi('Total investido no mês', F.brl(r.s.investedMonth), r.s.redeemedMonth ? `resgatado: ${F.brl(r.s.redeemedMonth)}` : '')}${kpi('Total economizado', F.brl(r.s.balance), r.s.savingsRate != null ? `${F.pct(r.s.savingsRate)} da renda` : '', r.s.balance < 0 ? 'neg' : 'pos')}</div>
  <div class="table-wrap"><table><thead><tr><th></th><th>Pessoal</th><th>Empresa</th><th>Consolidado</th></tr></thead><tbody>
    <tr><td>Entradas</td><td>${F.brl(r.pf.income)}</td><td>${F.brl(r.pj.income)}</td><td>${F.brl(r.s.income)}</td></tr>
    <tr><td>Saídas</td><td>${F.brl(r.pf.expense)}</td><td>${F.brl(r.pj.expense)}</td><td>${F.brl(r.s.expense)}</td></tr>
    <tr><td>Fixos / variáveis</td><td>${F.brl(r.pf.fixed)} / ${F.brl(r.pf.variable)}</td><td>${F.brl(r.pj.fixed)} / ${F.brl(r.pj.variable)}</td><td>${F.brl(r.s.fixed)} / ${F.brl(r.s.variable)}</td></tr></tbody></table></div>
  <p class="muted small">Pró-labore (PJ→PF) aparece como entrada no pessoal e saída na empresa, mas não no consolidado.</p>
  <h3>Evolução</h3><div class="table-wrap"><table><thead><tr><th></th><th>Mês anterior</th><th>Este mês</th></tr></thead><tbody>
    <tr><td>Patrimônio</td><td>${F.brl(r.psnap?.netWorth)}</td><td>${F.brl(r.snap?.netWorth)}</td></tr>
    <tr><td>Reserva PF</td><td>${F.brl(r.psnap?.reserve)}</td><td>${F.brl(r.snap?.reserve)}</td></tr>
    <tr><td>Investimentos</td><td>${F.brl(r.psnap?.invested)}</td><td>${F.brl(r.snap?.invested)}</td></tr></tbody></table></div>
  <h3>Gastos por categoria</h3><div class="table-wrap"><table><thead><tr><th>Categoria</th><th>Este mês</th><th>Mês anterior</th></tr></thead><tbody>${Object.entries(r.s.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<tr><td>${esc(c)}</td><td>${F.brl(v)}</td><td>${F.brl(r.prev.byCat[c] || 0)}</td></tr>`).join('') || '<tr><td colspan="3">Sem gastos</td></tr>'}</tbody></table></div>
  <h3>Maiores despesas</h3><ol>${r.biggest.map((e) => `<li>${esc(e.tx.description)} — ${F.brl(e.amount)} <span class="muted">(${esc(e.category)}${e.n > 1 ? `, parcela ${e.no}/${e.n}` : ''})</span></li>`).join('') || '<li>—</li>'}</ol>
  <h3>Gastos que merecem atenção</h3><p>${r.small.length ? `${r.small.length} pequenos gastos (até R$ 40) somaram ${F.brl(F.sum(r.small))} — equivalente a ${F.brl(F.sum(r.small) * 12)} por ano se repetido todo mês.` : 'Nenhum padrão de pequenos gastos identificado.'}</p>
  <h3>Clientes do mês</h3><ul>${Object.entries(r.s.byClient).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<li>${esc(c)}: ${F.brl(v)}</li>`).join('') || '<li>—</li>'}</ul>
  <h3>Recomendações para o próximo mês</h3>${r.ins.length ? `<ul class="insights">${r.ins.slice(0, 6).map(insightItem).join('')}</ul>` : `<ul>${recsFromReport(r).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}
  </section>
  <div class="row gap wrap"><button class="btn primary" data-act="print">Exportar PDF / imprimir</button><button class="btn" data-act="export-report-html">Baixar relatório (HTML)</button><button class="btn" data-act="export-month-csv">Lançamentos do mês (CSV)</button></div>`;
}
function recsFromReport(r) {
  const out = [];
  const top = Object.entries(r.s.byCat).sort((a, b) => b[1] - a[1])[0];
  if (top) out.push(`Maior categoria de gasto: ${top[0]} (${F.brl(top[1])}). Defina um limite para ela em Ajustes › Orçamentos.`);
  if (r.s.balance < 0) out.push(`O mês fechou negativo em ${F.brl(-r.s.balance)}. Revise gastos variáveis antes de assumir novos compromissos.`);
  else if (r.s.balance > 0) out.push(`Sobrou ${F.brl(r.s.balance)}. Use "Dividir meu dinheiro" para direcionar a sobra.`);
  if (r.s.expense > r.prev.expense && r.prev.expense) out.push(`Os gastos subiram ${F.pct(r.s.expense / r.prev.expense - 1, 0)} em relação ao mês anterior.`);
  return out.length ? out : ['Registre mais lançamentos para recomendações detalhadas.'];
}

// =====================================================================
export function bancos() {
  const imp = ui.importPreview;
  const status = (s) => ({ nao_conectado: '<span class="pill">Não conectado</span>', aguardando: '<span class="pill warn">Aguardando você</span>', conectado: '<span class="pill ok">Conectado</span>', erro: '<span class="pill bad">Erro</span>' }[s] || s);
  return `<h2 class="page-title">Conectar meus bancos</h2>
  ${sec('Situação das conexões', `<ul class="list conn">
    <li><div><b>Banco Inter — Pessoa Física</b><small>Via Open Finance (precisa de um provedor autorizado + servidor)</small></div>${status(state.connections.interPF.status)}<button class="btn sm" data-act="conn-info" data-v="pf">Como funciona</button></li>
    <li><div><b>Banco Inter Empresas — PJ</b><small>Via API oficial do Inter (precisa de servidor com certificado)</small></div>${status(state.connections.interPJ.status)}<button class="btn sm" data-act="conn-info" data-v="pj">Como funciona</button></li>
    <li><div><b>Importação de extratos (OFX/CSV)</b><small>Funciona hoje, sem custo, sem senha, nada sai do seu aparelho</small></div><span class="pill ok">Disponível</span></li>
  </ul>
  <p class="small">Por que a conexão automática ainda não está ligada: este sistema guarda tudo <b>criptografado no seu iPhone</b>, sem servidor. A API do Inter e o Open Finance exigem credenciais secretas (certificado digital, client secret) que <b>não podem ficar no navegador</b> — precisam de um pequeno servidor seguro. Detalhes, custos e o passo a passo estão em "Como funciona". Nada será contratado sem a sua aprovação.</p>`)}
  ${sec('Importar extrato', `<form data-form="import" class="grid2">
    <label>Arquivo (.ofx ou .csv)<input type="file" name="file" accept=".ofx,.csv,.txt,text/csv,application/x-ofx" required></label>
    <label>Lançar em<select name="target">${state.accounts.filter((a) => !a.archived).map((a) => opt(`account:${a.id}`, `Conta: ${a.name} (${a.scope})`)).join('')}${state.cards.filter((c) => !c.archived).map((c) => opt(`card:${c.id}`, `Fatura do cartão: ${c.name}`)).join('')}</select></label>
    <button class="btn primary">Ler arquivo</button></form>
    <details><summary>Como exportar o extrato no Inter</summary><ol class="small"><li>No app Inter (PF ou Empresas), abra <b>Extrato</b>.</li><li>Toque em exportar/compartilhar e escolha o período.</li><li>Escolha o formato <b>OFX</b> (preferível) ou CSV/Excel e salve em Arquivos.</li><li>Aqui, toque em "Arquivo" e selecione o extrato salvo.</li><li>Para cartão, exporte a <b>fatura</b> em CSV e escolha "Fatura do cartão".</li></ol><p class="muted small">Os nomes dos menus podem variar entre versões do app.</p></details>`)}
  ${imp ? importPreview(imp) : ''}
  ${state.imports.length ? sec('Histórico de importações', `<ul class="list">${state.imports.slice(0, 12).map((i) => `<li><span>${F.fmtDate(i.at.slice(0, 10))} · ${esc(i.file)}</span><b>${i.count} lançamentos</b></li>`).join('')}</ul>`) : ''}`;
}
function importPreview(imp) {
  const n = imp.rows.filter((r) => r.include).length;
  const cats = (type, sel) => (type === 'in' ? ['Trabalhos de videomaker', 'Clientes recorrentes', 'Trabalhos extras', 'Pró-labore', 'Ajuda de custo', 'Rendimentos', 'Outras receitas'] : CATEGORIES_OUT).map((c) => opt(c, c, sel)).join('');
  return `<section class="card"><header class="card-h"><h3>Prévia: ${esc(imp.fileName)}</h3></header>
  <p class="small">${imp.rows.length} movimentações lidas · ${imp.rows.filter((r) => r.dup).length} duplicadas (desmarcadas) · ${n} serão importadas.${imp.balance != null ? ` Saldo informado no arquivo: <b>${F.brl(imp.balance)}</b>.` : ''}</p>
  <div class="table-wrap"><table class="imp"><thead><tr><th>✓</th><th>Data</th><th>Descrição</th><th>Valor</th><th>Tipo</th><th>Categoria</th></tr></thead><tbody>
  ${imp.rows.map((r, i) => `<tr class="${r.dup ? 'dup' : ''}"><td><input type="checkbox" data-imp="include" data-i="${i}" ${r.include ? 'checked' : ''}></td><td>${F.fmtDate(r.date)}</td><td>${esc(r.description)}${r.note ? `<br><small class="muted">${esc(r.note)}</small>` : ''}</td><td class="${r.sign < 0 || imp.target.kind === 'card' ? 'neg' : 'pos'}">${F.brl(r.total)}</td>
  <td>${imp.target.kind === 'card' ? 'Compra' : `<select data-imp="type" data-i="${i}">${opt('in', 'Entrada', r.type)}${opt('out', 'Saída', r.type)}${opt('transfer', 'Transferência', r.type)}${opt('invest', 'Aplicação', r.type)}${opt('redeem', 'Resgate', r.type)}${opt('card_payment', 'Pag. fatura', r.type)}</select>`}${r.type === 'transfer' ? `<select data-imp="transferTo" data-i="${i}">${state.accounts.filter((a) => a.id !== imp.target.id).map((a) => opt(a.id, (r.sign < 0 ? 'para ' : 'de ') + a.name, r.transferTo)).join('')}</select>` : ''}</td>
  <td>${['in', 'out'].includes(r.type) || imp.target.kind === 'card' ? `<select data-imp="category" data-i="${i}">${cats(r.type, r.category)}</select>` : '—'}</td></tr>`).join('')}
  </tbody></table></div>
  <div class="row gap end"><button class="btn ghost" data-act="import-cancel">Cancelar</button><button class="btn primary" data-act="import-commit">Importar ${n} lançamentos</button></div></section>`;
}

// =====================================================================
export function ajustes() {
  const p = state.profile;
  return `<h2 class="page-title">Ajustes</h2>
  ${isDemo() ? '<p class="warn-text">Você está no modo demonstração. Nada aqui afeta seus dados reais.</p>' : ''}
  <section class="card"><header class="card-h"><h3>Perfil e parâmetros</h3></header><form data-form="profile">
    <div class="grid2"><label>Seu nome<input name="name" value="${esc(p.name)}"></label>
    <label>Renda mensal estimada (média)<input name="monthlyIncomeEstimate" inputmode="decimal" value="${p.monthlyIncomeEstimate ?? ''}"></label>
    <label>Pró-labore / retirada mensal planejada (PJ→PF)<input name="proLabore" inputmode="decimal" value="${p.proLabore ?? ''}"></label>
    <label>Valor do DAS-MEI<input name="dasValue" inputmode="decimal" value="${p.dasValue ?? ''}"></label>
    <label>Dia de vencimento do DAS<input type="number" name="dasDueDay" value="${p.dasDueDay}"></label>
    <label>Limite anual do MEI<input name="meiAnnualLimit" inputmode="decimal" value="${p.meiAnnualLimit}"></label>
    <label>Reserva PF (meses de despesas)<input type="number" name="reserveMonthsPF" min="1" max="24" value="${p.reserveMonthsPF}"></label>
    <label>Reserva PJ (meses de despesas fixas)<input type="number" name="reserveMonthsPJ" min="0" max="24" value="${p.reserveMonthsPJ}"></label>
    <label>Colchão mínimo na conta PF<input name="safetyBuffer" inputmode="decimal" value="${p.safetyBuffer ?? ''}"></label>
    <label>Perfil de risco<select name="riskProfile">${opt('conservador', 'Conservador (só FGC/Tesouro)', p.riskProfile)}${opt('moderado', 'Moderado', p.riskProfile)}</select></label>
    <label>CDI anual (%)<input name="cdiAnnual" inputmode="decimal" value="${p.cdiAnnual ?? ''}" placeholder="${String(I.MARKET_REF.cdiApprox).replace('.', ',')}"></label>
    <label>IPCA anual esperado (%)<input name="ipcaAnnual" inputmode="decimal" value="${p.ipcaAnnual ?? ''}" placeholder="4,5"></label>
    <label>Cenário conservador (% do CDI)<input type="number" name="sc_conservador" value="${p.scenarios.conservador}"></label>
    <label>Cenário intermediário (% do CDI)<input type="number" name="sc_intermediario" value="${p.scenarios.intermediario}"></label>
    <label>Cenário otimista (% do CDI)<input type="number" name="sc_otimista" value="${p.scenarios.otimista}"></label>
    <label>Bloquear após (minutos sem uso)<input type="number" name="autoLockMin" min="1" max="60" value="${p.autoLockMin || 5}"></label></div>
    <p class="muted small">${esc(I.MARKET_REF.selicNote)} ${esc(I.MARKET_REF.cdiNote)} Valor de referência do DAS em 2026 para prestador de serviço: R$ 81,05 (INSS) + R$ 5,00 (ISS) = R$ 86,05 — confira no PGMEI.</p>
    <button class="btn primary">Salvar parâmetros</button></form></section>
  ${sec('Contas bancárias', `<ul class="list">${state.accounts.filter((a) => !a.archived).map((a) => `<li><div><b>${esc(a.name)}</b><small>${esc(a.bank)} · saldo inicial ${F.brl(a.initialBalance)} em ${F.fmtDate(a.initialDate)} <span class="badge ${a.scope}">${a.scope}</span></small></div><b>${F.brl(F.accountBalance(a))}</b><button class="btn sm ghost" data-act="adjust-balance" data-id="${a.id}">Conferir saldo</button><button class="icon-btn" data-act="edit-account" data-id="${a.id}">✎</button></li>`).join('')}</ul><button class="btn sm" data-act="new-account">+ Conta</button>`)}
  ${sec('Orçamentos mensais por categoria', `<form data-form="budgets" class="grid3">${CATEGORIES_OUT.map((c) => `<label>${esc(c)}<input name="${esc(c)}" inputmode="decimal" value="${state.budgets[c] ?? ''}" placeholder="sem limite"></label>`).join('')}<button class="btn">Salvar orçamentos</button></form>`)}
  ${sec('Segurança', `<ul class="small"><li>Seus dados ficam <b>somente neste aparelho</b>, criptografados (AES-256-GCM) com uma chave derivada da sua senha.</li><li>Nenhuma senha bancária é pedida ou guardada.</li><li>Se esquecer a senha, os dados não podem ser recuperados — por isso faça backups.</li></ul>
    <div class="row gap wrap"><button class="btn" data-act="change-password">Alterar senha</button><button class="btn" data-act="lock">Bloquear agora</button></div>`)}
  ${sec('Backup e recuperação', `<p class="small">O backup é um arquivo criptografado com uma senha que você escolhe. Guarde no iCloud Drive / Arquivos. Recomendado: 1 vez por semana.</p>
    <p class="muted small">Último backup: ${p.lastBackup ? F.fmtDate(p.lastBackup.slice(0, 10)) : 'nunca'}</p>
    <div class="row gap wrap"><button class="btn primary" data-act="backup">Fazer backup</button><label class="btn file">Restaurar backup<input type="file" accept=".gfin,.json" data-act-change="restore" hidden></label><button class="btn ghost" data-act="export-all-csv">Exportar tudo (CSV)</button></div>`)}
  ${sec('Histórico de alterações', `<ul class="audit">${state.audit.slice(0, 60).map((a) => `<li><small>${new Date(a.ts).toLocaleString('pt-BR')}</small> ${esc(a.summary)}</li>`).join('') || '<li>Vazio</li>'}</ul>`)}
  ${sec('Outros', `<div class="row gap wrap"><a class="btn ghost" href="#/inicio">Refazer cadastro inicial</a>${isDemo() ? '<button class="btn" data-act="exit-demo">Sair da demonstração</button>' : ''}<button class="btn danger ghost" data-act="wipe">Apagar todos os dados deste aparelho</button></div>`)}`;
}

// =====================================================================
export function inicio(step = 0) {
  const p = state.profile;
  const steps = ['Boas-vindas', 'Contas', 'Renda e MEI', 'Gastos fixos', 'Cartões', 'Investimentos', 'Metas'];
  const nav = `<div class="wizard-nav">${steps.map((s, i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}">${i + 1}</span>`).join('')}</div>`;
  const btns = (next = 'Continuar', skip = true) => `<div class="row gap end">${step > 0 ? `<button type="button" class="btn ghost" data-act="wiz" data-v="${step - 1}">Voltar</button>` : ''}${skip && step > 0 ? `<button type="button" class="btn ghost" data-act="wiz" data-v="${step + 1}">Pular</button>` : ''}<button class="btn primary">${next}</button></div>`;
  const list = (items, render) => (items.length ? `<ul class="list">${items.map(render).join('')}</ul>` : '<p class="muted">Nada cadastrado ainda.</p>');
  let body = '';
  if (step === 0) body = `<form data-form="wiz0"><h2>Vamos organizar sua vida financeira</h2><p>Em poucos passos você informa sua situação atual. <b>Nenhum valor é inventado</b>: tudo que aparecer no sistema vem do que você cadastrar ou importar. Tudo pode ser alterado depois.</p>
    <label>Como quer ser chamado?<input name="name" value="${esc(p.name)}" required></label>${btns('Começar', false)}</form>
    <p class="small">Com pressa? <button type="button" class="btn sm" data-act="skip-to-checkup">Só quero informar saldo e investimentos agora</button></p>`;
  if (step === 1) body = `<form data-form="wizNext"><h2>Suas contas</h2><p>Cadastre suas contas do Inter com o saldo de hoje (veja no app). PF e PJ ficam separadas.</p>
    ${list(state.accounts.filter((a) => !a.archived), (a) => `<li><div><b>${esc(a.name)}</b><small>${esc(a.bank)} <span class="badge ${a.scope}">${a.scope}</span></small></div><b>${F.brl(a.initialBalance)}</b><button type="button" class="icon-btn" data-act="edit-account" data-id="${a.id}">✎</button></li>`)}
    <div class="row gap wrap">${state.accounts.some((a) => a.scope === 'PF') ? '' : '<button type="button" class="btn" data-act="quick-account" data-v="PF">+ Inter Pessoa Física</button>'}${state.accounts.some((a) => a.scope === 'PJ') ? '' : '<button type="button" class="btn" data-act="quick-account" data-v="PJ">+ Inter Empresas (PJ)</button>'}<button type="button" class="btn ghost" data-act="new-account">+ Outra conta</button></div>${btns()}</form>`;
  if (step === 2) body = `<form data-form="wiz2"><h2>Renda e MEI</h2>
    <div class="grid2"><label>Quanto você recebe em média por mês? (aproximado)<input name="monthlyIncomeEstimate" inputmode="decimal" value="${p.monthlyIncomeEstimate ?? ''}" placeholder="Ex.: 4.000"></label>
    <label>Quanto pretende retirar da PJ para a PF por mês (pró-labore)?<input name="proLabore" inputmode="decimal" value="${p.proLabore ?? ''}"></label>
    <label>Valor do seu DAS-MEI<input name="dasValue" inputmode="decimal" value="${p.dasValue ?? ''}" placeholder="Ex.: 86,05"></label>
    <label>Dia de vencimento do DAS<input type="number" name="dasDueDay" value="${p.dasDueDay}"></label></div>
    <p class="muted small">Referência 2026 para prestador de serviço: R$ 86,05 (R$ 81,05 de INSS + R$ 5,00 de ISS). Confirme o seu no PGMEI.</p>
    <label class="switch"><input type="checkbox" name="titheEnabled" ${p.titheEnabled ? 'checked' : ''}> Separo dízimo das minhas entradas</label>
    <label>% do dízimo<input type="number" step="0.5" name="tithePct" value="${p.tithePct}"></label>
    <label class="switch"><input type="checkbox" name="createDas" checked> Criar o DAS como conta fixa da empresa</label>${btns()}</form>`;
  if (step === 3) body = `<form data-form="wizNext"><h2>Gastos fixos</h2><p>Aluguel, internet, celular, assinaturas, softwares (Adobe etc.), plano de saúde, dízimo fixo…</p>
    ${list(state.bills, (b) => `<li><div><b>${esc(b.name)}</b><small>dia ${b.dueDay} · ${b.frequency} <span class="badge ${b.scope}">${b.scope}</span></small></div><b>${F.brl(b.amount)}</b><button type="button" class="icon-btn" data-act="edit-bill" data-id="${b.id}">✎</button></li>`)}
    <button type="button" class="btn" data-act="new-bill">+ Adicionar gasto fixo</button>${btns()}</form>`;
  if (step === 4) body = `<form data-form="wizNext"><h2>Cartões de crédito</h2>${list(state.cards, (c) => `<li><div><b>${esc(c.name)}</b><small>fecha ${c.closingDay} · vence ${c.dueDay}</small></div><b>${F.brl(c.limit)}</b></li>`)}
    <button type="button" class="btn" data-act="new-card">+ Adicionar cartão</button><p class="muted small">Depois você pode importar a fatura em CSV para trazer as compras e parcelas.</p>${btns()}</form>`;
  if (step === 5) body = `<form data-form="wizNext"><h2>Investimentos que você já tem</h2>${list(state.investments, (i) => `<li><div><b>${esc(i.name)}</b><small>${esc(I.KINDS[i.kind]?.label)} · ${i.purpose}</small></div><b>${F.brl(i.balance)}</b></li>`)}
    <button type="button" class="btn" data-act="new-investment">+ Adicionar investimento</button><p class="muted small">Inclui Porquinhos, CDBs, Tesouro etc. Marque como "Reserva de emergência" o que for reserva.</p>${btns()}</form>`;
  if (step === 6) body = `<form data-form="wizDone"><h2>Metas até dezembro de 2027</h2>${list(state.goals, (g) => `<li><div><b>${esc(g.name)}</b><small>prazo ${F.fmtDate(g.deadline)}</small></div><b>${g.target ? F.brl(g.target) : ''}</b></li>`)}
    <div class="row gap wrap">${state.goals.some((g) => g.kind === 'reserva') ? '' : '<button type="button" class="btn" data-act="quick-goal-reserve">+ Completar minha reserva</button>'}<button type="button" class="btn" data-act="new-goal">+ Outra meta</button></div>${btns('Concluir', false)}</form>`;
  return `<section class="card wizard">${nav}${body}</section>`;
}

// =====================================================================
export function checkup() {
  const p = state.profile;
  const accs = state.accounts.filter((a) => !a.archived);
  const c = I.checkup();
  const lvl = { alerta: '🔴', atencao: '🟠', info: 'ℹ️', ok: '🟢' };
  const kindLabel = (i) => I.KINDS[i.kind]?.label || i.kind;
  const rateLabel = (i) => i.kind === 'poupanca' ? 'regra da poupança' : i.rate ? (i.rateType === 'cdi' ? `${String(i.rate).replace('.', ',')}% do CDI` : i.rateType === 'pre' ? `${String(i.rate).replace('.', ',')}% a.a.` : `IPCA + ${String(i.rate).replace('.', ',')}%`) : '<span class="neg">taxa não informada</span>';
  const liq = (i) => ({ diaria: 'resgate imediato', carencia: 'após carência', vencimento: i.maturity ? `vence ${F.fmtDate(i.maturity)}` : 'no vencimento' }[i.liquidity] || '');
  const totalInv = F.investedTotal('ALL'), totalCash = F.cashOf('ALL');
  const hasData = accs.length || state.investments.length;
  return `<h2 class="page-title">Meu dinheiro hoje</h2>
  <p class="muted small">Copie os valores do app do Inter. Em 2 minutos eu digo se seu dinheiro está bem aplicado e onde realocar. Nada é movimentado automaticamente.</p>

  <section class="card"><header class="card-h"><h3>1. Saldo nas contas</h3></header>
  ${accs.length ? `<form data-form="balances">
    ${accs.map((a) => `<label>${esc(a.name)} <span class="badge ${a.scope}">${a.scope}</span><input name="bal_${a.id}" inputmode="decimal" placeholder="${F.brl(F.accountBalance(a))}"></label>`).join('')}
    <label>Quanto você gasta por mês com o essencial? (aluguel, contas, comida, transporte)<input name="essentialMonthlyManual" inputmode="decimal" value="${p.essentialMonthlyManual ?? ''}" placeholder="${state.transactions.length ? 'vazio = calculo pelos seus lançamentos' : 'Ex.: 2.500'}"></label>
    ${accs.some((a) => a.scope === 'PJ') ? `<label>Quanto a empresa gasta por mês? (DAS, softwares, etc.)<input name="essentialMonthlyPJ" inputmode="decimal" value="${p.essentialMonthlyPJ ?? ''}" placeholder="vazio = usa as contas fixas PJ"></label>` : ''}
    <p class="muted small">Deixe em branco o saldo que não mudou. O valor cinza é o que o sistema calcula hoje.</p>
    <button class="btn primary">Salvar saldos</button></form>` : ''}
  <div class="row gap wrap">${accs.some((a) => a.scope === 'PF') ? '' : '<button class="btn" data-act="quick-account" data-v="PF">+ Conta Inter PF</button>'}${accs.some((a) => a.scope === 'PJ') ? '' : '<button class="btn" data-act="quick-account" data-v="PJ">+ Conta Inter Empresas</button>'}</div></section>

  <section class="card"><header class="card-h"><h3>2. O que você tem investido</h3><button class="btn primary sm" data-act="new-investment">+ Adicionar</button></header>
  ${state.investments.filter((i) => !i.archived).length ? `<ul class="list">${state.investments.filter((i) => !i.archived).map((i) => `<li data-act="edit-investment" data-id="${i.id}"><div><b>${esc(i.name)}</b><small>${esc(kindLabel(i))} · ${rateLabel(i)} · ${liq(i)} <span class="badge ${i.scope}">${i.scope}</span></small></div><b>${F.brl(i.balance)}</b></li>`).join('')}</ul>` : '<p class="muted">Nenhum investimento cadastrado. No app do Inter, abra <b>Investir</b> e cadastre aqui cada aplicação: CDB, Porquinho, LCI, Tesouro, poupança…</p>'}
  </section>

  ${hasData ? `<div class="kpis three">${kpi('Nas contas', F.brl(totalCash))}${kpi('Investido', F.brl(totalInv))}${kpi('Total', F.brl(totalCash + totalInv))}</div>` : ''}

  ${hasData ? `<section class="card"><header class="card-h"><h3>3. Diagnóstico</h3></header>
    ${c.items.length ? `<ul class="list">${c.items.map((it) => `<li><div><b>${esc(it.inv.name)}</b> <small>${F.brl(it.inv.balance)} · ${it.annualNet != null ? `${F.pct(it.annualNet, 2)} a.a. líquido` : ''}</small>${it.issues.map((x) => `<small>${lvl[x.level]} ${esc(x.text)}</small>`).join('')}</div></li>`).join('')}</ul>` : ''}
    ${['PF', 'PJ'].filter((s) => accs.some((a) => a.scope === s)).map((s) => { const sc = c.scopes[s]; return `<p class="small">${sc.idle >= 50 ? '🔴' : '🟢'} <b>Conta ${s}:</b> ${F.brl(sc.cash)} na conta. Precisa ficar disponível ~${F.brl(sc.needCash)} (${sc.needBasis}${s === 'PJ' ? ', incluindo pró-labore' : ''}). ${sc.idle >= 50 ? `<b>${F.brl(sc.idle)} estão parados sem render.</b>` : 'Sem dinheiro parado relevante.'}</p>`; }).join('')}
    ${['PF', 'PJ'].map((s) => { const r = c.scopes[s].rs; return r.ideal > 0 ? `<p class="small">🛟 <b>Reserva ${s}:</b> ${F.brl(r.current)} de ${F.brl(r.ideal)} ideais (${r.months} meses × ${F.brl(r.base.total)}).</p>` : ''; }).join('')}
  </section>

  <section class="card plan"><header class="card-h"><h3>4. Onde realocar</h3></header>
    ${c.moves.length ? `<p>Fazendo as mudanças abaixo, você ganha cerca de <b class="pos">${F.brl(c.gainYear)} a mais por ano</b> (estimativa, CDI atual constante).</p>
    <ol class="steps">${c.moves.map((m) => `<li><div class="step-h"><span>${esc(m.from)} → ${esc(m.to)}</span><b>${F.brl(m.amount)}</b></div><p class="small">${esc(m.why)} Ganho estimado: <b class="pos">+${F.brl(m.gainYear)}/ano</b> (${F.brl(m.gainYear / 12)}/mês).</p>${m.caution ? `<p class="small muted">⚠️ ${esc(m.caution)}</p>` : ''}</li>`).join('')}</ol>` : `<p>🟢 Pelo que você informou, não encontrei nada mal aplicado.${state.investments.some((i) => i.rate == null && i.kind !== 'poupanca') ? ' Mas há investimentos sem taxa informada: complete para eu avaliar.' : ''}</p>`}
    ${c.notes.map((n) => `<p class="small muted">• ${esc(n)}</p>`).join('')}
    ${!state.offers.length ? `<p class="small">💡 A referência usada é ${esc(c.scopes.PF.bench.name)}. Para eu indicar o <b>produto exato do Inter</b>, cadastre as taxas que aparecem no app em <a href="#/investir" data-act="goto-offers">Investir › Ofertas do Inter</a>.</p>` : ''}
    <p class="muted small">Depois de mover no app do Inter, atualize aqui (toque no investimento para editar o valor). Nenhuma operação é feita por este sistema.</p>
  </section>` : ''}
  <p class="disclaimer">Cálculos educativos com IR, IOF e regras vigentes; CDI usado: ${String(p.cdiAnnual ?? I.MARKET_REF.cdiApprox).replace('.', ',')}% a.a. (ajuste em Ajustes). Não é recomendação de instituição autorizada.</p>`;
}
