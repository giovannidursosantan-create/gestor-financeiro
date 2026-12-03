// Telas principais (versão simples): Início, Gastos, Cartão e Investimentos.
// Pouca informação por tela, números grandes, ações óbvias.
import { state, CAT_ICON, CAT_SHORT } from './core.js';
import * as F from './finance.js';
import * as I from './invest.js';
import * as H from './hud.js';
import { esc } from './ui.js';
import { ui } from './views.js';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const card = (title, body, extra = '', cls = '') => `<section class="card ${cls}">${title ? `<header class="card-h"><h3>${title}</h3>${extra}</header>` : ''}${body}</section>`;
const isCredit = (t) => !!t.cardId;
const cardName = (id) => state.cards.find((c) => c.id === id)?.name || 'Cartão';
const icon = (c) => CAT_ICON[c] || '📦';
const short = (c) => CAT_SHORT[c] || c;

function txRow(t) {
  const n = parseInt(t.installments) || 1;
  return `<li class="tx" data-act="edit-tx" data-id="${t.id}"><span class="tx-ic">${icon(t.category)}</span>
    <div><b>${esc(t.description)}</b><small>${esc(short(t.category))} · ${isCredit(t) ? `<span class="tag-cr">Crédito</span> ${esc(cardName(t.cardId))}${n > 1 ? ` · ${n}x` : ''}` : '<span class="tag-db">Débito/Pix</span>'}</small></div>
    <b class="amt">${F.brl(t.amount)}</b></li>`;
}
const spentIn = (from, to) => state.transactions.filter((t) => t.type === 'out' && t.date >= from && t.date <= to);
const total = (list) => F.round2(list.reduce((s, t) => s + Number(t.amount), 0));
function currentInvoice(c) {
  const key = F.invoiceKey(c, F.today());
  const invs = F.cardInvoices(c);
  return invs.find((i) => i.key === key) || { key, total: 0, computed: 0, informed: null, paid: false, due: F.dateInMonth(key, c.dueDay) };
}

// =====================================================================
function movRow(t) {
  if (t.type === 'out') return txRow(t);
  const acc = state.accounts.find((a) => a.id === t.accountId);
  return `<li class="tx mov-in" data-act="edit-tx" data-id="${t.id}"><span class="tx-ic">💰</span><div><b>${esc(t.description)}</b><small>Entrada · conta ${acc?.scope || ''}</small></div><b class="amt">+${F.brl(t.amount)}</b></li>`;
}
export function home() {
  if (!state.accounts.length) {
    return `<section class="hud-hero">${H.core({ size: 190, mood: 'idle' })}<h2 style="margin-top:18px">Vamos começar</h2><p class="muted">Diga quanto tem na sua conta. Depois é só lançar o que gastar e o que receber.</p></section>
    <button class="btn primary big" data-act="quick-account" data-v="PF">Informar meu saldo</button>`;
  }
  const mk = F.monthKey(), today = F.today();
  const month = spentIn(`${mk}-01`, `${mk}-31`), day = spentIn(today, today);
  const monthTotal = total(month), dayTotal = total(day);
  const inMonth = total(state.transactions.filter((t) => t.type === 'in' && F.monthKey(t.date) === mk));
  const accs = F.accountsOf('ALL');
  const cash = F.cashOf('ALL'), inv = F.investedTotal('ALL');
  const cards = F.cardsOf('ALL');
  const fatura = F.round2(cards.reduce((s, c) => s + currentInvoice(c).total, 0));
  const h = H.health();
  const accTxt = accs.length > 1 ? accs.map((a) => `${a.scope} ${F.brl(F.accountBalance(a))}`).join(' · ') : `Conta ${accs[0].scope}`;
  ui.coreMetrics = [
    { k: 'Saldo na conta', v: F.brl(cash), s: accTxt },
    { k: 'Gastei este mês', v: F.brl(monthTotal), s: `Hoje: ${F.brl(dayTotal)}` },
    { k: 'Fatura do cartão', v: F.brl(fatura), s: cards.length ? 'Fatura aberta agora' : 'Nenhum cartão cadastrado' },
    { k: 'Investido', v: F.brl(inv), s: 'Total aplicado' },
  ];
  const idx = (ui.coreIdx || 0) % ui.coreMetrics.length;
  const cm = ui.coreMetrics[idx];
  const recent = state.transactions.filter((t) => t.type === 'out' || t.type === 'in').sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))).slice(0, 6);
  const sp = Array.isArray(state.profile.splitRules) && state.profile.splitRules.length ? F.splitProgress() : null;
  return `
  <section class="hud-hero">
    ${H.core({ size: 160, mood: h ? h.mood : 'idle', progress: h ? h.score / 100 : null, act: 'core-tap' })}
    <div class="hud-k" id="core-k">${esc(cm.k)}</div>
    <h1 class="hud-value" id="core-v">${cm.v}</h1>
    <div class="hud-sub" id="core-s">${cm.s}</div>
    <div class="hud-dots">${ui.coreMetrics.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div>
  </section>

  <div class="hero-actions">
    <button class="btn out big" data-act="new-out">${H.icon('minus')} Gastei</button>
    <button class="btn in big" data-act="new-in">${H.icon('plus')} Recebi</button>
  </div>

  <div class="inout">
    <div><span>Entrou este mês</span><b class="pos">+${F.brl(inMonth)}</b></div>
    <div><span>Saiu este mês</span><b class="neg">−${F.brl(monthTotal)}</b></div>
  </div>

  ${card('Últimas movimentações', recent.length ? `<ul class="txs">${recent.map(movRow).join('')}</ul><a class="link" href="#/gastos">Ver todos os gastos →</a>` : '<p class="muted">Nada lançado ainda. Use <b>Gastei</b> e <b>Recebi</b> aqui em cima.</p>')}

  ${sp ? card('Minhas porcentagens', `<div class="mini-split">${sp.rows.map((r) => `<div><span>${esc(r.rule.name)} ${String(r.rule.pct).replace('.', ',')}%</span><b>${F.brl(r.target)}</b><small class="${r.missing > 0 ? 'neg' : 'pos'}">${!r.target ? 'sem entradas' : r.done == null ? '' : r.missing > 0 ? `falta ${F.brl(r.missing)}` : 'separado ✔'}</small></div>`).join('')}</div>`, '<a class="small" href="#/dividir">Editar</a>') : ''}

  ${accs.length < 2 ? `<button class="btn ghost block" data-act="quick-account" data-v="${accs[0].scope === 'PF' ? 'PJ' : 'PF'}">+ Adicionar conta ${accs[0].scope === 'PF' ? 'da empresa (PJ)' : 'pessoal (PF)'}</button>` : ''}
  <a class="ghost-link" href="#/painel">Painel completo e gráficos →</a>`;
}

// =====================================================================
export function gastos() {
  const mk = ui.month, tab = ui.gastoTab || 'tudo';
  const all = spentIn(`${mk}-01`, `${mk}-31`);
  const list = all.filter((t) => tab === 'tudo' || (tab === 'credito') === isCredit(t)).sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  const tot = total(list), deb = total(all.filter((t) => !isCredit(t))), cre = total(all.filter(isCredit));
  const byCat = {};
  list.forEach((t) => (byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount)));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = cats[0]?.[1] || 1;
  const days = {};
  list.forEach((t) => (days[t.date] = days[t.date] || []).push(t));
  return `
  <div class="month-nav center"><button class="icon-btn" data-act="month" data-v="-1" aria-label="Mês anterior">‹</button><span>${F.monthLabel(mk, true)}</span><button class="icon-btn" data-act="month" data-v="1" aria-label="Próximo mês">›</button></div>
  <div class="seg wide">${[['tudo', 'Tudo'], ['debito', 'Débito / Pix'], ['credito', 'Crédito']].map(([v, l]) => `<button class="${tab === v ? 'on' : ''}" data-act="gasto-tab" data-v="${v}">${l}</button>`).join('')}</div>
  <section class="big-total"><span>${tab === 'credito' ? 'Gastei no crédito' : tab === 'debito' ? 'Gastei no débito / Pix' : 'Gastei no mês'}</span><b>${F.brl(tot)}</b>
    ${tab === 'tudo' ? `<div class="split-2"><div><i class="dot db"></i>Débito/Pix <b>${F.brl(deb)}</b></div><div><i class="dot cr"></i>Crédito <b>${F.brl(cre)}</b></div></div>` : `<small>${list.length} gasto(s)</small>`}</section>
  ${cats.length ? card('Onde mais gastei', `<ul class="hbars">${cats.map(([c, v]) => `<li><span>${icon(c)} ${esc(short(c))}</span><b>${F.brl(v)}</b><i style="width:${(v / max * 100).toFixed(1)}%"></i></li>`).join('')}</ul>`) : ''}
  ${list.length ? Object.keys(days).sort().reverse().map((d) => `<section class="card day-card"><header class="day-h"><span>${d === F.today() ? 'Hoje' : F.fmtDate(d)}</span><b>${F.brl(total(days[d]))}</b></header><ul class="txs">${days[d].map(txRow).join('')}</ul></section>`).join('')
    : card('', `<div class="empty"><p>Nenhum gasto ${tab === 'credito' ? 'no crédito ' : tab === 'debito' ? 'no débito ' : ''}neste mês.</p><button class="btn primary" data-act="new-out">Lançar um gasto</button></div>`)}`;
}

// =====================================================================
export function cartao() {
  const cards = F.cardsOf('ALL');
  if (!cards.length) return `<header class="page-head"><h2 class="page-title">Cartão de crédito</h2></header>
    ${card('', `<div class="empty"><p>Cadastre seu cartão para acompanhar a fatura. Só precisa do nome, limite e dias de fechamento e vencimento.</p><button class="btn primary big" data-act="new-card">Cadastrar meu cartão</button></div>`)}`;
  const c = cards.find((x) => x.id === ui.cardId) || cards[0];
  const cur = currentInvoice(c);
  const unpaidOld = F.cardInvoices(c).filter((i) => !i.paid && i.key < cur.key && i.total > 0);
  const future = F.cardInvoices(c).filter((i) => i.key > cur.key && i.total > 0).slice(0, 6);
  const items = F.cardItems(c).filter((i) => i.invoice === cur.key).sort((a, b) => b.tx.date.localeCompare(a.tx.date));
  const used = F.cardOutstanding(c), limit = Number(c.limit) || 0;
  const closed = F.today() >= F.dateInMonth(F.addMonths(cur.key, Number(c.dueDay) > Number(c.closingDay) ? 0 : -1), c.closingDay);
  return `
  ${cards.length > 1 ? `<div class="seg wide">${cards.map((x) => `<button class="${x.id === c.id ? 'on' : ''}" data-act="pick-card" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  ${unpaidOld.map((i) => `<section class="card alert"><div><b>Fatura de ${F.monthLabel(i.key, true)} não paga</b><p class="small">${F.brl(i.total)} · venceu/vence ${F.fmtDate(i.due)}</p></div><div class="row gap"><button class="btn sm ghost" data-act="invoice-amount" data-id="${c.id}" data-key="${i.key}">Valor</button><button class="btn sm" data-act="pay-invoice" data-id="${c.id}" data-key="${i.key}">Paguei</button></div></section>`).join('')}
  <section class="credit-card">
    <div class="cc-top"><span>${esc(c.name)}</span><span class="pill ${cur.paid ? 'ok' : closed ? 'warn' : ''}">${cur.paid ? 'Paga' : closed ? 'Fechada' : 'Aberta'}</span></div>
    <span class="cc-l">Fatura de ${F.monthLabel(cur.key, true)}</span>
    <b class="cc-v">${F.brl(cur.total)}</b>
    <span class="cc-s">${cur.informed != null ? 'Valor informado por você' : 'Calculado pelos seus lançamentos'} · vence ${F.fmtDate(cur.due)}</span>
    ${limit ? `<div class="cc-limit"><div class="bar ${used / limit > 0.7 ? 'warn' : ''}"><span style="width:${Math.min(100, used / limit * 100).toFixed(1)}%"></span></div><small>Limite usado ${F.brl(used)} de ${F.brl(limit)} · disponível <b>${F.brl(limit - used)}</b></small></div>` : ''}
  </section>
  <div class="hero-actions">
    <button class="btn big" data-act="invoice-amount" data-id="${c.id}" data-key="${cur.key}">Informar valor</button>
    <button class="btn primary big" data-act="pay-invoice" data-id="${c.id}" data-key="${cur.key}" ${cur.total > 0 || cur.paid ? '' : 'disabled'}>${cur.paid ? 'Desfazer pagamento' : 'Paguei a fatura'}</button>
  </div>
  <p class="muted small center">"Informar valor": copie o valor da fatura do app do Inter e ele passa a valer aqui.</p>
  ${card('Compras nesta fatura', items.length ? `<ul class="txs">${items.map((i) => `<li class="tx" data-act="edit-tx" data-id="${i.tx.id}"><span class="tx-ic">${icon(i.tx.category)}</span><div><b>${esc(i.tx.description)}</b><small>${F.fmtDate(i.tx.date)}${i.n > 1 ? ` · parcela ${i.no}/${i.n}` : ''}</small></div><b class="amt">${F.brl(i.amount)}</b></li>`).join('')}</ul>${cur.informed != null ? `<p class="muted small">Lançado aqui: ${F.brl(cur.computed)}. A diferença são compras que você não lançou.</p>` : ''}` : '<p class="muted">Nenhuma compra lançada nesta fatura. Ao lançar um gasto, escolha <b>Crédito</b>.</p>', `<button class="btn sm" data-act="new-out-card" data-id="${c.id}">+ Compra</button>`)}
  ${future.length ? card('Próximas faturas (parcelas)', `<ul class="list">${future.map((i) => `<li><div><b>${F.monthLabel(i.key, true)}</b><small>vence ${F.fmtDate(i.due)}</small></div><b>${F.brl(i.total)}</b></li>`).join('')}</ul>`) : ''}
  <div class="row gap center"><button class="btn ghost sm" data-act="edit-card" data-id="${c.id}">Editar cartão</button><button class="btn ghost sm" data-act="new-card">+ Outro cartão</button></div>`;
}

// =====================================================================
export function invest() {
  const invs = state.investments.filter((i) => !i.archived);
  const totalInv = F.investedTotal('ALL');
  const c = I.checkup();
  const byId = Object.fromEntries(c.items.map((it) => [it.inv.id, it]));
  const monthly = F.round2(c.items.reduce((s, it) => s + (it.annualNet != null ? Number(it.inv.balance) * it.annualNet / 12 : 0), 0));
  const rate = (i) => i.kind === 'poupanca' ? 'Poupança' : i.rate ? (i.rateType === 'cdi' ? `${String(i.rate).replace('.', ',')}% do CDI` : i.rateType === 'pre' ? `${String(i.rate).replace('.', ',')}% a.a.` : `IPCA + ${String(i.rate).replace('.', ',')}%`) : 'taxa não informada';
  const idle = ['PF', 'PJ'].map((s) => ({ s, ...c.scopes[s] })).filter((x) => x.idle >= 50);
  return `
  <section class="big-total"><span>Total investido</span><b>${F.brl(totalInv)}</b>${monthly > 0 ? `<small>Rende cerca de <b class="pos">${F.brl(monthly)}/mês</b> (líquido, estimativa)</small>` : ''}</section>

  ${card('Meus investimentos', invs.length ? `<ul class="txs">${invs.map((i) => { const it = byId[i.id]; const bad = it?.issues?.some((x) => x.level === 'alerta' || x.level === 'atencao'); return `<li class="tx" data-act="edit-investment" data-id="${i.id}"><span class="tx-ic">${bad ? '⚠️' : '✅'}</span><div><b>${esc(i.name)}</b><small>${esc(I.KINDS[i.kind]?.label || i.kind)} · ${rate(i)}${it?.annualNet != null ? ` · ${F.pct(it.annualNet, 1)} a.a. líquido` : ''}</small></div><b class="amt">${F.brl(i.balance)}</b></li>`; }).join('')}</ul><p class="muted small">Toque num investimento para atualizar o valor.</p>`
    : '<p class="muted">Cadastre o que você tem no Inter (CDB, Porquinho, LCI, Tesouro, poupança…) com o valor atual e a taxa. Os valores ficam salvos aqui.</p>', '<button class="btn primary sm" data-act="new-investment">+ Adicionar</button>')}

  ${idle.length ? card('Dinheiro parado na conta', idle.map((x) => `<p><b>${F.brl(x.idle)}</b> na conta ${x.s} sem render. Deixei ${F.brl(x.needCash)} para as despesas do mês.</p>`).join('') + '<a class="link" href="#/checkup">Atualizar saldos das contas →</a>') : ''}

  <section class="card feature"><header class="card-h"><h3>Minha estratégia no Inter</h3>${c.moves.length ? `<span class="pill ok">+${F.brl(c.gainYear)}/ano</span>` : ''}</header>
  ${!invs.length && !idle.length ? '<p class="muted">Cadastre seus investimentos e atualize o saldo das contas para eu montar a estratégia.</p>'
    : c.moves.length ? `<p>Com estas mudanças você ganha cerca de <b class="pos">${F.brl(c.gainYear)} a mais por ano</b> (${F.brl(c.gainYear / 12)}/mês).</p>
    <ol class="moves">${c.moves.map((m, k) => `<li><div class="mv-n">${k + 1}</div><div>
      <div class="mv-amt">${F.brl(m.amount)}</div>
      <div class="mv-path"><span>${esc(m.from)}</span><i>→</i><span class="to">${esc(m.to)}</span></div>
      <p class="small">${esc(m.why)} <b class="pos">+${F.brl(m.gainYear)}/ano</b></p>
      <p class="small muted">No app do Inter: ${/^Parado|Excesso/.test(m.from) ? `aplique ${F.brl(m.amount)}` : `resgate ${F.brl(m.amount)} de "${esc(m.from)}" e aplique`} em ${esc(m.to)}.${m.caution ? ` ${esc(m.caution)}` : ''}</p>
      </div></li>`).join('')}</ol>`
    : `<p>✅ Pelo que você informou, seu dinheiro está bem aplicado.${invs.some((i) => i.rate == null && i.kind !== 'poupanca') ? ' Há investimentos sem taxa: complete para eu avaliar.' : ''}</p>`}
  ${c.notes.map((n) => `<p class="small muted">• ${esc(n)}</p>`).join('')}
  <p class="disclaimer">Nada é movimentado por este app. Estimativas com CDI de ${String(state.profile.cdiAnnual ?? I.MARKET_REF.cdiApprox).replace('.', ',')}% a.a., já descontando IR. Taxas do Inter mudam: confira no app antes de aplicar.</p>
  </section>

  <div class="quick-links two"><a href="#/checkup">${H.icon('scan')}<span>Atualizar saldos</span></a><a href="#/investir">${H.icon('trend')}<span>Ofertas do Inter e comparador</span></a></div>`;
}
