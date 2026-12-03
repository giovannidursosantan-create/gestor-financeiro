// Formulários: cadastro rápido de gastos/entradas, transferências, contas fixas, cartões,
// contas bancárias, investimentos, metas e ofertas do Inter.
import { state, upsert, remove, byId, save, audit, uid, CATEGORIES_IN, CATEGORIES_OUT, METHODS, CAT_ICON, CAT_SHORT } from './core.js';
import * as F from './finance.js';
import { KINDS } from './invest.js';
import { learnRule, guessCategory } from './importer.js';
import { esc, opt, openSheet, toast, confirmBox } from './ui.js';

export const changed = () => { F.updateSnapshot(); save(); window.dispatchEvent(new Event('data-changed')); };
const money = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));
const accOpts = (sel, scope) => F.accountsOf(scope || 'ALL').map((a) => opt(a.id, `${a.name} (${a.scope})`, sel)).join('');
const cardOpts = (sel) => F.cardsOf('ALL').map((c) => opt(c.id, `${c.name} (${c.scope})`, sel)).join('');
const num = (f, n) => F.parseMoney(f[n]?.value);

function topCategories(type) {
  const base = type === 'in' ? CATEGORIES_IN : CATEGORIES_OUT;
  const count = {};
  state.transactions.slice(-300).forEach((t) => { if (t.type === type) count[t.category] = (count[t.category] || 0) + 1; });
  return [...base].sort((a, b) => (count[b] || 0) - (count[a] || 0));
}
function needAccount() {
  if (!state.accounts.length) { toast('Primeiro, informe sua conta e o saldo dela', 'warn'); accountForm({ name: 'Inter Pessoa Física', bank: 'Banco Inter', scope: 'PF', initialDate: F.today(), isNew: true }); return true; }
  return false;
}

// ---------- Saída (gasto) ----------
export function expenseForm(tx) {
  if (needAccount()) return;
  const last = state.profile.lastOut || {};
  const cards = F.cardsOf('ALL');
  const t = tx || { date: F.today(), accountId: last.accountId || F.accountsOf('PF')[0]?.id || state.accounts[0]?.id, cardId: last.cardId, installments: 1, category: '' };
  let credit = tx ? !!tx.cardId : last.kind === 'credito' && cards.length > 0;
  let cardId = t.cardId && byId('cards', t.cardId) ? t.cardId : cards[0]?.id;
  let n = Math.max(1, parseInt(t.installments) || 1);
  const cats = topCategories('out').slice(0, 12);
  const body = `<form class="quick xform" autocomplete="off">
    <input class="amount" name="amount" inputmode="decimal" placeholder="0,00" required value="${esc(money(t.amount))}" aria-label="Valor">
    <div class="pay-toggle" role="radiogroup" aria-label="Como pagou">
      <button type="button" data-pay="debito"><span>Débito / Pix</span><small>sai da conta</small></button>
      <button type="button" data-pay="credito"><span>Crédito</span><small>vai pra fatura</small></button>
    </div>
    <div class="if-credit">
      ${cards.length > 1 ? `<div class="chips">${cards.map((c) => `<button type="button" class="chip" data-card="${c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
      ${cards.length ? `<div class="stepper"><span>Parcelas</span><button type="button" class="icon-btn" data-n="-1" aria-label="Menos parcelas">−</button><b data-nv>1x</b><button type="button" class="icon-btn" data-n="1" aria-label="Mais parcelas">+</button></div><p class="muted small" data-inst-hint></p>`
        : `<p class="warn-text small">Você ainda não cadastrou seu cartão de crédito. <button type="button" class="btn sm" data-newcard>Cadastrar agora</button></p>`}
    </div>
    <div class="cat-grid" role="radiogroup" aria-label="Categoria">${cats.map((c) => `<button type="button" class="cat ${t.category === c ? 'on' : ''}" data-cat="${esc(c)}"><i>${CAT_ICON[c] || '📦'}</i><span>${esc(CAT_SHORT[c] || c)}</span></button>`).join('')}</div>
    <input type="hidden" name="category" value="${esc(t.category || '')}">
    <input name="description" placeholder="O que foi? (opcional)" value="${esc(t.description || '')}" list="desc-list" aria-label="Descrição">
    <datalist id="desc-list">${[...new Set(state.transactions.filter((x) => x.type === 'out').slice(-200).map((x) => x.description).filter(Boolean))].slice(-60).map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    <details class="opts"><summary>Mais opções</summary>
      <label>Data<input type="date" name="date" value="${esc(t.date)}" required></label>
      <label class="if-debit">Saiu de qual conta<select name="accountId">${accOpts(t.accountId)}</select></label>
      <label class="switch"><input type="checkbox" name="recurring" ${t.recurring ? 'checked' : ''}> Repete todo mês</label>
    </details>
    <div class="row gap sticky-save">${tx ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary big">Salvar gasto</button></div>
  </form>`;
  openSheet(tx ? 'Editar gasto' : 'Gastei', body, (el, close) => {
    const f = el.querySelector('form');
    if (!tx) setTimeout(() => f.amount.focus(), 250);
    const sync = () => {
      el.querySelectorAll('[data-pay]').forEach((b) => b.classList.toggle('on', (b.dataset.pay === 'credito') === credit));
      el.querySelectorAll('.if-credit').forEach((x) => (x.hidden = !credit));
      el.querySelectorAll('.if-debit').forEach((x) => (x.hidden = credit));
      el.querySelectorAll('[data-card]').forEach((b) => b.classList.toggle('on', b.dataset.card === cardId));
      const nv = el.querySelector('[data-nv]'); if (nv) nv.textContent = n === 1 ? 'à vista' : `${n}x`;
      const v = F.parseMoney(f.amount.value); const h = el.querySelector('[data-inst-hint]');
      if (h) h.textContent = n > 1 && v > 0 ? `${n}x de ${F.brl(v / n)}` : '';
    };
    el.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => { credit = b.dataset.pay === 'credito'; sync(); }));
    el.querySelectorAll('[data-card]').forEach((b) => (b.onclick = () => { cardId = b.dataset.card; sync(); }));
    el.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { n = Math.min(48, Math.max(1, n + Number(b.dataset.n))); sync(); }));
    el.querySelector('[data-newcard]')?.addEventListener('click', () => { close(); cardForm(); });
    f.oninput = sync; sync();
    el.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-cat]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); f.category.value = b.dataset.cat; }));
    f.description.addEventListener('change', () => { if (!f.category.value && f.description.value) { const g = guessCategory(f.description.value, 'out'); if (g && g !== 'Outros') el.querySelector(`[data-cat="${CSS.escape(g)}"]`)?.click(); } });
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Excluir este gasto?', 'Excluir', true)) { remove('transactions', tx.id, tx.description); close(); changed(); toast('Gasto excluído'); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const amount = num(f, 'amount');
      if (!(amount > 0)) return toast('Digite o valor', 'warn');
      if (credit && !cardId) return toast('Cadastre seu cartão primeiro', 'warn');
      const desc = f.description.value.trim();
      const category = f.category.value || (desc ? guessCategory(desc, 'out') : 'Outros');
      const item = {
        ...(tx || {}), type: 'out', amount: F.round2(amount), date: f.date.value, category,
        description: desc || category, method: credit ? 'Cartão de crédito' : 'Débito / Pix',
        accountId: credit ? null : f.accountId.value, cardId: credit ? cardId : null,
        installments: credit ? n : 1, recurring: f.recurring.checked,
        createdAt: tx?.createdAt || new Date().toISOString(),
      };
      item.scope = F.txScope(item);
      upsert('transactions', item, `gasto ${F.brl(item.amount)} ${item.description}`);
      if (desc) learnRule(desc, category);
      state.profile.lastOut = { kind: credit ? 'credito' : 'debito', accountId: item.accountId || last.accountId, cardId: item.cardId || last.cardId };
      close(); changed(); toast(tx ? 'Gasto atualizado' : `${F.brl(item.amount)} em ${CAT_SHORT[category] || category} · ${credit ? 'crédito' : 'débito/Pix'}`);
    };
  });
}

export function invoiceAmountForm(card, key) {
  const inv = F.cardInvoices(card).find((i) => i.key === key) || { key, computed: 0, informed: null };
  openSheet('Valor da fatura', `<form>
    <p class="muted">Copie o valor da fatura de <b>${F.monthLabel(key, true)}</b> que aparece no app do Inter.</p>
    <input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${esc(money(inv.informed ?? ''))}" aria-label="Valor da fatura">
    <p class="muted small">Lançado aqui no app: ${F.brl(inv.computed || 0)}. O valor que você informar passa a valer para os cálculos.</p>
    <div class="row gap">${inv.informed != null ? '<button type="button" class="btn ghost" data-clear>Usar o calculado</button>' : ''}<button class="btn primary big">Salvar valor</button></div>
  </form>`, (el, close) => {
    const f = el.querySelector('form'); setTimeout(() => f.amount.focus(), 250);
    el.querySelector('[data-clear]')?.addEventListener('click', () => { delete card.invoiceAmounts[key]; audit('cards', `Fatura ${card.name} ${key}: volta ao calculado`); close(); changed(); });
    f.onsubmit = (e) => {
      e.preventDefault(); const v = num(f, 'amount'); if (!(v >= 0)) return toast('Digite o valor', 'warn');
      card.invoiceAmounts = card.invoiceAmounts || {}; card.invoiceAmounts[key] = F.round2(v);
      audit('cards', `Fatura ${card.name} ${key} informada: ${F.brl(v)}`); close(); changed(); toast('Fatura atualizada');
    };
  });
}

// ---------- Entrada ----------
export function incomeForm(tx, onSaved) {
  if (needAccount()) return;
  const accs = F.accountsOf('ALL');
  const t = tx || { date: F.today(), accountId: state.profile.lastIn?.accountId && byId('accounts', state.profile.lastIn.accountId) ? state.profile.lastIn.accountId : (F.accountsOf('PF')[0] || accs[0])?.id, category: 'Trabalhos de videomaker' };
  let accountId = t.accountId;
  const clients = [...new Set(state.transactions.filter((x) => x.type === 'in' && x.client).map((x) => x.client))];
  const body = `<form class="quick xform" autocomplete="off">
    <input class="amount in" name="amount" inputmode="decimal" placeholder="0,00" required value="${esc(money(t.amount))}" aria-label="Valor recebido">
    ${accs.length > 1 ? `<div><p class="field-l">Caiu em qual conta?</p><div class="pay-toggle acc">${accs.map((a) => `<button type="button" data-acc="${a.id}"><span>${a.scope === 'PJ' ? 'Empresa (PJ)' : 'Pessoal (PF)'}</span><small>${esc(a.name)}</small></button>`).join('')}</div></div>` : `<p class="muted small center">Vai para: <b>${esc(accs[0].name)}</b></p>`}
    <input name="client" list="clients" value="${esc(t.client || '')}" placeholder="De quem? (opcional)" aria-label="Cliente">
    <datalist id="clients">${clients.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <details class="opts"><summary>Mais opções</summary>
      <label>Data<input type="date" name="date" value="${esc(t.date)}" required></label>
      <label>Tipo de entrada<select name="category">${CATEGORIES_IN.map((c) => opt(c, c, t.category)).join('')}</select></label>
      <label>Descrição<input name="description" value="${esc(t.description || '')}" placeholder="Ex.: vídeo institucional"></label>
    </details>
    <div class="row gap sticky-save">${tx ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn in big">Salvar entrada</button></div>
  </form>`;
  openSheet(tx ? 'Editar entrada' : 'Recebi', body, (el, close) => {
    const f = el.querySelector('form');
    const sync = () => el.querySelectorAll('[data-acc]').forEach((b) => b.classList.toggle('on', b.dataset.acc === accountId));
    el.querySelectorAll('[data-acc]').forEach((b) => (b.onclick = () => { accountId = b.dataset.acc; sync(); })); sync();
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Excluir esta entrada?', 'Excluir', true)) { remove('transactions', tx.id, tx.description); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const amount = num(f, 'amount'); if (!(amount > 0)) return toast('Digite o valor', 'warn');
      const acc = byId('accounts', accountId) || accs[0];
      const item = { ...(tx || {}), type: 'in', amount: F.round2(amount), date: f.date.value, accountId: acc.id, category: f.category.value, client: f.client.value.trim(), origin: tx?.origin || 'Pix', description: f.description.value.trim() || f.client.value.trim() || 'Entrada', createdAt: tx?.createdAt || new Date().toISOString() };
      item.scope = F.txScope(item);
      upsert('transactions', item, `entrada ${F.brl(item.amount)} ${item.description}`);
      state.profile.lastIn = { accountId: item.accountId };
      close(); changed();
      toast(tx ? 'Entrada atualizada' : `+${F.brl(item.amount)} na conta ${acc.scope}. Saldo: ${F.brl(F.accountBalance(acc))}`);
      if (!tx) onSaved?.(item);
    };
  });
}

// ---------- Transferência entre minhas contas ----------
export function transferForm(tx) {
  if (state.accounts.length < 2) return toast('Cadastre pelo menos duas contas para transferir', 'warn');
  const t = tx || { date: F.today(), accountId: state.accounts.find((a) => a.scope === 'PJ')?.id, toAccountId: state.accounts.find((a) => a.scope === 'PF')?.id };
  openSheet(tx ? 'Editar transferência' : 'Transferência entre minhas contas', `<form class="quick">
    <label class="amount-label">Valor<input class="amount" name="amount" inputmode="decimal" required value="${esc(money(t.amount))}"></label>
    <div class="grid2"><label>De<select name="from">${accOpts(t.accountId)}</select></label><label>Para<select name="to">${accOpts(t.toAccountId)}</select></label></div>
    <label>Data<input type="date" name="date" value="${esc(t.date)}"></label>
    <label>Descrição<input name="description" value="${esc(t.description || '')}"></label>
    <p class="muted small" data-hint></p>
    <div class="row gap end">${tx ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary block">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    const hint = () => { const a = byId('accounts', f.from.value)?.scope, b = byId('accounts', f.to.value)?.scope; el.querySelector('[data-hint]').textContent = a === 'PJ' && b === 'PF' ? 'PJ → PF: será tratada como pró-labore/retirada. Entra como renda na visão pessoal e saída na visão da empresa, mas não altera o patrimônio consolidado.' : a === 'PF' && b === 'PJ' ? 'PF → PJ: aporte na empresa. Não conta como receita nem despesa no consolidado.' : 'Transferência interna: não conta como receita nem despesa.'; };
    f.from.onchange = f.to.onchange = hint; hint();
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Excluir esta transferência?', 'Excluir', true)) { remove('transactions', tx.id); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const amount = num(f, 'amount'); if (!(amount > 0)) return toast('Valor inválido', 'warn');
      if (f.from.value === f.to.value) return toast('Escolha contas diferentes', 'warn');
      const a = byId('accounts', f.from.value).scope, b = byId('accounts', f.to.value).scope;
      upsert('transactions', { ...(tx || {}), type: 'transfer', amount: F.round2(amount), accountId: f.from.value, toAccountId: f.to.value, date: f.date.value, description: f.description.value.trim() || (a === 'PJ' && b === 'PF' ? 'Pró-labore / retirada' : 'Transferência entre contas'), transferKind: a === 'PJ' && b === 'PF' ? 'retirada' : a === 'PF' && b === 'PJ' ? 'aporte' : 'interna', scope: a, createdAt: tx?.createdAt || new Date().toISOString() }, 'transferência');
      close(); changed(); toast('Transferência registrada');
    };
  });
}
export function editTransaction(t) {
  if (t.type === 'out') return expenseForm(t);
  if (t.type === 'in') return incomeForm(t);
  if (t.type === 'transfer') return transferForm(t);
  confirmBox(`Excluir o lançamento "${t.description || t.type}" de ${F.brl(t.amount)}?`, 'Excluir', true).then((ok) => { if (ok) { remove('transactions', t.id); changed(); } });
}

// ---------- Conta bancária ----------
export function accountForm(a) {
  const x = a || { bank: 'Banco Inter', scope: 'PF', initialDate: F.today() };
  if (!a?.id) {
    openSheet('Minha conta', `<form class="xform">
      <div><p class="field-l">Qual conta?</p><div class="pay-toggle"><button type="button" data-sc="PF"><span>Pessoal (PF)</span><small>Inter Pessoa Física</small></button><button type="button" data-sc="PJ"><span>Empresa (PJ)</span><small>Inter Empresas</small></button></div></div>
      <p class="field-l">Quanto tem nela agora?</p>
      <input class="amount in" name="initialBalance" inputmode="decimal" placeholder="0,00" required aria-label="Saldo atual">
      <p class="muted small">Copie o saldo que aparece no app do Inter. Daqui pra frente, o que você lançar atualiza o saldo sozinho.</p>
      <div class="row sticky-save"><button class="btn primary big">Salvar</button></div></form>`, (el, close) => {
      const f = el.querySelector('form'); let sc = x.scope || 'PF';
      const sync = () => el.querySelectorAll('[data-sc]').forEach((b) => b.classList.toggle('on', b.dataset.sc === sc));
      el.querySelectorAll('[data-sc]').forEach((b) => (b.onclick = () => { sc = b.dataset.sc; sync(); })); sync();
      f.onsubmit = (e) => {
        e.preventDefault(); const bal = num(f, 'initialBalance'); if (isNaN(bal)) return toast('Digite o saldo', 'warn');
        upsert('accounts', { name: sc === 'PJ' ? 'Inter Empresas' : 'Inter Pessoa Física', bank: 'Banco Inter', scope: sc, initialDate: F.today(), initialBalance: F.round2(bal) });
        close(); changed(); toast(`Conta ${sc} salva com ${F.brl(bal)}`);
      };
    });
    return;
  }
  openSheet(a?.id ? 'Editar conta' : 'Nova conta', `<form>
    <label>Nome<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: Inter PF"></label>
    <div class="grid2"><label>Banco<input name="bank" value="${esc(x.bank || '')}"></label>
    <label>Tipo<select name="scope">${opt('PF', 'Pessoa Física (pessoal)', x.scope)}${opt('PJ', 'Pessoa Jurídica (MEI)', x.scope)}</select></label></div>
    <div class="grid2"><label>Saldo em<input type="date" name="initialDate" value="${esc(x.initialDate)}"></label>
    <label>Saldo nessa data<input name="initialBalance" inputmode="decimal" required value="${esc(money(x.initialBalance))}" placeholder="0,00"></label></div>
    <p class="muted small">Informe o saldo que aparece no app do banco nessa data. Os lançamentos a partir dela atualizam o saldo automaticamente.</p>
    <div class="row gap end">${a?.id ? '<button type="button" class="btn danger ghost" data-del>Arquivar</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Arquivar esta conta? Os lançamentos ficam guardados.', 'Arquivar', true)) { upsert('accounts', { ...a, archived: true }); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const bal = num(f, 'initialBalance'); if (isNaN(bal)) return toast('Saldo inválido', 'warn');
      upsert('accounts', { ...(a || {}), isNew: undefined, name: f.name.value.trim(), bank: f.bank.value.trim(), scope: f.scope.value, initialDate: f.initialDate.value, initialBalance: F.round2(bal) });
      close(); changed(); toast('Conta salva');
    };
  });
}
export function adjustBalanceForm(a) {
  const cur = F.accountBalance(a);
  openSheet(`Conferir saldo — ${a.name}`, `<form><p>Saldo calculado pelo sistema: <b>${F.brl(cur)}</b></p>
    <label>Saldo real no app do banco hoje<input name="real" inputmode="decimal" required></label>
    <p class="muted small">Se houver diferença, o sistema registra um "Ajuste de saldo" (não conta como receita nem gasto). Se você registra seus gastos, vale investigar a diferença: normalmente é um gasto esquecido.</p>
    <button class="btn primary block">Ajustar</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); const real = F.parseMoney(e.target.real.value); if (isNaN(real)) return;
      const diff = F.round2(real - cur); if (!diff) { close(); return toast('Saldo já confere ✔'); }
      upsert('transactions', { type: 'adjust', amount: diff, accountId: a.id, date: F.today(), category: 'Ajuste de saldo', description: 'Ajuste de saldo', scope: a.scope, createdAt: new Date().toISOString() }, 'ajuste de saldo');
      close(); changed(); toast(`Ajuste de ${F.brl(diff)} registrado`);
    };
  });
}

// ---------- Conta fixa ----------
export function billForm(b) {
  const x = b || { frequency: 'mensal', dueDay: 10, scope: 'PF', active: true, category: 'Contas da casa', startMonth: F.monthKey() };
  openSheet(b ? 'Editar conta fixa' : 'Nova conta fixa', `<form>
    <label>Nome<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: Aluguel, Internet, DAS-MEI"></label>
    <div class="grid2"><label>Valor<input name="amount" inputmode="decimal" required value="${esc(money(x.amount))}"></label>
    <label>Dia do vencimento<input type="number" name="dueDay" min="1" max="31" value="${esc(x.dueDay)}"></label></div>
    <div class="grid2"><label>Frequência<select name="frequency">${['mensal', 'bimestral', 'trimestral', 'semestral', 'anual'].map((v) => opt(v, v, x.frequency)).join('')}</select></label>
    <label>A partir de<input type="month" name="startMonth" value="${esc(x.startMonth || F.monthKey())}"></label></div>
    <div class="grid2"><label>Categoria<select name="category">${CATEGORIES_OUT.map((c) => opt(c, c, x.category)).join('')}</select></label>
    <label>Paga por<select name="payWith">${opt('', 'Conta bancária', x.cardId ? 'card' : '')}${opt('card', 'Cartão de crédito', x.cardId ? 'card' : '')}</select></label></div>
    <div class="grid2"><label class="if-acc">Conta responsável<select name="accountId">${accOpts(x.accountId)}</select></label>
    <label class="if-card">Cartão<select name="cardId">${cardOpts(x.cardId)}</select></label>
    <label>Termina em (opcional)<input type="month" name="endMonth" value="${esc(x.endMonth || '')}"></label></div>
    <label class="switch"><input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}> Ativa</label>
    <div class="row gap end">${b ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    const sync = () => { const card = f.payWith.value === 'card'; el.querySelector('.if-card').hidden = !card; el.querySelector('.if-acc').hidden = card; };
    f.payWith.onchange = sync; sync();
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox(`Excluir "${b.name}"? Os pagamentos já registrados continuam no histórico.`, 'Excluir', true)) { remove('bills', b.id); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const card = f.payWith.value === 'card';
      const accountId = card ? null : f.accountId.value; const cardId = card ? f.cardId.value : null;
      const scope = card ? byId('cards', cardId)?.scope : byId('accounts', accountId)?.scope;
      upsert('bills', { ...(b || {}), paid: b?.paid || {}, name: f.name.value.trim(), amount: F.round2(num(f, 'amount')), dueDay: parseInt(f.dueDay.value) || 1, frequency: f.frequency.value, startMonth: f.startMonth.value, endMonth: f.endMonth.value || null, category: f.category.value, accountId, cardId, scope: scope || 'PF', active: f.active.checked });
      close(); changed(); toast('Conta fixa salva');
    };
  });
}
export function payBill(b, mk) {
  if (b.paid?.[mk]) {
    return confirmBox(`Desmarcar "${b.name}" como paga em ${F.monthLabel(mk)}? O lançamento do pagamento será excluído.`, 'Desmarcar').then((ok) => { if (!ok) return; remove('transactions', b.paid[mk]); delete b.paid[mk]; changed(); });
  }
  openSheet(`Pagar ${b.name}`, `<form><div class="grid2"><label>Valor pago<input name="amount" inputmode="decimal" value="${esc(money(b.amount))}"></label><label>Data<input type="date" name="date" value="${F.today()}"></label></div>
    ${b.cardId ? '<p class="muted small">Esta conta é cobrada no cartão: o pagamento vira uma compra na fatura.</p>' : `<label>Conta<select name="accountId">${accOpts(b.accountId)}</select></label>`}
    <button class="btn primary block">Marcar como paga</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); const f = e.target;
      const t = { id: uid(), type: 'out', amount: F.round2(num(f, 'amount')), date: f.date.value, category: b.category, description: b.name, billId: b.id, recurring: true, method: b.cardId ? 'Cartão de crédito' : 'Boleto', accountId: b.cardId ? null : f.accountId.value, cardId: b.cardId || null, installments: 1, createdAt: new Date().toISOString() };
      t.scope = F.txScope(t);
      state.transactions.push(t); b.paid = b.paid || {}; b.paid[mk] = t.id;
      audit('bills', `Pago: ${b.name} (${F.monthLabel(mk)}) ${F.brl(t.amount)}`);
      close(); changed(); toast(`${b.name} marcada como paga`);
    };
  });
}

// ---------- Cartões ----------
export function cardForm(c) {
  const x = c || { scope: 'PF', closingDay: 1, dueDay: 10 };
  openSheet(c ? 'Editar cartão' : 'Novo cartão', `<form>
    <label>Nome<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: Inter Mastercard"></label>
    <div class="grid2"><label>Tipo<select name="scope">${opt('PF', 'Pessoal', x.scope)}${opt('PJ', 'Empresa', x.scope)}</select></label>
    <label>Limite total<input name="limit" inputmode="decimal" value="${esc(money(x.limit))}"></label></div>
    <div class="grid2"><label>Dia de fechamento<input type="number" min="1" max="31" name="closingDay" value="${esc(x.closingDay)}"></label>
    <label>Dia de vencimento<input type="number" min="1" max="31" name="dueDay" value="${esc(x.dueDay)}"></label></div>
    <label>Conta que paga a fatura<select name="accountId">${accOpts(x.accountId)}</select></label>
    <div class="row gap end">${c ? '<button type="button" class="btn danger ghost" data-del>Arquivar</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Arquivar este cartão?', 'Arquivar', true)) { upsert('cards', { ...c, archived: true }); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      upsert('cards', { ...(c || {}), paidInvoices: c?.paidInvoices || {}, name: f.name.value.trim(), scope: f.scope.value, limit: F.round2(num(f, 'limit') || 0), closingDay: parseInt(f.closingDay.value), dueDay: parseInt(f.dueDay.value), accountId: f.accountId.value });
      close(); changed(); toast('Cartão salvo');
    };
  });
}
export function payInvoice(card, inv) {
  if (inv.paid) return confirmBox('Desmarcar esta fatura como paga? O lançamento de pagamento será excluído.', 'Desmarcar').then((ok) => { if (!ok) return; const id = card.paidInvoices[inv.key]; if (typeof id === 'string') remove('transactions', id); delete card.paidInvoices[inv.key]; changed(); });
  openSheet(`Pagar fatura ${F.monthLabel(inv.key)}`, `<form><p>Total da fatura: <b>${F.brl(inv.total)}</b></p>
    <div class="grid2"><label>Valor pago<input name="amount" inputmode="decimal" value="${money(inv.total)}"></label><label>Data<input type="date" name="date" value="${F.today()}"></label></div>
    <label>Pago com a conta<select name="accountId">${accOpts(card.accountId)}</select></label>
    <p class="muted small">O pagamento da fatura sai da conta, mas não conta de novo como gasto — os gastos já foram registrados nas compras.</p>
    <button class="btn primary block">Confirmar pagamento</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); const f = e.target;
      const t = { id: uid(), type: 'card_payment', amount: F.round2(num(f, 'amount')), accountId: f.accountId.value, cardId: card.id, invoice: inv.key, date: f.date.value, description: `Fatura ${card.name} ${F.monthLabel(inv.key)}`, category: 'Pagamento de fatura', createdAt: new Date().toISOString() };
      state.transactions.push(t); card.paidInvoices = card.paidInvoices || {}; card.paidInvoices[inv.key] = t.id;
      audit('cards', `Fatura paga: ${card.name} ${inv.key} ${F.brl(t.amount)}`);
      close(); changed(); toast('Fatura paga');
    };
  });
}

// ---------- Investimentos ----------
const kindOpts = (sel) => Object.entries(KINDS).map(([k, v]) => opt(k, v.label, sel)).join('');
export function investmentForm(inv) {
  const x = inv || { scope: 'PF', kind: 'cdb_diaria', purpose: 'reserva', rateType: 'cdi', liquidity: 'diaria' };
  openSheet(inv ? 'Editar investimento' : 'Cadastrar investimento que já tenho', `<form>
    <label>Nome<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: CDB Liquidez Diária Inter"></label>
    <div class="grid2"><label>Tipo<select name="kind">${kindOpts(x.kind)}</select></label>
    <label>Titular<select name="scope">${opt('PF', 'Pessoal (CPF)', x.scope)}${opt('PJ', 'Empresa (CNPJ)', x.scope)}</select></label></div>
    <div class="grid2"><label>Valor atual<input name="balance" inputmode="decimal" required value="${esc(money(x.balance))}"></label>
    <label>Finalidade<select name="purpose">${opt('reserva', 'Reserva de emergência', x.purpose)}${opt('meta', 'Meta específica', x.purpose)}${opt('longo', 'Longo prazo', x.purpose)}</select></label></div>
    <div class="grid2"><label>Indexador<select name="rateType">${opt('cdi', '% do CDI', x.rateType)}${opt('pre', 'Prefixado (% a.a.)', x.rateType)}${opt('ipca', 'IPCA + % a.a.', x.rateType)}</select></label>
    <label>Taxa<input name="rate" inputmode="decimal" value="${esc(money(x.rate))}" placeholder="Ex.: 100"></label></div>
    <div class="grid2"><label>Liquidez<select name="liquidity">${opt('diaria', 'Diária', x.liquidity)}${opt('carencia', 'Após carência', x.liquidity)}${opt('vencimento', 'No vencimento', x.liquidity)}</select></label>
    <label>Vencimento<input type="date" name="maturity" value="${esc(x.maturity || '')}"></label></div>
    <label>Aplicado em (opcional — para avisar sobre IOF nos primeiros 30 dias)<input type="date" name="appliedAt" value="${esc(x.appliedAt || '')}"></label>
    <p class="muted small">Copie do app do Inter: o valor atual e a taxa (ex.: "100% do CDI" → indexador "% do CDI" e taxa 100). Na poupança, deixe a taxa em branco.</p>
    <label>Meta vinculada<select name="goalId">${opt('', 'Nenhuma', x.goalId)}${state.goals.map((g) => opt(g.id, g.name, x.goalId)).join('')}</select></label>
    <div class="row gap end">${inv ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox('Excluir este investimento do sistema? (Não afeta seu banco.)', 'Excluir', true)) { remove('investments', inv.id); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const balance = F.round2(num(f, 'balance'));
      const item = { ...(inv || { history: [] }), name: f.name.value.trim(), kind: f.kind.value, scope: f.scope.value, balance, purpose: f.purpose.value, rateType: f.rateType.value, rate: num(f, 'rate') || null, liquidity: f.kind.value === 'poupanca' ? 'diaria' : f.liquidity.value, maturity: f.maturity.value || null, appliedAt: f.appliedAt.value || null, goalId: f.goalId.value || null, updatedAt: F.today() };
      item.history = [...(item.history || []), { date: F.today(), balance, note: inv ? 'edição' : 'cadastro' }];
      upsert('investments', item);
      if (item.goalId) { const g = byId('goals', item.goalId); if (g) { g.investmentIds = [...new Set([...(g.investmentIds || []), item.id])]; } }
      close(); changed(); toast('Investimento salvo');
    };
  });
}
export function investMove(inv, kind) {
  const label = { aplicar: 'Registrar aplicação', resgatar: 'Registrar resgate', atualizar: 'Atualizar saldo (rendimentos)' }[kind];
  openSheet(`${label} — ${inv.name}`, `<form>
    <label>${kind === 'atualizar' ? 'Saldo atual mostrado no app' : 'Valor'}<input name="amount" inputmode="decimal" required></label>
    ${kind !== 'atualizar' ? `<div class="grid2"><label>Conta<select name="accountId">${accOpts('', inv.scope)}</select></label><label>Data<input type="date" name="date" value="${F.today()}"></label></div>` : ''}
    <p class="muted small">${kind === 'aplicar' ? 'Registre aqui depois de aplicar no app do Inter. O sistema nunca aplica por você.' : kind === 'resgatar' ? 'Registre depois de resgatar no app do banco.' : 'A diferença em relação ao saldo anterior é registrada como rendimento.'}</p>
    <button class="btn primary block">Salvar</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); const f = e.target; const v = F.round2(num(f, 'amount')); if (!(v >= 0)) return;
      if (kind === 'atualizar') { const diff = F.round2(v - inv.balance); inv.history = [...(inv.history || []), { date: F.today(), balance: v, note: `rendimento ${F.brl(diff)}` }]; inv.balance = v; inv.updatedAt = F.today(); audit('investments', `Saldo atualizado: ${inv.name} ${F.brl(v)}`); }
      else {
        state.transactions.push({ id: uid(), type: kind === 'aplicar' ? 'invest' : 'redeem', amount: v, accountId: f.accountId.value, investmentId: inv.id, date: f.date.value, description: `${kind === 'aplicar' ? 'Aplicação' : 'Resgate'} ${inv.name}`, category: 'Investimentos', createdAt: new Date().toISOString() });
        inv.balance = F.round2(inv.balance + (kind === 'aplicar' ? v : -v));
        inv.history = [...(inv.history || []), { date: f.date.value, balance: inv.balance, note: `${kind} ${F.brl(v)}` }];
        audit('investments', `${kind === 'aplicar' ? 'Aplicação' : 'Resgate'}: ${inv.name} ${F.brl(v)}`);
      }
      close(); changed(); toast('Registrado');
    };
  });
}

// ---------- Ofertas do Inter (preenchidas pelo usuário a partir do app) ----------
export function offerForm(o) {
  const x = o || { kind: 'cdb_diaria', rateType: 'cdi', liquidity: 'diaria', pf: true, pj: false, verifiedAt: F.today() };
  openSheet(o ? 'Editar oferta' : 'Cadastrar oferta vista no app do Inter', `<form>
    <p class="muted small">Copie exatamente o que aparece no app/site do Inter. Taxas mudam com frequência; a data da consulta fica registrada.</p>
    <label>Nome do produto<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: CDB Inter Liquidez Diária"></label>
    <div class="grid2"><label>Tipo<select name="kind">${kindOpts(x.kind)}</select></label>
    <label>Indexador<select name="rateType">${opt('cdi', '% do CDI', x.rateType)}${opt('pre', 'Prefixado % a.a.', x.rateType)}${opt('ipca', 'IPCA + % a.a.', x.rateType)}</select></label></div>
    <div class="grid2"><label>Taxa<input name="rate" inputmode="decimal" required value="${esc(money(x.rate))}"></label>
    <label>Aplicação mínima<input name="minimum" inputmode="decimal" value="${esc(money(x.minimum))}"></label></div>
    <div class="grid2"><label>Liquidez<select name="liquidity">${opt('diaria', 'Diária', x.liquidity)}${opt('carencia', 'Após carência', x.liquidity)}${opt('vencimento', 'Só no vencimento', x.liquidity)}</select></label>
    <label>Carência (dias)<input type="number" name="graceDays" value="${esc(x.graceDays || '')}"></label></div>
    <div class="grid2"><label>Vencimento<input type="date" name="maturity" value="${esc(x.maturity || '')}"></label>
    <label>Consultado em<input type="date" name="verifiedAt" value="${esc(x.verifiedAt)}"></label></div>
    <div class="row gap"><label class="switch"><input type="checkbox" name="pf" ${x.pf !== false ? 'checked' : ''}> Disponível na conta PF</label><label class="switch"><input type="checkbox" name="pj" ${x.pj ? 'checked' : ''}> Disponível na conta PJ</label></div>
    <div class="row gap end">${o ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    el.querySelector('[data-del]')?.addEventListener('click', () => { remove('offers', o.id); close(); changed(); });
    f.onsubmit = (e) => {
      e.preventDefault();
      upsert('offers', { ...(o || {}), name: f.name.value.trim(), kind: f.kind.value, rateType: f.rateType.value, rate: num(f, 'rate'), minimum: num(f, 'minimum') || 0, liquidity: f.liquidity.value, graceDays: parseInt(f.graceDays.value) || null, maturity: f.maturity.value || null, verifiedAt: f.verifiedAt.value, pf: f.pf.checked, pj: f.pj.checked });
      close(); changed(); toast('Oferta salva');
    };
  });
}

// ---------- Metas ----------
export function goalForm(g) {
  const x = g || { kind: 'acumular', deadline: '2027-12-31', scope: 'PF', active: true };
  openSheet(g ? 'Editar meta' : 'Nova meta', `<form>
    <label>Nome da meta<input name="name" required value="${esc(x.name || '')}" placeholder="Ex.: Juntar para câmera nova"></label>
    <div class="grid2"><label>Tipo<select name="kind">
      ${opt('acumular', 'Acumular uma quantia', x.kind)}${opt('reserva', 'Completar a reserva de emergência', x.kind)}${opt('patrimonio', 'Atingir patrimônio total', x.kind)}${opt('aporte', 'Investir todo mês', x.kind)}${opt('reduzir', 'Reduzir gasto de uma categoria', x.kind)}</select></label>
    <label>Prazo<input type="date" name="deadline" value="${esc(x.deadline)}"></label></div>
    <div class="grid2"><label data-l-target>Valor alvo<input name="target" inputmode="decimal" value="${esc(money(x.target))}"></label>
    <label class="if-acc">Já tenho guardado (fora dos investimentos vinculados)<input name="manualCurrent" inputmode="decimal" value="${esc(money(x.manualCurrent))}"></label></div>
    <label class="if-red">Categoria<select name="category">${CATEGORIES_OUT.map((c) => opt(c, c, x.category)).join('')}</select></label>
    <p class="muted small" data-help></p>
    <div class="row gap end">${g ? '<button type="button" class="btn danger ghost" data-del>Excluir</button>' : ''}<button class="btn primary">Salvar</button></div></form>`, (el, close) => {
    const f = el.querySelector('form');
    const sync = () => {
      const k = f.kind.value;
      el.querySelector('.if-acc').hidden = k !== 'acumular';
      el.querySelector('.if-red').hidden = k !== 'reduzir';
      el.querySelector('[data-l-target]').firstChild.textContent = k === 'aporte' ? 'Aporte mensal desejado' : k === 'reduzir' ? 'Gasto mensal máximo' : k === 'reserva' ? 'Valor alvo (vazio = calcular automaticamente)' : 'Valor alvo';
      el.querySelector('[data-help]').textContent = { reserva: 'O progresso usa os investimentos marcados como "Reserva de emergência".', patrimonio: 'O progresso usa seu patrimônio total (contas + investimentos − dívidas de cartão).', aporte: 'O progresso compara quanto você aplicou em cada mês com o valor desejado.', reduzir: 'O progresso compara o gasto do mês nessa categoria com o limite (também vira orçamento).', acumular: 'Vincule investimentos a esta meta no cadastro do investimento.' }[k];
    };
    f.kind.onchange = sync; sync();
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmBox(`Excluir a meta "${g.name}"?`, 'Excluir', true)) { remove('goals', g.id); close(); changed(); } });
    f.onsubmit = (e) => {
      e.preventDefault();
      const item = { ...(g || { investmentIds: [], createdAt: F.today(), startValue: null }), name: f.name.value.trim(), kind: f.kind.value, deadline: f.deadline.value, target: num(f, 'target') || null, manualCurrent: num(f, 'manualCurrent') || 0, category: f.kind.value === 'reduzir' ? f.category.value : null, scope: 'PF', active: true };
      if (item.kind === 'reduzir' && item.target) state.budgets[item.category] = item.target;
      upsert('goals', item); close(); changed(); toast('Meta salva');
    };
  });
}
