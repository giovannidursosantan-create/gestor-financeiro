// Cálculos financeiros: saldos, faturas, parcelas, compromissos, patrimônio.
import { state, ESSENTIAL_CATS } from './core.js';

// ---------- Datas ----------
export const today = () => isoDate(new Date());
export function isoDate(d) { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
export const monthKey = (date) => (date || today()).slice(0, 7);
export function addMonths(mk, n) { let [y, m] = mk.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; }
export function monthsBetween(a, b) { const [y1, m1] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); }
export function daysInMonth(mk) { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); }
export function dateInMonth(mk, day) { return `${mk}-${String(Math.min(day, daysInMonth(mk))).padStart(2, '0')}`; }
export function daysUntil(date) { const a = new Date(today() + 'T00:00:00'); const b = new Date(date + 'T00:00:00'); return Math.round((b - a) / 86400000); }
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const monthLabel = (mk, long) => { const [y, m] = mk.split('-').map(Number); return long ? `${MESES_L[m - 1]} de ${y}` : `${MESES[m - 1]}/${String(y).slice(2)}`; };
export const fmtDate = (d) => d ? d.split('-').reverse().join('/') : '';

// ---------- Moeda ----------
export const brl = (v) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const pct = (v, d = 1) => (v == null || !isFinite(v) ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 })}%`);
export const round2 = (v) => Math.round(v * 100) / 100;
export function parseMoney(s) {
  if (typeof s === 'number') return s;
  if (!s) return NaN;
  s = String(s).replace(/[R$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "3.000" = três mil
  return parseFloat(s);
}

// ---------- Contas ----------
export const accountsOf = (scope) => state.accounts.filter((a) => !a.archived && (scope === 'ALL' || a.scope === scope));
export const scopeOfAccount = (id) => state.accounts.find((a) => a.id === id)?.scope;

export function txScope(t) {
  if (t.cardId) return state.cards.find((c) => c.id === t.cardId)?.scope || t.scope;
  return scopeOfAccount(t.accountId) || t.scope;
}

export function accountBalance(acc, upTo) {
  let bal = Number(acc.initialBalance) || 0;
  const from = acc.initialDate || '0000-00-00';
  for (const t of state.transactions) {
    if (t.date < from) continue;
    if (upTo && t.date > upTo) continue;
    const a = Number(t.amount) || 0;
    switch (t.type) {
      case 'in': if (t.accountId === acc.id) bal += a; break;
      case 'out': if (t.accountId === acc.id && !t.cardId) bal -= a; break;
      case 'transfer': if (t.accountId === acc.id) bal -= a; if (t.toAccountId === acc.id) bal += a; break;
      case 'invest': case 'card_payment': if (t.accountId === acc.id) bal -= a; break;
      case 'redeem': if (t.accountId === acc.id) bal += a; break;
      case 'adjust': if (t.accountId === acc.id) bal += a; break; // ajuste de saldo (valor com sinal), não é receita nem despesa
    }
  }
  return round2(bal);
}
export const cashOf = (scope, upTo) => round2(accountsOf(scope).reduce((s, a) => s + accountBalance(a, upTo), 0));

// ---------- Cartões e parcelas ----------
export function invoiceKey(card, date) {
  const [y, m, d] = date.split('-').map(Number);
  let closing = `${y}-${String(m).padStart(2, '0')}`;
  if (d >= card.closingDay) closing = addMonths(closing, 1);
  return Number(card.dueDay) > Number(card.closingDay) ? closing : addMonths(closing, 1);
}
export function installmentsOf(t) {
  const n = Math.max(1, parseInt(t.installments) || 1);
  const total = Number(t.amount);
  const per = Math.floor((total / n) * 100) / 100;
  const out = [];
  for (let i = 0; i < n; i++) out.push(i === n - 1 ? round2(total - per * (n - 1)) : per);
  return out;
}
export function cardItems(card) {
  const items = [];
  for (const t of state.transactions) {
    if (t.type !== 'out' || t.cardId !== card.id) continue;
    const first = invoiceKey(card, t.date);
    installmentsOf(t).forEach((amt, i) => items.push({ tx: t, invoice: addMonths(first, i), amount: amt, no: i + 1, n: installmentsOf(t).length }));
  }
  return items;
}
export function cardInvoices(card) {
  const map = {};
  for (const it of cardItems(card)) map[it.invoice] = round2((map[it.invoice] || 0) + it.amount);
  // Valor informado por você (copiado do app do banco) prevalece sobre o calculado.
  const inf = card.invoiceAmounts || {};
  Object.keys(inf).forEach((k) => { if (!(k in map)) map[k] = 0; });
  return Object.keys(map).sort().map((k) => ({ key: k, total: inf[k] != null ? Number(inf[k]) : map[k], computed: map[k], informed: inf[k] != null ? Number(inf[k]) : null, paid: !!card.paidInvoices?.[k], due: dateInMonth(k, card.dueDay) }));
}
export function cardOutstanding(card) { return round2(cardInvoices(card).filter((i) => !i.paid).reduce((s, i) => s + i.total, 0)); }
export function cardNextInvoice(card) {
  const inv = cardInvoices(card).filter((i) => !i.paid);
  return inv[0] || { key: invoiceKey(card, today()), total: 0, paid: false, due: dateInMonth(invoiceKey(card, today()), card.dueDay) };
}
export const cardsOf = (scope) => state.cards.filter((c) => !c.archived && (scope === 'ALL' || c.scope === scope));
export const cardDebt = (scope) => round2(cardsOf(scope).reduce((s, c) => s + cardOutstanding(c), 0));

// ---------- Contas fixas ----------
export function billDueIn(b, mk) {
  if (!b.active) return false;
  if (b.startMonth && mk < b.startMonth) return false;
  if (b.endMonth && mk > b.endMonth) return false;
  const start = b.startMonth || mk;
  const diff = monthsBetween(start, mk);
  const step = { mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 }[b.frequency || 'mensal'] || 1;
  return diff >= 0 && diff % step === 0;
}
export function billsOfMonth(mk, scope = 'ALL') {
  return state.bills.filter((b) => (scope === 'ALL' || b.scope === scope) && billDueIn(b, mk)).map((b) => ({
    bill: b, due: dateInMonth(mk, b.dueDay), paid: !!b.paid?.[mk], amount: Number(b.amount) || 0,
  })).sort((a, b) => a.due.localeCompare(b.due));
}
export function monthlyFixed(scope) {
  return round2(state.bills.filter((b) => b.active && (scope === 'ALL' || b.scope === scope)).reduce((s, b) => {
    const step = { mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 }[b.frequency || 'mensal'] || 1;
    return s + (Number(b.amount) || 0) / step;
  }, 0));
}

// ---------- Movimento mensal ----------
// Gasto "por competência": compra parcelada entra só com o valor da parcela em cada mês.
export function expenseItems(mk, scope = 'ALL') {
  const out = [];
  for (const t of state.transactions) {
    const sc = txScope(t);
    if (scope !== 'ALL' && sc !== scope) {
      // retirada PJ->PF aparece como saída na visão PJ
      if (!(t.type === 'transfer' && t.transferKind === 'retirada' && scope === 'PJ' && monthKey(t.date) === mk && scopeOfAccount(t.accountId) === 'PJ')) continue;
    }
    if (t.type === 'out') {
      const parts = installmentsOf(t);
      parts.forEach((amt, i) => { if (addMonths(monthKey(t.date), i) === mk) out.push({ tx: t, amount: amt, no: i + 1, n: parts.length, category: t.category || 'Outros', fixed: !!(t.billId || t.recurring), scope: sc }); });
    } else if (t.type === 'transfer' && t.transferKind === 'retirada' && scope === 'PJ' && monthKey(t.date) === mk) {
      out.push({ tx: t, amount: Number(t.amount), category: 'Pró-labore / retirada', fixed: true, scope: 'PJ' });
    }
  }
  return out;
}
export function incomeItems(mk, scope = 'ALL') {
  const out = [];
  for (const t of state.transactions) {
    if (monthKey(t.date) !== mk) continue;
    if (t.type === 'in') { const sc = txScope(t); if (scope === 'ALL' || sc === scope) out.push({ tx: t, amount: Number(t.amount), category: t.category || 'Outras receitas', client: t.client, scope: sc }); }
    else if (t.type === 'transfer' && t.transferKind === 'retirada' && scope === 'PF' && scopeOfAccount(t.toAccountId) === 'PF') out.push({ tx: t, amount: Number(t.amount), category: 'Pró-labore', client: 'Minha empresa (MEI)', scope: 'PF' });
  }
  return out;
}
export const sum = (arr, f = (x) => x.amount) => round2(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0));
export function monthSummary(mk, scope = 'ALL') {
  const ex = expenseItems(mk, scope), inc = incomeItems(mk, scope);
  const income = sum(inc), expense = sum(ex);
  const fixed = sum(ex.filter((e) => e.fixed)), variable = round2(expense - fixed);
  const investedMonth = round2(state.transactions.filter((t) => t.type === 'invest' && monthKey(t.date) === mk && (scope === 'ALL' || scopeOfAccount(t.accountId) === scope)).reduce((s, t) => s + Number(t.amount), 0));
  const redeemedMonth = round2(state.transactions.filter((t) => t.type === 'redeem' && monthKey(t.date) === mk && (scope === 'ALL' || scopeOfAccount(t.accountId) === scope)).reduce((s, t) => s + Number(t.amount), 0));
  const byCat = {};
  ex.forEach((e) => (byCat[e.category] = round2((byCat[e.category] || 0) + e.amount)));
  const byClient = {};
  inc.forEach((e) => { const k = e.client || 'Não informado'; byClient[k] = round2((byClient[k] || 0) + e.amount); });
  return { mk, income, expense, fixed, variable, balance: round2(income - expense), investedMonth, redeemedMonth, byCat, byClient, ex, inc, savingsRate: income > 0 ? (income - expense) / income : null };
}
export function firstDataMonth() {
  const ds = state.transactions.map((t) => t.date).concat(state.accounts.map((a) => a.initialDate)).filter(Boolean).sort();
  return ds.length ? monthKey(ds[0]) : monthKey();
}
export function avgMonthly(scope, months = 3, field = 'expense', upToMk = addMonths(monthKey(), -1)) {
  const start = firstDataMonth();
  const vals = [];
  for (let i = 0; i < months; i++) { const mk = addMonths(upToMk, -i); if (mk < start) break; vals.push(monthSummary(mk, scope)[field]); }
  return vals.length ? round2(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

// ---------- Investimentos / reserva ----------
export const investmentsOf = (scope) => state.investments.filter((i) => !i.archived && (scope === 'ALL' || i.scope === scope));
export const investedTotal = (scope) => round2(investmentsOf(scope).reduce((s, i) => s + (Number(i.balance) || 0), 0));
export const reserveTotal = (scope) => round2(investmentsOf(scope).filter((i) => i.purpose === 'reserva').reduce((s, i) => s + (Number(i.balance) || 0), 0));

export function essentialMonthly(scope = 'PF') {
  // Base da reserva: contas fixas + média (até 3 meses) dos gastos essenciais variáveis.
  const fixed = monthlyFixed(scope);
  const manual = scope === 'PF' ? Number(state.profile.essentialMonthlyManual) : Number(state.profile.essentialMonthlyPJ);
  if (manual > 0) return { fixed, variable: Math.max(0, round2(manual - fixed)), total: round2(manual), basis: 'valor informado por você' };
  const start = firstDataMonth();
  let tot = 0, n = 0;
  for (let i = 1; i <= 3; i++) {
    const mk = addMonths(monthKey(), -i); if (mk < start) break;
    tot += sum(expenseItems(mk, scope).filter((e) => !e.fixed && ESSENTIAL_CATS.includes(e.category))); n++;
  }
  if (n === 0) { // sem histórico: usa o mês atual projetado
    const mk = monthKey(); const d = new Date().getDate();
    const cur = sum(expenseItems(mk, scope).filter((e) => !e.fixed && ESSENTIAL_CATS.includes(e.category)));
    return { fixed, variable: d >= 7 ? round2(cur / d * daysInMonth(mk)) : cur, total: round2(fixed + (d >= 7 ? cur / d * daysInMonth(mk) : cur)), basis: 'mês atual (projetado)' };
  }
  const variable = round2(tot / n);
  return { fixed, variable, total: round2(fixed + variable), basis: `média de ${n} ${n > 1 ? 'meses' : 'mês'}` };
}
export function reserveStatus(scope = 'PF') {
  const months = scope === 'PF' ? state.profile.reserveMonthsPF : state.profile.reserveMonthsPJ;
  const base = scope === 'PF' || Number(state.profile.essentialMonthlyPJ) > 0 ? essentialMonthly(scope) : { total: monthlyFixed('PJ') + (state.profile.dasValue || 0) * (state.bills.some((b) => b.scope === 'PJ' && /das/i.test(b.name)) ? 0 : 1), basis: 'despesas fixas da empresa' };
  const current = reserveTotal(scope);
  const ideal = round2(base.total * months);
  const missing = Math.max(0, round2(ideal - current));
  return { months, base, current, ideal, missing, coveredMonths: base.total > 0 ? current / base.total : null, progress: ideal > 0 ? Math.min(1, current / ideal) : null };
}

// ---------- Compromissos e disponibilidade ----------
export function commitments(scope = 'PF', horizonDays = 30) {
  const limit = new Date(); limit.setDate(limit.getDate() + horizonDays); const lim = isoDate(limit);
  const mk = monthKey();
  const items = [];
  for (const m of [mk, addMonths(mk, 1)]) for (const b of billsOfMonth(m, scope)) if (!b.paid && b.due <= lim) {
    // conta fixa paga no cartão vira compra no cartão; aqui só as que saem da conta
    if (b.bill.cardId) continue;
    items.push({ kind: 'conta', label: b.bill.name, amount: b.amount, due: b.due });
  }
  for (const c of cardsOf(scope)) for (const inv of cardInvoices(c)) if (!inv.paid && inv.due <= lim) items.push({ kind: 'fatura', label: `Fatura ${c.name} (${monthLabel(inv.key)})`, amount: inv.total, due: inv.due });
  items.sort((a, b) => a.due.localeCompare(b.due));
  return { items, total: sum(items) };
}
export function availability() {
  const p = state.profile;
  const cashPF = cashOf('PF');
  const comm = commitments('PF', 30);
  const mk = monthKey();
  const d = new Date().getDate(), dim = daysInMonth(mk);
  const avgVar = avgMonthly('PF', 3, 'variable');
  const curVar = monthSummary(mk, 'PF').variable;
  // Gasto variável previsto até o fim do mês: média histórica (ou ritmo atual) menos o que já foi gasto
  const expectedVar = avgVar != null ? avgVar : (d >= 5 ? curVar / d * dim : 0);
  const remainingVar = Math.max(0, round2(expectedVar - curVar));
  const buffer = Number(p.safetyBuffer) || 0;
  const freeToSpend = round2(cashPF - comm.total - buffer);
  const freeToInvest = round2(cashPF - comm.total - buffer - remainingVar);
  return { cashPF, comm, buffer, remainingVar, expectedVar: round2(expectedVar), freeToSpend, freeToInvest: Math.max(0, freeToInvest), freeToInvestRaw: freeToInvest };
}

// ---------- Patrimônio ----------
export function netWorth(scope = 'ALL') {
  const cash = cashOf(scope), inv = investedTotal(scope), debt = cardDebt(scope);
  return { cash, invested: inv, debt, total: round2(cash + inv - debt) };
}
export function updateSnapshot() {
  if (!state) return;
  const mk = monthKey();
  const pf = netWorth('PF'), pj = netWorth('PJ'), all = netWorth('ALL');
  state.snapshots[mk] = { pf: pf.total, pj: pj.total, invested: all.invested, reserve: reserveTotal('PF'), reservePJ: reserveTotal('PJ'), cash: all.cash, debt: all.debt, netWorth: all.total, at: new Date().toISOString() };
}
// Série histórica de patrimônio: usa os registros mensais salvos; para meses sem registro,
// reconstrói o saldo de caixa a partir dos lançamentos (investimentos só existem a partir do registro).
export function netWorthSeries(months = 12) {
  const out = [];
  const end = monthKey(); const start = firstDataMonth();
  for (let i = months - 1; i >= 0; i--) {
    const mk = addMonths(end, -i); if (mk < start) continue;
    const snap = state.snapshots[mk];
    if (snap) out.push({ mk, value: snap.netWorth, invested: snap.invested, reserve: snap.reserve });
    else { const last = dateInMonth(mk, 31); out.push({ mk, value: cashOf('ALL', last), invested: null, reserve: null, rebuilt: true }); }
  }
  return out;
}

// ---------- Clientes ----------
export function clientsReport(monthsBack = 12) {
  const map = {};
  const since = addMonths(monthKey(), -(monthsBack - 1));
  for (const t of state.transactions) if (t.type === 'in' && monthKey(t.date) >= since) {
    const k = t.client || 'Não informado';
    map[k] = map[k] || { client: k, total: 0, count: 0, months: new Set(), scope: new Set() };
    map[k].total += Number(t.amount); map[k].count++; map[k].months.add(monthKey(t.date)); map[k].scope.add(txScope(t));
  }
  const arr = Object.values(map).map((c) => ({ ...c, total: round2(c.total), months: c.months.size, scope: [...c.scope].join('/'), avg: round2(c.total / Math.max(1, c.months.size)) }));
  const total = arr.reduce((s, c) => s + c.total, 0);
  arr.forEach((c) => (c.share = total ? c.total / total : 0));
  return arr.sort((a, b) => b.total - a.total);
}
export function meiRevenueYear(year = new Date().getFullYear()) {
  return round2(state.transactions.filter((t) => t.type === 'in' && t.date.startsWith(String(year)) && txScope(t) === 'PJ').reduce((s, t) => s + Number(t.amount), 0));
}

// ---------- Minhas porcentagens (ex.: dízimo 10%, guardar 25%) ----------
export const SPLIT_KINDS = {
  dizimo: { label: 'Dízimo / oferta', track: 'Despesas na categoria "Igreja e dízimo"' },
  guardar: { label: 'Guardar (reserva)', track: 'Aplicações registradas no mês' },
  investir: { label: 'Investir', track: 'Aplicações registradas no mês' },
  outro: { label: 'Outro', track: null },
};
export function splitRules() {
  const p = state.profile;
  if (Array.isArray(p.splitRules)) return p.splitRules;
  return p.titheEnabled && p.tithePct > 0 ? [{ id: 'dizimo', name: 'Dízimo', kind: 'dizimo', pct: Number(p.tithePct) }] : [];
}
export function splitAmount(amount, rules = splitRules()) {
  const a = Number(amount) || 0;
  const items = rules.filter((r) => Number(r.pct) > 0).map((r) => ({ rule: r, value: round2(a * Number(r.pct) / 100) }));
  const totalPct = round2(items.reduce((s, i) => s + Number(i.rule.pct), 0));
  return { amount: a, items, totalPct, rest: round2(a - items.reduce((s, i) => s + i.value, 0)) };
}
// Base: o que chegou de fora (clientes etc.). Retirada PJ→PF não conta duas vezes.
export function splitBase(mk = monthKey()) {
  const base = state.profile.splitBase || 'ALL';
  if (base === 'PF') return monthSummary(mk, 'PF').income;
  return sum(incomeItems(mk, 'ALL').filter((i) => i.tx.type === 'in'));
}
export function splitProgress(mk = monthKey()) {
  const base = splitBase(mk);
  const tithe = sum(expenseItems(mk, 'ALL').filter((e) => e.category === 'Igreja e dízimo'));
  let saved = round2(state.transactions.filter((t) => t.type === 'invest' && monthKey(t.date) === mk).reduce((s, t) => s + Number(t.amount), 0));
  const rows = splitAmount(base).items.map(({ rule, value }) => {
    let done = null;
    if (rule.kind === 'dizimo') done = tithe;
    else if (rule.kind === 'guardar' || rule.kind === 'investir') { done = Math.min(saved, value); saved = round2(saved - done); }
    return { rule, target: value, done, missing: done == null ? null : round2(Math.max(0, value - done)) };
  });
  return { base, rows };
}
