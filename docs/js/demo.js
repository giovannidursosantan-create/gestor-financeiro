// Dados de DEMONSTRAÇÃO (fictícios). Usados apenas no cofre "demo", separado do cofre real.
import * as F from './finance.js';

export function buildDemo(s) {
  const id = () => crypto.randomUUID();
  const mk0 = F.monthKey();
  const months = [-3, -2, -1, 0].map((n) => F.addMonths(mk0, n));
  const day = F.today().slice(8) * 1;
  const d = (mk, dd) => F.dateInMonth(mk, dd);
  const past = (mk, dd) => mk < mk0 || dd <= day;

  s.setupDone = true;
  Object.assign(s.profile, { name: 'Usuário Demo', monthlyIncomeEstimate: 5200, proLabore: 2500, dasValue: 86.05, titheEnabled: true, tithePct: 10, cdiAnnual: 13.65, cdiDate: F.today(), safetyBuffer: 300 });
  const pf = { id: id(), name: 'Inter PF (DEMO)', bank: 'Banco Inter', scope: 'PF', initialBalance: 4200, initialDate: d(months[0], 1) };
  const pj = { id: id(), name: 'Inter Empresas (DEMO)', bank: 'Banco Inter', scope: 'PJ', initialBalance: 2500, initialDate: d(months[0], 1) };
  s.accounts.push(pf, pj);
  const card = { id: id(), name: 'Cartão Inter (DEMO)', scope: 'PF', limit: 4000, closingDay: 3, dueDay: 10, accountId: pf.id, paidInvoices: {} };
  s.cards.push(card);
  const t = (o) => s.transactions.push({ id: id(), createdAt: new Date().toISOString(), demo: true, ...o });

  const bills = [
    { name: 'Aluguel (DEMO)', amount: 1100, dueDay: 5, category: 'Moradia', accountId: pf.id, scope: 'PF' },
    { name: 'Internet (DEMO)', amount: 110, dueDay: 12, category: 'Contas da casa', accountId: pf.id, scope: 'PF' },
    { name: 'Celular (DEMO)', amount: 55, dueDay: 15, category: 'Contas da casa', accountId: pf.id, scope: 'PF' },
    { name: 'Adobe CC (DEMO)', amount: 124, dueDay: 8, category: 'Softwares', accountId: pj.id, scope: 'PJ' },
    { name: 'DAS-MEI (DEMO)', amount: 86.05, dueDay: 20, category: 'Impostos e MEI', accountId: pj.id, scope: 'PJ' },
    { name: 'Streaming (DEMO)', amount: 44.9, dueDay: 18, category: 'Assinaturas', cardId: card.id, scope: 'PF' },
  ].map((b) => ({ id: id(), frequency: 'mensal', startMonth: months[0], active: true, paid: {}, ...b }));
  s.bills.push(...bills);

  const clients = [['Cliente Recorrente A (DEMO)', 1800, 'Clientes recorrentes', 6], ['Cliente Recorrente B (DEMO)', 1200, 'Clientes recorrentes', 12], ['Evento C (DEMO)', 1500, 'Trabalhos extras', 22]];
  months.forEach((mk, mi) => {
    clients.forEach(([c, v, cat, dd], ci) => { if ((ci < 2 || mi % 2 === 1) && past(mk, dd)) t({ type: 'in', amount: v + mi * 50, date: d(mk, dd), accountId: pj.id, category: cat, client: c, description: `Vídeo — ${c}`, origin: 'Pix', scope: 'PJ' }); });
    if (past(mk, 7)) t({ type: 'transfer', amount: 2500, date: d(mk, 7), accountId: pj.id, toAccountId: pf.id, transferKind: 'retirada', description: 'Pró-labore (DEMO)', scope: 'PJ' });
    for (const b of bills) if (past(mk, b.dueDay)) {
      const tx = { id: id(), type: 'out', amount: b.amount, date: d(mk, b.dueDay), category: b.category, description: b.name, billId: b.id, recurring: true, accountId: b.cardId ? null : b.accountId, cardId: b.cardId || null, installments: 1, method: b.cardId ? 'Cartão de crédito' : 'Boleto', scope: b.scope, demo: true };
      s.transactions.push(tx); b.paid[mk] = tx.id;
    }
    if (past(mk, 8)) t({ type: 'out', amount: 250, date: d(mk, 8), category: 'Igreja e dízimo', description: 'Dízimo (DEMO)', accountId: pf.id, method: 'Pix', scope: 'PF' });
    for (let dd = 2; dd <= 28; dd += 3) if (past(mk, dd)) {
      t({ type: 'out', amount: 18 + ((dd * 7 + mi * 5) % 22), date: d(mk, dd), category: 'Alimentação', description: dd % 2 ? 'Lanche (DEMO)' : 'iFood (DEMO)', cardId: card.id, method: 'Cartão de crédito', installments: 1, scope: 'PF' });
      if (dd % 6 === 2) t({ type: 'out', amount: 22 + (dd % 9), date: d(mk, dd), category: 'Transporte', description: 'Uber (DEMO)', accountId: pf.id, method: 'Pix', scope: 'PF' });
    }
    if (past(mk, 14)) t({ type: 'out', amount: 380 + mi * 40, date: d(mk, 14), category: 'Alimentação', description: 'Supermercado (DEMO)', accountId: pf.id, method: 'Débito', scope: 'PF' });
    if (past(mk, 21)) t({ type: 'out', amount: 120 + mi * 30, date: d(mk, 21), category: 'Lazer', description: 'Cinema e saída (DEMO)', cardId: card.id, method: 'Cartão de crédito', installments: 1, scope: 'PF' });
  });
  t({ type: 'out', amount: 2400, date: d(months[1], 16), category: 'Equipamentos de trabalho', description: 'Lente 50mm (DEMO)', cardId: card.id, method: 'Cartão de crédito', installments: 6, scope: 'PF' });
  t({ type: 'out', amount: 900, date: d(months[2], 10), category: 'Compras', description: 'Celular novo (DEMO)', cardId: card.id, method: 'Cartão de crédito', installments: 10, scope: 'PF' });
  // faturas passadas pagas
  for (const inv of F.cardInvoices(card)) if (inv.due < F.today()) {
    const tx = { id: id(), type: 'card_payment', amount: inv.total, accountId: pf.id, cardId: card.id, invoice: inv.key, date: inv.due, description: `Fatura ${card.name} ${inv.key}`, category: 'Pagamento de fatura', demo: true };
    s.transactions.push(tx); card.paidInvoices[inv.key] = tx.id;
  }
  const res = { id: id(), name: 'CDB Liquidez Diária (DEMO)', kind: 'cdb_diaria', scope: 'PF', balance: 3200, purpose: 'reserva', rateType: 'cdi', rate: 100, liquidity: 'diaria', updatedAt: F.today(), history: [] };
  const resPj = { id: id(), name: 'CDB PJ (DEMO)', kind: 'cdb_diaria', scope: 'PJ', balance: 800, purpose: 'reserva', rateType: 'cdi', rate: 100, liquidity: 'diaria', updatedAt: F.today(), history: [] };
  s.investments.push(res, resPj);
  s.goals.push({ id: id(), name: 'Completar a reserva (DEMO)', kind: 'reserva', deadline: '2027-06-30', scope: 'PF', active: true, investmentIds: [] });
  s.goals.push({ id: id(), name: 'Câmera nova (DEMO)', kind: 'acumular', target: 9000, manualCurrent: 500, deadline: '2027-12-31', scope: 'PF', active: true, investmentIds: [] });
  s.goals.push({ id: id(), name: 'Alimentação no máximo R$ 900/mês (DEMO)', kind: 'reduzir', category: 'Alimentação', target: 900, deadline: '2027-12-31', scope: 'PF', active: true });
  s.offers.push(
    { id: id(), name: 'CDB liquidez diária — EXEMPLO, não é taxa real', kind: 'cdb_diaria', rateType: 'cdi', rate: 100, minimum: 1, liquidity: 'diaria', pf: true, pj: true, verifiedAt: F.today() },
    { id: id(), name: 'CDB 2 anos — EXEMPLO, não é taxa real', kind: 'cdb_prazo', rateType: 'cdi', rate: 110, minimum: 100, liquidity: 'vencimento', maturity: F.isoDate(new Date(Date.now() + 730 * 864e5)), pf: true, pj: true, verifiedAt: F.today() },
    { id: id(), name: 'LCI 1 ano — EXEMPLO, não é taxa real', kind: 'lci', rateType: 'cdi', rate: 92, minimum: 100, liquidity: 'vencimento', maturity: F.isoDate(new Date(Date.now() + 365 * 864e5)), pf: true, pj: false, verifiedAt: F.today() },
  );
  s.budgets = { Alimentação: 900, Lazer: 300 };
  // snapshots anteriores aproximados para os gráficos de evolução
  months.slice(0, 3).forEach((mk, i) => { s.snapshots[mk] = { netWorth: 4200 + i * 650, invested: 2600 + i * 300, reserve: 2300 + i * 300, pf: 0, pj: 0, cash: 0, debt: 0, at: '' }; });
  s.audit.unshift({ ts: new Date().toISOString(), entity: 'demo', summary: 'Dados de demonstração criados (fictícios)' });
}
