// "Análise inteligente do meu dinheiro": regras que leem SOMENTE os dados do usuário.
import { state, ESSENTIAL_CATS } from './core.js';
import * as F from './finance.js';
import * as I from './invest.js';

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[0-9*#\-_/.]+/g, ' ').replace(/\s+/g, ' ').trim();
export { norm };

function periodRange(period, offset = 0) {
  const t = new Date(F.today() + 'T00:00:00');
  if (period === 'semana') {
    const dow = (t.getDay() + 6) % 7; const start = new Date(t); start.setDate(t.getDate() - dow - 7 * offset);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start: F.isoDate(start), end: F.isoDate(end), label: offset ? 'semana passada' : 'esta semana' };
  }
  const months = period === 'trimestre' ? 3 : 1;
  const endMk = F.addMonths(F.monthKey(), -offset * months);
  const startMk = F.addMonths(endMk, -(months - 1));
  return { start: `${startMk}-01`, end: F.dateInMonth(endMk, 31), label: offset ? (months === 3 ? 'trimestre anterior' : 'mês anterior') : (months === 3 ? 'últimos 3 meses' : 'este mês') };
}
// Gastos (por competência) num intervalo de datas
function expensesBetween(start, end, scope) {
  const items = [];
  const m0 = start.slice(0, 7), m1 = end.slice(0, 7);
  for (let mk = m0; mk <= m1; mk = F.addMonths(mk, 1)) for (const e of F.expenseItems(mk, scope)) {
    const d = e.no > 1 ? `${mk}-01` : e.tx.date;
    if (d >= start && d <= end) items.push(e);
  }
  return items;
}
function incomeBetween(start, end, scope) {
  const items = [];
  for (let mk = start.slice(0, 7); mk <= end.slice(0, 7); mk = F.addMonths(mk, 1)) for (const e of F.incomeItems(mk, scope)) if (e.tx.date >= start && e.tx.date <= end) items.push(e);
  return items;
}
const byCat = (items) => items.reduce((m, e) => ((m[e.category] = (m[e.category] || 0) + e.amount), m), {});

export function analyze(period = 'mes', scope = 'PF') {
  const out = [];
  const add = (level, title, text, extra = {}) => out.push({ level, title, text, ...extra });
  const cur = periodRange(period, 0), prev = periodRange(period, 1);
  const exCur = expensesBetween(cur.start, cur.end, scope), exPrev = expensesBetween(prev.start, prev.end, scope);
  const inCur = incomeBetween(cur.start, cur.end, scope), inPrev = incomeBetween(prev.start, prev.end, scope);
  const totCur = F.sum(exCur), totPrev = F.sum(exPrev), incCur = F.sum(inCur), incPrev = F.sum(inPrev);
  const txCount = state.transactions.length;

  if (txCount < 5) add('info', 'Ainda tenho poucos dados', 'Registre seus gastos e entradas por algumas semanas (ou importe um extrato OFX/CSV em "Conectar meus bancos"). Quanto mais dados reais, mais precisas ficam as análises.');

  // Proporção do período decorrido (para comparar mês em andamento de forma justa)
  let elapsed = 1;
  if (period === 'mes') elapsed = new Date().getDate() / F.daysInMonth(F.monthKey());
  if (period === 'semana') elapsed = (((new Date().getDay() + 6) % 7) + 1) / 7;

  // 1. Variação por categoria
  const cc = byCat(exCur), cp = byCat(exPrev);
  for (const cat of Object.keys(cc)) {
    const a = cc[cat], b = cp[cat] || 0;
    if (b > 0 && a - b >= 50 && a / b >= 1.2) add('atencao', `${cat}: +${Math.round((a / b - 1) * 100)}%`, `Você gastou ${F.brl(a)} com ${cat.toLowerCase()} (${cur.label}), contra ${F.brl(b)} no período anterior — ${F.brl(a - b)} a mais${elapsed < 1 ? ', e o período ainda não terminou' : ''}.`, { category: cat });
    else if (b > 0 && b - a >= 50 && a / b <= 0.8 && elapsed >= 0.9) add('positivo', `${cat}: −${Math.round((1 - a / b) * 100)}%`, `Você reduziu ${cat.toLowerCase()} em ${F.brl(b - a)} em relação ao período anterior. Continue assim!`);
  }
  // 2. Gastos variáveis
  const varCur = F.sum(exCur.filter((e) => !e.fixed)), varPrev = F.sum(exPrev.filter((e) => !e.fixed));
  if (varPrev > 0 && elapsed > 0.2) {
    const projected = varCur / elapsed;
    if (projected > varPrev * 1.15) add('atencao', 'Seus gastos variáveis estão subindo', `No ritmo atual, os gastos variáveis devem chegar a ${F.brl(projected)} (${cur.label}), ${Math.round((projected / varPrev - 1) * 100)}% acima do período anterior (${F.brl(varPrev)}).`);
  }
  // 3. Pequenos gastos recorrentes (efeito formiga)
  const small = exCur.filter((e) => e.amount <= 40 && !e.fixed && ['Alimentação', 'Lazer', 'Compras', 'Transporte', 'Outros'].includes(e.category));
  if (small.length >= 3) {
    const s = F.sum(small); const monthly = period === 'semana' ? s * 4.33 : period === 'trimestre' ? s / 3 : s / Math.max(elapsed, 0.25);
    const topCat = Object.entries(byCat(small)).sort((a, b) => b[1] - a[1])[0];
    add('alerta', 'Gastos pequenos que viram grandes', `${small.length} compras de até R$ 40 somaram ${F.brl(s)} (${cur.label}), principalmente em ${topCat[0].toLowerCase()}. Nesse ritmo são cerca de ${F.brl(monthly)} por mês = ${F.brl(monthly * 12)} por ano.`, { value: monthly * 12 });
  }
  // 4. Parcelamentos
  const mk = F.monthKey();
  let nextInstall = 0; const installDetails = [];
  for (const t of state.transactions) if (t.type === 'out' && (t.installments || 1) > 1 && (scope === 'ALL' || F.txScope(t) === scope)) {
    F.installmentsOf(t).forEach((amt, i) => { if (F.addMonths(F.monthKey(t.date), i) === F.addMonths(mk, 1)) { nextInstall += amt; installDetails.push(t.description); } });
  }
  const avgInc = F.avgMonthly(scope, 3, 'income') || state.profile.monthlyIncomeEstimate || incCur;
  if (nextInstall > 0 && avgInc > 0) {
    const r = nextInstall / avgInc;
    add(r > 0.25 ? 'alerta' : r > 0.12 ? 'atencao' : 'info', 'Compras parceladas', `No próximo mês, ${F.brl(nextInstall)} da sua renda já está comprometida com parcelas (${F.pct(r)} da renda média) — ${installDetails.length} parcela(s). ${r > 0.25 ? 'Isso é muito: evite novas compras parceladas até reduzir esse valor.' : ''}`);
  }
  // 5. Faturamento subiu mas a poupança caiu
  if (period !== 'semana' && incPrev > 0 && elapsed >= 0.9) {
    const sCur = incCur - totCur, sPrev = incPrev - totPrev;
    if (incCur > incPrev * 1.05 && sCur < sPrev) add('alerta', 'Ganhou mais, mas guardou menos', `Sua renda subiu ${F.pct(incCur / incPrev - 1)} (${F.brl(incCur)}), mas sobrou ${F.brl(sCur)} contra ${F.brl(sPrev)} antes. Quando a renda aumenta, defina o aumento do aporte antes de aumentar o padrão de gastos.`);
    else if (sCur > sPrev && sCur > 0) add('positivo', 'Sua sobra aumentou', `Sobrou ${F.brl(sCur)} (${cur.label}), contra ${F.brl(sPrev)} no período anterior.`);
  }
  // 6. Projeção de fim de mês
  if (period === 'mes' && scope !== 'PJ') {
    const av = F.availability();
    const endMonthComm = av.comm.items.filter((i) => i.due.slice(0, 7) === mk).reduce((s, i) => s + i.amount, 0);
    const proj = av.cashPF - endMonthComm - av.remainingVar;
    add(proj < 0 ? 'alerta' : 'info', 'Se continuar nesse ritmo…', `…você deve terminar ${F.monthLabel(mk, true)} com cerca de ${F.brl(proj)} nas contas PF (saldo hoje ${F.brl(av.cashPF)}, menos ${F.brl(endMonthComm)} de contas/faturas e ${F.brl(av.remainingVar)} de gastos do dia a dia previstos). Não inclui entradas que ainda não aconteceram.`);
  }
  // 7. Assinaturas
  const subsBills = state.bills.filter((b) => b.active && (b.category === 'Assinaturas' || b.category === 'Softwares') && (scope === 'ALL' || b.scope === scope));
  const subsTx = exCur.filter((e) => e.category === 'Assinaturas' && !e.tx.billId);
  const subsMonthly = subsBills.reduce((s, b) => s + Number(b.amount) / ({ mensal: 1, trimestral: 3, semestral: 6, anual: 12 }[b.frequency] || 1), 0) + F.sum(subsTx) / (period === 'trimestre' ? 3 : 1);
  if (subsMonthly > 0) add('info', 'Assinaturas e softwares', `Você paga cerca de ${F.brl(subsMonthly)} por mês em assinaturas/softwares (${F.brl(subsMonthly * 12)} por ano). Revise o que não usou nos últimos 30 dias.`);
  // 8. Orçamentos
  if (period === 'mes') for (const [cat, lim] of Object.entries(state.budgets || {})) {
    const spent = cc[cat] || 0; if (!lim) continue;
    if (spent > lim) add('alerta', `Orçamento estourado: ${cat}`, `Limite de ${F.brl(lim)}, já gastou ${F.brl(spent)} (${F.brl(spent - lim)} acima).`);
    else if (spent > lim * 0.8) add('atencao', `Orçamento quase no limite: ${cat}`, `${F.pct(spent / lim, 0)} do limite de ${F.brl(lim)} usado, faltando ${F.daysInMonth(mk) - new Date().getDate()} dias para o mês acabar.`);
  }
  // 9. Cartões: limite
  for (const c of F.cardsOf(scope)) {
    const used = F.cardOutstanding(c); if (!c.limit) continue;
    if (used / c.limit > 0.7) add('alerta', `Cartão ${c.name}: ${F.pct(used / c.limit, 0)} do limite usado`, `${F.brl(used)} comprometidos de ${F.brl(c.limit)}. Usar mais de 30% do limite costuma indicar que o cartão está financiando o mês.`);
  }
  // 10. Reserva
  if (scope !== 'PJ') {
    const rs = F.reserveStatus('PF');
    if (rs.base.total > 0) {
      if ((rs.coveredMonths || 0) < 1) add('alerta', 'Reserva de emergência muito baixa', `Sua reserva cobre ${(rs.coveredMonths || 0).toFixed(1)} mês de despesas essenciais. Para quem tem renda variável, a meta é ${rs.months} meses (${F.brl(rs.ideal)}). Essa é a prioridade nº 1 antes de investir em longo prazo.`);
      else if (rs.missing === 0) add('positivo', 'Reserva completa', `Sua reserva cobre ${rs.coveredMonths.toFixed(1)} meses. A partir de agora, o excedente pode ir para metas e longo prazo.`);
    }
  }
  // 11. Oportunidade de economia concreta
  const nonEss = Object.entries(cc).filter(([c]) => !ESSENTIAL_CATS.includes(c) && c !== 'Equipamentos de trabalho' && c !== 'Softwares').sort((a, b) => b[1] - a[1]).slice(0, 2);
  if (nonEss.length && period !== 'semana') {
    const monthlyFactor = period === 'trimestre' ? 1 / 3 : 1 / Math.max(elapsed, 0.25);
    const save = nonEss.reduce((s, [, v]) => s + v * monthlyFactor * 0.2, 0);
    if (save >= 30) {
      const goal = state.goals.find((g) => g.active !== false && ['acumular', 'reserva'].includes(g.kind));
      const rates = I.scenarioRates();
      const m = Math.max(1, F.monthsBetween(mk, '2027-12'));
      const fv = I.projectValue(0, save, m, rates.intermediario).at(-1);
      add('dica', `Você pode economizar ~${F.brl(save)} por mês`, `Reduzindo 20% em ${nonEss.map(([c]) => c.toLowerCase()).join(' e ')}, você guarda ~${F.brl(save)} por mês. Investido até dez/2027, isso viraria cerca de ${F.brl(fv)} (estimativa, cenário intermediário)${goal ? ` — ajudaria na meta "${goal.name}"` : ''}.`);
    }
  }
  // 12. Gastos recorrentes não cadastrados como conta fixa
  const recurring = detectRecurring(scope);
  if (recurring.length) add('dica', 'Gastos que se repetem todo mês', `Encontrei ${recurring.length} gasto(s) que aparecem em meses diferentes e não estão em "Contas fixas": ${recurring.slice(0, 4).map((r) => `${r.description} (~${F.brl(r.avg)})`).join(', ')}. Cadastre-os para que eu inclua no planejamento.`, { recurring });
  // 13. MEI
  if (scope !== 'PF') {
    const rev = F.meiRevenueYear(); const lim = state.profile.meiAnnualLimit || 81000;
    const monthN = new Date().getMonth() + 1; const projYear = rev / monthN * 12;
    if (rev > 0) add(projYear > lim ? 'alerta' : 'info', 'Limite de faturamento do MEI', `Faturado no ano: ${F.brl(rev)} (${F.pct(rev / lim, 0)} do limite de ${F.brl(lim)}). Projeção para o ano: ${F.brl(projYear)}.${projYear > lim ? ' Atenção: no ritmo atual você ultrapassa o limite. Converse com um contador sobre o desenquadramento.' : ''}`);
  }
  // 14. Dinheiro parado
  if (scope !== 'PJ') {
    const av = F.availability();
    if (av.freeToInvest > 300) add('dica', 'Dinheiro parado na conta', `Depois de reservar as contas e o dia a dia dos próximos 30 dias, ainda há ${F.brl(av.freeToInvest)} parados na conta PF. Use "Dividir meu dinheiro" para ver onde aplicar.`);
  }
  const order = { alerta: 0, atencao: 1, dica: 2, info: 3, positivo: 4 };
  return { items: out.sort((a, b) => order[a.level] - order[b.level]), cur, prev, totCur, totPrev, incCur, incPrev, byCatCur: cc, byCatPrev: cp };
}

export function detectRecurring(scope = 'ALL') {
  const since = F.addMonths(F.monthKey(), -3);
  const groups = {};
  for (const t of state.transactions) {
    if (t.type !== 'out' || t.billId || F.monthKey(t.date) < since) continue;
    if (scope !== 'ALL' && F.txScope(t) !== scope) continue;
    const k = norm(t.description).split(' ').slice(0, 3).join(' '); if (k.length < 3) continue;
    (groups[k] = groups[k] || []).push(t);
  }
  const out = [];
  for (const [k, list] of Object.entries(groups)) {
    const months = new Set(list.map((t) => F.monthKey(t.date)));
    if (months.size < 2) continue;
    const amts = list.map((t) => Number(t.amount)); const avg = amts.reduce((a, b) => a + b, 0) / amts.length;
    const similar = amts.every((a) => Math.abs(a - avg) <= Math.max(5, avg * 0.15));
    if (similar && list.length <= months.size + 1) out.push({ key: k, description: list[0].description, avg: F.round2(avg), months: months.size, category: list[0].category, scope: F.txScope(list[0]), day: Number(list[0].date.slice(8)) });
  }
  return out;
}
