// Testes dos cálculos financeiros (rodar com: node --test tests/)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../docs/js/core.js';
import * as F from '../docs/js/finance.js';
import * as I from '../docs/js/invest.js';
import * as Imp from '../docs/js/importer.js';
import { analyze } from '../docs/js/insights.js';

async function fresh() { await C.replaceState(C.emptyState()); return C.state; }
const mk = F.monthKey();

test('IR regressivo e IOF', () => {
  assert.equal(I.irRate(30), 0.225); assert.equal(I.irRate(180), 0.225); assert.equal(I.irRate(181), 0.2);
  assert.equal(I.irRate(360), 0.2); assert.equal(I.irRate(361), 0.175); assert.equal(I.irRate(720), 0.175); assert.equal(I.irRate(721), 0.15);
  assert.equal(I.iofRate(1), 0.96); assert.equal(I.iofRate(29), 0.03); assert.equal(I.iofRate(30), 0);
});

test('Simulação: LCI isenta só para PF; CDB tributado', async () => {
  await fresh();
  const cdb = I.simulate({ amount: 1000, days: 365, kind: 'cdb_prazo', rateType: 'cdi', rate: 100, cdi: 12 });
  assert.ok(Math.abs(cdb.gross - 1120) < 1.5, `bruto ~1120, veio ${cdb.gross}`);
  assert.ok(Math.abs(cdb.ir - cdb.yieldGross * 0.175) < 0.02);
  const lciPF = I.simulate({ amount: 1000, days: 365, kind: 'lci', rateType: 'cdi', rate: 90, cdi: 12, scope: 'PF' });
  const lciPJ = I.simulate({ amount: 1000, days: 365, kind: 'lci', rateType: 'cdi', rate: 90, cdi: 12, scope: 'PJ' });
  assert.equal(lciPF.ir, 0); assert.ok(lciPJ.ir > 0);
  assert.ok(Math.abs(I.cdbEquivalent(90, 365) - 109.09) < 0.01);
  const iof = I.simulate({ amount: 1000, days: 10, kind: 'cdb_diaria', rateType: 'cdi', rate: 100, cdi: 12 });
  assert.ok(iof.iof > 0 && iof.net > 1000);
});

test('Tesouro Selic: custódia isenta até R$ 10 mil', async () => {
  await fresh();
  const a = I.simulate({ amount: 5000, days: 365, kind: 'tesouro_selic', rateType: 'cdi', rate: 100, cdi: 12 });
  const b = I.simulate({ amount: 50000, days: 365, kind: 'tesouro_selic', rateType: 'cdi', rate: 100, cdi: 12 });
  assert.equal(a.custody, 0); assert.ok(b.custody > 70 && b.custody < 100);
});

test('Metas: aporte mensal necessário', () => {
  assert.equal(I.monthlyNeeded(1200, 0, 12, 0), 100);
  const v = I.monthlyNeeded(10000, 0, 12, 0.12);
  assert.ok(v < 10000 / 12 && v > 780);
  assert.equal(I.monthlyNeeded(1000, 2000, 12, 0.1), 0);
});

test('Saldo de conta: entradas, saídas, cartão não sai da conta até pagar a fatura', async () => {
  const s = await fresh();
  s.accounts.push({ id: 'pf', name: 'PF', scope: 'PF', initialBalance: 1000, initialDate: '2026-01-01' }, { id: 'pj', name: 'PJ', scope: 'PJ', initialBalance: 500, initialDate: '2026-01-01' });
  s.cards.push({ id: 'c', name: 'Cartão', scope: 'PF', limit: 3000, closingDay: 3, dueDay: 10, accountId: 'pf', paidInvoices: {} });
  s.transactions.push(
    { id: 1, type: 'in', amount: 300, date: '2026-02-01', accountId: 'pf' },
    { id: 2, type: 'out', amount: 100, date: '2026-02-02', accountId: 'pf', category: 'Alimentação' },
    { id: 3, type: 'out', amount: 600, date: '2026-02-05', cardId: 'c', installments: 3, category: 'Compras' },
    { id: 4, type: 'transfer', amount: 200, date: '2026-02-07', accountId: 'pj', toAccountId: 'pf', transferKind: 'retirada' },
  );
  assert.equal(F.accountBalance(s.accounts[0]), 1400);
  assert.equal(F.accountBalance(s.accounts[1]), 300);
  // compra dia 5 com fechamento dia 3 -> fecha em março, vence 10/03
  assert.equal(F.invoiceKey(s.cards[0], '2026-02-05'), '2026-03');
  assert.equal(F.invoiceKey(s.cards[0], '2026-02-02'), '2026-02');
  const inv = F.cardInvoices(s.cards[0]);
  assert.deepEqual(inv.map((i) => [i.key, i.total]), [['2026-03', 200], ['2026-04', 200], ['2026-05', 200]]);
  assert.equal(F.cardOutstanding(s.cards[0]), 600);
  // parcelada conta só a parcela no mês (competência)
  const feb = F.monthSummary('2026-02', 'PF');
  assert.equal(feb.byCat['Compras'], 200);
  assert.equal(F.monthSummary('2026-04', 'PF').byCat['Compras'], 200);
  // pró-labore: renda na PF, saída na PJ, invisível no consolidado
  assert.equal(feb.income, 500);
  assert.equal(F.monthSummary('2026-02', 'PJ').expense, 200);
  assert.equal(F.monthSummary('2026-02', 'ALL').income, 300);
  // pagamento de fatura reduz a conta mas não é gasto de novo
  s.transactions.push({ id: 5, type: 'card_payment', amount: 200, date: '2026-03-10', accountId: 'pf', cardId: 'c', invoice: '2026-03' });
  s.cards[0].paidInvoices['2026-03'] = 5;
  assert.equal(F.accountBalance(s.accounts[0]), 1200);
  assert.equal(F.monthSummary('2026-03', 'PF').expense, 200);
  assert.equal(F.cardOutstanding(s.cards[0]), 400);
  assert.equal(F.netWorth('ALL').total, 1200 + 300 - 400);
});

test('Cartão com vencimento antes do fechamento vence no mês seguinte', async () => {
  const s = await fresh();
  const card = { id: 'c', closingDay: 25, dueDay: 5, paidInvoices: {} };
  assert.equal(F.invoiceKey(card, '2026-02-10'), '2026-03');
  assert.equal(F.invoiceKey(card, '2026-02-26'), '2026-04');
});

test('Parcelas somam exatamente o total', () => {
  const p = F.installmentsOf({ amount: 100, installments: 3 });
  assert.equal(p.reduce((a, b) => a + b, 0).toFixed(2), '100.00');
});

test('Contas fixas: frequência e compromisso mensal', async () => {
  const s = await fresh();
  s.bills.push({ id: 'b1', name: 'Anual', amount: 1200, dueDay: 10, frequency: 'anual', startMonth: '2026-03', active: true, scope: 'PF' }, { id: 'b2', name: 'Mensal', amount: 100, dueDay: 5, frequency: 'mensal', startMonth: '2026-01', active: true, scope: 'PF' });
  assert.equal(F.billsOfMonth('2026-03').length, 2);
  assert.equal(F.billsOfMonth('2026-04').length, 1);
  assert.equal(F.billsOfMonth('2027-03').length, 2);
  assert.equal(F.monthlyFixed('PF'), 200);
});

test('Importação OFX: lê, deduplica e detecta transferência espelho', async () => {
  const s = await fresh();
  s.accounts.push({ id: 'pf', name: 'PF', scope: 'PF', initialBalance: 0, initialDate: '2026-01-01' }, { id: 'pj', name: 'PJ', scope: 'PJ', initialBalance: 0, initialDate: '2026-01-01' });
  s.transactions.push({ id: 'x', type: 'out', amount: 1500, date: '2026-11-05', accountId: 'pj', description: 'Pix enviado' });
  const ofx = `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261103120000[-3:BRT]<TRNAMT>-45,90<FITID>A1<MEMO>Compra no debito IFOOD
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>1500.00<FITID>A2<MEMO>Pix recebido
</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>1454.10<DTASOF>20261130</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
  const parsed = Imp.parseOFX(ofx);
  assert.equal(parsed.rows.length, 2); assert.equal(parsed.rows[0].amount, -45.9); assert.equal(parsed.balance, 1454.1);
  const rows = Imp.prepare(parsed, { kind: 'account', id: 'pf' });
  assert.equal(rows[0].type, 'out'); assert.equal(rows[0].category, 'Alimentação');
  assert.equal(rows[1].type, 'transfer'); assert.equal(rows[1].transferTo, 'pj');
  const n = Imp.commit(rows, { kind: 'account', id: 'pf' }, 'teste.ofx');
  assert.equal(n, 2);
  const tr = s.transactions.find((t) => t.type === 'transfer');
  assert.equal(tr.accountId, 'pj'); assert.equal(tr.toAccountId, 'pf'); assert.equal(tr.transferKind, 'retirada');
  assert.ok(!s.transactions.find((t) => t.id === 'x'), 'espelho substituído');
  // reimportar o mesmo arquivo não duplica
  const again = Imp.prepare(parsed, { kind: 'account', id: 'pf' });
  assert.ok(again.every((r) => r.dup));
});

test('Importação CSV do Inter (conta e fatura com parcelas)', async () => {
  const s = await fresh();
  s.accounts.push({ id: 'pf', name: 'PF', scope: 'PF', initialBalance: 0, initialDate: '2026-01-01' });
  s.cards.push({ id: 'c', name: 'Cartão', scope: 'PF', limit: 3000, closingDay: 3, dueDay: 10, paidInvoices: {} });
  const csv = `Extrato Conta Corrente\nConta ;123\nPeríodo ;01/11/2026 a 30/11/2026\nSaldo ;1.234,56\n\nData Lançamento;Histórico;Descrição;Valor;Saldo\n03/11/2026;Pix enviado;Uber do Brasil;-23,50;1.211,06\n04/11/2026;Pix recebido;Cliente X;2.000,00;3.211,06\n`;
  const p = Imp.parseCSV(csv);
  assert.equal(p.rows.length, 2); assert.equal(p.rows[0].amount, -23.5); assert.equal(p.rows[1].amount, 2000); assert.equal(p.balance, 1234.56);
  assert.equal(Imp.prepare(p, { kind: 'account', id: 'pf' })[0].category, 'Transporte');
  const fat = `Data,Lançamento,Categoria,Tipo,Valor\n"15/10/2026","LOJA CAMERA","COMPRAS","Parcela 2 de 4","R$ 250,00"\n"20/11/2026","NETFLIX","SERVICOS","Compra à vista","R$ 44,90"\n`;
  const pf = Imp.parseCSV(fat);
  assert.equal(pf.rows.length, 2);
  const rows = Imp.prepare(pf, { kind: 'card', id: 'c' });
  assert.equal(rows[0].installments, 4); assert.equal(rows[0].total, 1000); assert.equal(rows[0].date, '2026-09-15');
  assert.equal(rows[1].category, 'Assinaturas');
});

test('Dividir meu dinheiro: obrigações antes de investir, sem inventar', async () => {
  const s = await fresh();
  s.accounts.push({ id: 'pf', name: 'PF', scope: 'PF', initialBalance: 0, initialDate: '2026-01-01' }, { id: 'pj', name: 'PJ', scope: 'PJ', initialBalance: 0, initialDate: '2026-01-01' });
  const due = Math.min(28, new Date().getDate() + 3);
  s.bills.push({ id: 'b', name: 'Aluguel', amount: 1000, dueDay: due, frequency: 'mensal', startMonth: mk, active: true, scope: 'PF', accountId: 'pf', paid: {} });
  s.profile.titheEnabled = true; s.profile.tithePct = 10;
  const plan = I.distribute({ amount: 2000, scope: 'PF', mode: 'income' });
  const total = plan.steps.reduce((a, b) => a + b.value, 0);
  assert.ok(Math.abs(total - 2000) < 0.02, 'soma bate com o valor');
  assert.equal(plan.steps[0].kind, 'dizimo'); assert.equal(plan.steps[0].value, 200);
  if (due >= new Date().getDate()) assert.equal(plan.steps[1].kind, 'compromisso');
  // PJ: DAS + pró-labore
  s.profile.dasValue = 86.05; s.profile.proLabore = 1500;
  const pj = I.distribute({ amount: 3000, scope: 'PJ', mode: 'income' });
  assert.equal(pj.steps[0].label, 'Imposto do MEI (DAS)'); assert.equal(pj.steps[0].value, 86.05);
  assert.ok(pj.steps.some((x) => x.kind === 'prolabore' && x.value === 1500));
  // sem ofertas cadastradas, recomenda tipo genérico (não inventa taxa)
  const adv = I.productAdvice('reserva', 'PF', 500);
  assert.ok(!adv.best && adv.generic);
});

test('Análise roda com e sem dados', async () => {
  await fresh();
  assert.ok(analyze('mes', 'PF').items.length >= 1);
  assert.ok(Array.isArray(analyze('semana', 'PF').items));
  assert.ok(Array.isArray(analyze('trimestre', 'PJ').items));
});

test('Check-up: aponta investimento rendendo pouco, poupança e dinheiro parado', async () => {
  const s = await fresh();
  s.profile.cdiAnnual = 13.65;
  s.profile.essentialMonthlyManual = 2000;
  s.accounts.push({ id: 'pf', name: 'PF', scope: 'PF', initialBalance: 5000, initialDate: F.today() });
  s.investments.push(
    { id: 'a', name: 'Porquinho', kind: 'porquinho', scope: 'PF', balance: 3000, purpose: 'reserva', rateType: 'cdi', rate: 80, liquidity: 'diaria' },
    { id: 'b', name: 'Poupança', kind: 'poupanca', scope: 'PF', balance: 2000, purpose: 'reserva', liquidity: 'diaria' },
    { id: 'c', name: 'CDB 2028', kind: 'cdb_prazo', scope: 'PF', balance: 4000, purpose: 'longo', rateType: 'cdi', rate: 110, liquidity: 'vencimento', maturity: '2028-06-01' },
    { id: 'd', name: 'Sem taxa', kind: 'cdb_diaria', scope: 'PF', balance: 100, purpose: 'reserva', liquidity: 'diaria' },
  );
  const c = I.checkup();
  const by = (id) => c.items.find((i) => i.inv.id === id);
  assert.ok(by('a').lossYear > 50, 'porquinho 80% perde para 100%');
  assert.ok(by('b').lossYear > 0, 'poupança perde para CDB 100% com Selic alta');
  assert.ok(by('c').issues.some((x) => x.level === 'ok'));
  assert.ok(by('d').issues.some((x) => x.level === 'info'));
  assert.equal(c.scopes.PF.rs.ideal, 12000);
  assert.equal(c.scopes.PF.idle, 3000, 'saldo 5000 menos 1 mês de custo essencial (2000)');
  assert.ok(c.moves.some((m) => m.from === 'Porquinho' && m.amount === 3000));
  assert.ok(c.moves.some((m) => m.from.startsWith('Parado na conta')));
  assert.ok(c.gainYear > 0);
  // ajuste de saldo não vira receita
  s.transactions.push({ id: 'adj', type: 'adjust', amount: -300, accountId: 'pf', date: F.today() });
  assert.equal(F.accountBalance(s.accounts[0]), 4700);
  assert.equal(F.monthSummary(F.monthKey(), 'PF').income, 0);
  assert.equal(F.monthSummary(F.monthKey(), 'PF').expense, 0);
});

test('Leitura de valores no formato brasileiro', () => {
  for (const [i, o] of [['3.000', 3000], ['1.234.567', 1234567], ['3.000,50', 3000.5], ['23,5', 23.5], ['R$ 1.500,00', 1500], ['100', 100], ['12.5', 12.5], ['-1.200', -1200]]) assert.equal(F.parseMoney(i), o, i);
});

test('minhas porcentagens: dízimo 10% + guardar 25%', async () => {
  const s = await fresh();
  s.profile.splitRules = [{ id: 'd', name: 'Dízimo', kind: 'dizimo', pct: 10 }, { id: 'g', name: 'Guardar', kind: 'guardar', pct: 25 }];
  const r = F.splitAmount(2000);
  assert.deepEqual(r.items.map((i) => i.value), [200, 500]);
  assert.equal(r.rest, 1300); assert.equal(r.totalPct, 35);
  const pj = C.upsert('accounts', { name: 'PJ', scope: 'PJ', initialBalance: 0, initialDate: F.today() });
  const pf = C.upsert('accounts', { name: 'PF', scope: 'PF', initialBalance: 0, initialDate: F.today() });
  C.upsert('transactions', { type: 'in', amount: 3000, date: F.today(), accountId: pj.id, category: 'Trabalhos de videomaker' });
  C.upsert('transactions', { type: 'transfer', transferKind: 'retirada', amount: 2000, date: F.today(), accountId: pj.id, toAccountId: pf.id });
  C.upsert('transactions', { type: 'out', amount: 300, date: F.today(), accountId: pf.id, category: 'Igreja e dízimo' });
  C.upsert('transactions', { type: 'invest', amount: 400, date: F.today(), accountId: pf.id });
  const p = F.splitProgress();
  assert.equal(p.base, 3000); // retirada não conta duas vezes
  assert.equal(p.rows[0].target, 300); assert.equal(p.rows[0].missing, 0);
  assert.equal(p.rows[1].target, 750); assert.equal(p.rows[1].done, 400); assert.equal(p.rows[1].missing, 350);
  delete s.profile.splitRules; s.profile.titheEnabled = true; s.profile.tithePct = 10;
  assert.equal(F.splitRules()[0].pct, 10);
});

test('fatura: valor informado pelo usuário prevalece', async () => {
  await fresh();
  const pf = C.upsert('accounts', { name: 'PF', scope: 'PF', initialBalance: 1000, initialDate: '2026-01-01' });
  const c = C.upsert('cards', { name: 'Inter', scope: 'PF', limit: 5000, closingDay: 3, dueDay: 10, accountId: pf.id });
  C.upsert('transactions', { type: 'out', amount: 100, date: '2026-12-01', cardId: c.id, category: 'Lazer' });
  const key = F.invoiceKey(c, '2026-12-01');
  assert.equal(F.cardInvoices(c).find((i) => i.key === key).total, 100);
  c.invoiceAmounts = { [key]: 750.4 };
  const inv = F.cardInvoices(c).find((i) => i.key === key);
  assert.equal(inv.total, 750.4); assert.equal(inv.computed, 100);
  assert.equal(F.cardOutstanding(c), 750.4);
});
