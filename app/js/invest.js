// Investimentos: regras tributárias, catálogo de tipos de produto, simulador,
// recomendações e o motor "Dividir meu dinheiro".
// IMPORTANTE: nenhuma taxa de produto do Inter é inventada aqui. As taxas concretas vêm das
// "ofertas" que o próprio usuário copia do app do Inter (com data da consulta).
import { state } from './core.js';
import * as F from './finance.js';

export const MARKET_REF = {
  // Referências públicas consultadas em 02/12/2026 (editáveis em Ajustes).
  selic: 13.75, selicNote: 'Selic 13,75% a.a. mantida pelo Copom em 04/11/2026; próxima reunião em 09/12/2026.',
  cdiApprox: 13.65, cdiNote: 'CDI costuma ficar ~0,10 p.p. abaixo da Selic. Confirme o valor atual antes de decidir.',
  date: '2026-12-02',
};

// ---------- Tributação vigente (PF) ----------
// Tabela regressiva de IR (Lei 11.033/2004). A MP 1.303/2025 perdeu validade em 08/10/2025.
export function irRate(days) { if (days <= 180) return 0.225; if (days <= 360) return 0.20; if (days <= 720) return 0.175; return 0.15; }
const IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3, 0];
export function iofRate(days) { if (days >= 30) return 0; return IOF[Math.max(0, days - 1)] / 100; }

export const KINDS = {
  cdb_diaria: { label: 'CDB com liquidez diária', taxExemptPF: false, fgc: true, pf: true, pj: true, liquidity: 'Diária', risk: 'Baixo (crédito do banco emissor, coberto pelo FGC)', pros: ['Resgate a qualquer momento', 'Coberto pelo FGC', 'Ideal para reserva de emergência'], cons: ['IR regressivo (22,5% nos primeiros 6 meses)', 'IOF se resgatar antes de 30 dias', 'Costuma pagar menos que CDBs com prazo'] },
  porquinho: { label: 'Meu Porquinho (Inter)', taxExemptPF: false, fgc: true, pf: true, pj: null, liquidity: 'Diária', risk: 'Baixo (é um CDB do Inter, coberto pelo FGC)', pros: ['Organiza dinheiro por objetivo dentro do app', 'Liquidez diária'], cons: ['Rentabilidade varia por modalidade — confirme no app', 'IR regressivo e IOF < 30 dias'], note: 'Fontes de 2025 citam modalidades com percentuais diferentes do CDI. Confirme o percentual atual no app antes de comparar.' },
  cdb_prazo: { label: 'CDB com vencimento', taxExemptPF: false, fgc: true, pf: true, pj: true, liquidity: 'No vencimento', risk: 'Baixo (FGC até o limite)', pros: ['Costuma pagar mais que o de liquidez diária', 'Bom para metas com data definida'], cons: ['Dinheiro preso até o vencimento', 'IR regressivo'] },
  lci: { label: 'LCI', taxExemptPF: true, fgc: true, pf: true, pj: true, liquidity: 'Após carência', risk: 'Baixo (FGC)', pros: ['Isenta de IR para pessoa física', 'Coberta pelo FGC'], cons: ['Carência mínima (regra atual: 6 meses para pós/prefixadas sem índice de preços; 36 meses se atrelada a IPCA)', 'Para CNPJ não há isenção de IR'] },
  lca: { label: 'LCA', taxExemptPF: true, fgc: true, pf: true, pj: true, liquidity: 'Após carência', risk: 'Baixo (FGC)', pros: ['Isenta de IR para pessoa física', 'Coberta pelo FGC'], cons: ['Carência mínima (regra atual: 6 meses sem índice de preços; 12 meses se atrelada a IPCA)', 'Para CNPJ não há isenção de IR'] },
  tesouro_selic: { label: 'Tesouro Selic', taxExemptPF: false, fgc: false, pf: true, pj: false, liquidity: 'D+0/D+1', risk: 'Muito baixo (Tesouro Nacional)', custody: true, custodyFreeUpTo: 10000, pros: ['Título mais seguro do país', 'Ótimo para reserva', 'Isento da taxa de custódia B3 até R$ 10 mil'], cons: ['IR regressivo', 'Taxa B3 de 0,20% a.a. acima de R$ 10 mil', 'Só pessoa física (CPF)'] },
  tesouro_pre: { label: 'Tesouro Prefixado', taxExemptPF: false, fgc: false, pf: true, pj: false, liquidity: 'D+1 (com marcação a mercado)', risk: 'Baixo de crédito; pode perder valor se vender antes do vencimento', custody: true, custodyFreeUpTo: 0, pros: ['Trava uma taxa conhecida', 'Bom se os juros caírem'], cons: ['Venda antecipada pode dar prejuízo', 'Taxa B3 0,20% a.a.'] },
  tesouro_ipca: { label: 'Tesouro IPCA+', taxExemptPF: false, fgc: false, pf: true, pj: false, liquidity: 'D+1 (com marcação a mercado)', risk: 'Baixo de crédito; oscila bastante antes do vencimento', custody: true, custodyFreeUpTo: 0, pros: ['Protege contra a inflação', 'Ideal para longo prazo'], cons: ['Oscila muito no curto prazo', 'Taxa B3 0,20% a.a.'] },
  fundo_di: { label: 'Fundo DI / Renda Fixa', taxExemptPF: false, fgc: false, pf: true, pj: true, liquidity: 'Conforme regulamento (D+0 a D+30)', risk: 'Baixo a moderado (sem FGC)', pros: ['Gestão profissional', 'Diversificação'], cons: ['Taxa de administração reduz o retorno', 'Come-cotas semestral', 'Sem FGC'] },
  cri_cra_deb: { label: 'CRI / CRA / Debênture incentivada', taxExemptPF: true, fgc: false, pf: true, pj: true, liquidity: 'Baixa (vencimento longo)', risk: 'Moderado (risco da empresa, sem FGC)', pros: ['Isento de IR para PF', 'Taxas maiores'], cons: ['Sem FGC', 'Prazos longos', 'Pouca liquidez'] },
};
export const FGC_LIMIT = 250000;

// ---------- Simulador ----------
// rateType: 'cdi' (rate = % do CDI), 'pre' (rate = % a.a.), 'ipca' (rate = % a.a. + IPCA)
export function simulate({ amount, days, kind, rateType, rate, scope = 'PF', cdi, ipca }) {
  cdi = (cdi ?? state?.profile.cdiAnnual ?? MARKET_REF.cdiApprox) / 100;
  ipca = (ipca ?? state?.profile.ipcaAnnual ?? 4.5) / 100;
  const du = Math.round(days * 252 / 365);
  let factor;
  if (rateType === 'cdi') factor = Math.pow(1 + (Math.pow(1 + cdi, 1 / 252) - 1) * (rate / 100), du);
  else if (rateType === 'pre') factor = Math.pow(1 + rate / 100, du / 252);
  else factor = Math.pow(1 + ipca, days / 365) * Math.pow(1 + rate / 100, du / 252);
  const gross = amount * factor;
  const yieldGross = gross - amount;
  const k = KINDS[kind] || KINDS.cdb_diaria;
  const exempt = k.taxExemptPF && scope === 'PF';
  const iof = exempt ? 0 : yieldGross * iofRate(days);
  const ir = exempt ? 0 : (yieldGross - iof) * irRate(days);
  let custody = 0;
  if (k.custody) custody = Math.max(0, (amount + gross) / 2 - (k.custodyFreeUpTo || 0)) * 0.002 * days / 365;
  const net = gross - iof - ir - custody;
  const years = days / 365;
  return {
    gross: F.round2(gross), yieldGross: F.round2(yieldGross), iof: F.round2(iof), ir: F.round2(ir), custody: F.round2(custody), net: F.round2(net), yieldNet: F.round2(net - amount),
    irRate: exempt ? 0 : irRate(days), exempt,
    annualNet: years > 0 ? Math.pow(net / amount, 1 / years) - 1 : 0,
    annualGross: years > 0 ? Math.pow(gross / amount, 1 / years) - 1 : 0,
  };
}
// Percentual de CDB equivalente a uma LCI/LCA isenta
export function cdbEquivalent(exemptPctCdi, days) { return exemptPctCdi / (1 - irRate(days)); }

// ---------- Metas ----------
export function monthlyNeeded(target, current, months, annualRate) {
  if (months <= 0) return Math.max(0, target - current);
  const r = Math.pow(1 + (annualRate || 0), 1 / 12) - 1;
  const fv = current * Math.pow(1 + r, months);
  if (fv >= target) return 0;
  if (r === 0) return (target - current) / months;
  return (target - fv) * r / (Math.pow(1 + r, months) - 1);
}
export function projectValue(current, monthly, months, annualRate) {
  const r = Math.pow(1 + (annualRate || 0), 1 / 12) - 1;
  let v = current; const series = [];
  for (let i = 1; i <= months; i++) { v = v * (1 + r) + monthly; series.push(F.round2(v)); }
  return series;
}
export function scenarioRates() {
  const cdi = (state.profile.cdiAnnual ?? MARKET_REF.cdiApprox) / 100;
  const s = state.profile.scenarios;
  // Rendimento líquido anual estimado = CDI × % do cenário × (1 − 17,5% de IR, prazo de 1 a 2 anos)
  return { conservador: cdi * s.conservador / 100 * 0.825, intermediario: cdi * s.intermediario / 100 * 0.825, otimista: cdi * s.otimista / 100 * 0.825 };
}
export function goalCurrent(g) {
  const fromInv = (g.investmentIds || []).reduce((s, id) => s + (Number(state.investments.find((i) => i.id === id)?.balance) || 0), 0);
  if (g.kind === 'reserva') return F.reserveTotal(g.scope || 'PF');
  if (g.kind === 'patrimonio') return F.netWorth(g.scope || 'ALL').total;
  return F.round2(fromInv + (Number(g.manualCurrent) || 0));
}
export function goalStatus(g) {
  const current = goalCurrent(g);
  const months = Math.max(0, F.monthsBetween(F.monthKey(), (g.deadline || '2027-12-31').slice(0, 7)));
  const rates = scenarioRates();
  const target = g.kind === 'reserva' && !g.target ? F.reserveStatus(g.scope || 'PF').ideal : Number(g.target) || 0;
  const need = {};
  for (const k of Object.keys(rates)) need[k] = F.round2(monthlyNeeded(target, current, months, rates[k]));
  return { current, target, months, progress: target > 0 ? Math.min(1, current / target) : null, need, missing: Math.max(0, F.round2(target - current)) };
}

// ---------- Escolha de produto ----------
function offersFor(scope) { return state.offers.filter((o) => (scope === 'PF' ? o.pf !== false : o.pj)); }
function bestOffer({ scope, horizonDays, needDaily, maxDate, amount }) {
  const conservative = state.profile.riskProfile === 'conservador';
  const cands = offersFor(scope).filter((o) => {
    const k = KINDS[o.kind]; if (!k) return false;
    if (scope === 'PJ' && k.pj === false) return false;
    if (conservative && !k.fgc && !o.kind.startsWith('tesouro')) return false;
    if (needDaily && o.liquidity !== 'diaria') return false;
    if (o.minimum && amount < Number(o.minimum)) return false;
    if (o.liquidity === 'vencimento' && o.maturity && maxDate && o.maturity > maxDate) return false;
    if (o.liquidity === 'carencia' && o.graceDays && o.graceDays > horizonDays) return false;
    if (o.kind.startsWith('tesouro_') && o.kind !== 'tesouro_selic' && horizonDays < 365 * 2) return false; // marcação a mercado
    return true;
  });
  const ranked = cands.map((o) => {
    const days = o.liquidity === 'vencimento' && o.maturity ? Math.max(1, F.daysUntil(o.maturity)) : horizonDays;
    const sim = simulate({ amount: Math.max(amount, 100), days, kind: o.kind, rateType: o.rateType, rate: Number(o.rate), scope });
    return { offer: o, sim, days };
  }).sort((a, b) => b.sim.annualNet - a.sim.annualNet);
  return ranked;
}
const GENERIC = {
  reserva: (scope) => scope === 'PF' ? 'CDB com liquidez diária que pague pelo menos 100% do CDI, ou Tesouro Selic' : 'CDB com liquidez diária na conta PJ (o Tesouro Direto é só para CPF)',
  meta: () => 'CDB com vencimento até a data da meta, ou LCI/LCA (isentas para PF) se faltarem mais de 6 meses',
  longo: (scope) => scope === 'PF' ? 'Tesouro IPCA+ ou CDB/LCI de prazo longo (acima de 2 anos o IR cai para 15%)' : 'CDB com vencimento na conta PJ',
};
export function productAdvice(bucket, scope, amount, deadline) {
  const horizonDays = bucket === 'reserva' ? 365 : Math.max(30, F.daysUntil(deadline || '2027-12-31'));
  const ranked = bestOffer({ scope, horizonDays, needDaily: bucket === 'reserva', maxDate: bucket === 'reserva' ? null : deadline, amount });
  if (!ranked.length) return { generic: GENERIC[bucket](scope), ranked: [], why: 'Você ainda não cadastrou ofertas do Inter que atendam a esse objetivo. Abra o app do Inter, procure o produto sugerido e cadastre a taxa em "Investir › Ofertas do Inter" para eu comparar com números reais.' };
  const best = ranked[0];
  const k = KINDS[best.offer.kind];
  let why = `${best.offer.name}: rendimento líquido estimado de ${F.pct(best.sim.annualNet, 2)} ao ano`;
  why += bucket === 'reserva' ? ', com resgate imediato — essencial para emergência.' : `, compatível com o prazo (${Math.round(horizonDays / 30)} meses).`;
  if (k.fgc) why += ' Protegido pelo FGC até R$ 250 mil.';
  if (ranked[1]) why += ` Rende mais que ${ranked[1].offer.name} (${F.pct(ranked[1].sim.annualNet, 2)} líquido a.a.).`;
  return { best, ranked, why };
}

// ---------- Dividir meu dinheiro ----------
// mode: 'income' (acabou de receber) | 'stock' (dinheiro já guardado)
export function distribute({ amount, scope = 'PF', mode = 'income', alreadyRegistered = false, coversCommitments = false }) {
  const p = state.profile;
  const steps = []; let rest = F.round2(amount);
  const take = (label, value, kind, why, extra = {}) => {
    value = F.round2(Math.max(0, Math.min(rest, value)));
    if (value <= 0) return 0;
    steps.push({ label, value, kind, why, ...extra }); rest = F.round2(rest - value); return value;
  };
  const mk = F.monthKey();
  if (scope === 'PJ') {
    const cashBefore = F.cashOf('PJ') - (alreadyRegistered ? amount : 0);
    const dasBill = state.bills.find((b) => b.scope === 'PJ' && /das/i.test(b.name));
    const dasPaid = dasBill ? !!dasBill.paid?.[mk] : false;
    if (mode === 'income' && p.dasValue && !dasPaid) take('Imposto do MEI (DAS)', p.dasValue, 'imposto', `Separar o DAS do mês (vence dia ${p.dasDueDay}). Imposto vem antes de tudo.`);
    const comm = F.commitments('PJ', 30);
    const commNoDas = comm.items.filter((i) => !/das/i.test(i.label)).reduce((s, i) => s + i.amount, 0);
    if (mode === 'income' && !coversCommitments) take('Contas da empresa (próximos 30 dias)', commNoDas - Math.max(0, cashBefore), 'compromisso', `A empresa tem ${F.brl(commNoDas)} em contas a pagar nos próximos 30 dias; o saldo atual cobre ${F.brl(Math.max(0, cashBefore))}.`);
    if (mode === 'income' && p.proLabore) {
      const withdrawn = state.transactions.filter((t) => t.type === 'transfer' && t.transferKind === 'retirada' && F.monthKey(t.date) === mk).reduce((s, t) => s + Number(t.amount), 0);
      take('Pró-labore / retirada para a conta PF', p.proLabore - withdrawn, 'prolabore', `Retirada mensal configurada: ${F.brl(p.proLabore)}; já retirado este mês: ${F.brl(withdrawn)}. Transfira da conta PJ para a PF — é assim que o dinheiro da empresa vira dinheiro pessoal.`);
    }
    const rs = F.reserveStatus('PJ');
    if (rs.missing > 0) take('Reserva da empresa', Math.min(rs.missing, rest * 0.5), 'reserva', `A reserva da empresa cobre ${rs.coveredMonths != null ? rs.coveredMonths.toFixed(1) : '0'} de ${rs.months} meses de despesas fixas. Separar metade do que sobrou até completar.`, { advice: productAdvice('reserva', 'PJ', rest * 0.5) });
    take('Caixa da empresa (equipamentos, softwares, retirada extra)', rest, 'livre', 'Fica na conta PJ. Se sobrar no fim do mês, você pode fazer uma distribuição de lucros extra para a PF.');
    return { steps, amount, scope, mode };
  }

  // ---------- PF ----------
  if (mode === 'income' && p.titheEnabled && p.tithePct > 0) take('Dízimo', amount * p.tithePct / 100, 'dizimo', `${p.tithePct}% do valor recebido, conforme configurado.`);
  const av = F.availability();
  const cashBefore = av.cashPF - (alreadyRegistered ? amount : 0);
  if (!coversCommitments) {
    const needAccount = av.comm.total + av.buffer + av.remainingVar - Math.max(0, cashBefore);
    take('Manter na conta para contas e faturas', needAccount, 'compromisso',
      `Nos próximos 30 dias: ${F.brl(av.comm.total)} em contas/faturas + ${F.brl(av.remainingVar)} de gastos do dia a dia previstos${av.buffer ? ` + colchão de ${F.brl(av.buffer)}` : ''}. Seu saldo atual cobre ${F.brl(Math.max(0, cashBefore))}.`);
  }
  if (rest <= 0) return { steps, amount, scope, mode, warning: 'Todo o valor é necessário para os compromissos. Ainda não sobra para guardar — o foco agora é cortar gastos e evitar novas parcelas.' };

  const d = p.distribution;
  let free = 0;
  if (mode === 'income') free = rest * (d.freePctOfSurplus || 0) / 100;
  const investable = rest - free;
  const rs = F.reserveStatus('PF');
  const goals = state.goals.filter((g) => g.active !== false && g.kind === 'acumular' && (g.scope || 'PF') === 'PF');
  const goalNeeds = goals.map((g) => ({ g, st: goalStatus(g) })).filter((x) => x.st.missing > 0);
  let wRes = rs.missing > 0 ? d.reservePct : 0, wGoal = goalNeeds.length ? d.goalsPct : 0, wLong = d.longTermPct;
  if (mode === 'stock' && rs.missing > 0) { wRes = 100; wGoal = 0; wLong = 0; } // dinheiro parado: completa a reserva primeiro
  const wSum = wRes + wGoal + wLong || 1;
  let toRes = Math.min(rs.missing, investable * wRes / wSum);
  let toGoals = investable * wGoal / wSum;
  if (mode === 'stock' && toRes < investable) { toGoals = goalNeeds.length ? investable - toRes : 0; }
  // limite das metas ao que falta
  const goalsMissing = goalNeeds.reduce((s, x) => s + x.st.missing, 0);
  toGoals = Math.min(toGoals, goalsMissing);
  let toLong = investable - toRes - toGoals;

  if (toRes > 0) take('Reserva de emergência', toRes, 'reserva', `A reserva cobre ${rs.coveredMonths != null ? rs.coveredMonths.toFixed(1) : '0'} de ${rs.months} meses de despesas essenciais (faltam ${F.brl(rs.missing)}). Como sua renda é variável, a reserva vem antes de investir para longo prazo.`, { advice: productAdvice('reserva', 'PF', toRes) });
  if (toGoals > 0) {
    const totalNeed = goalNeeds.reduce((s, x) => s + (x.st.need.intermediario || x.st.missing), 0) || 1;
    for (const { g, st } of goalNeeds) {
      const share = toGoals * (st.need.intermediario || st.missing) / totalNeed;
      take(`Meta: ${g.name}`, share, 'meta', `Faltam ${F.brl(st.missing)} até ${F.fmtDate(g.deadline)}. Para chegar lá, o ideal é guardar cerca de ${F.brl(st.need.intermediario)} por mês (cenário intermediário).`, { advice: productAdvice('meta', 'PF', share, g.deadline), goalId: g.id });
    }
  }
  toLong = rest - free;
  if (toLong > 0) take('Investimento de longo prazo', toLong, 'longo', rs.missing > 0 ? 'Parte vai para o longo prazo para você começar a construir patrimônio, mesmo enquanto completa a reserva.' : 'Sua reserva está completa: o excedente pode buscar rentabilidade maior em prazos longos.', { advice: productAdvice('longo', 'PF', toLong, '2027-12-31') });
  if (rest > 0) take('Livre para gastar (lazer, desejos)', rest, 'livre', `${d.freePctOfSurplus}% do que sobrou depois das obrigações — gastar sem culpa faz parte de um plano sustentável.`);
  return { steps, amount, scope, mode };
}
