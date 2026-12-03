// Inicialização, tela de bloqueio, navegação e ações.
import * as C from './core.js';
import * as F from './finance.js';
import * as I from './invest.js';
import * as V from './views.js';
import * as Fm from './forms.js';
import * as Imp from './importer.js';
import { $, $$, esc, toast, openSheet, closeAllSheets, confirmBox, promptPassword, download, shareOrDownload, destroyCharts } from './ui.js';
import { buildDemo } from './demo.js';
import * as H from './hud.js';
import * as S from './simple.js';

const ui = V.ui;
const ROUTES = {
  '': ['Início', S.home], gastos: ['Gastos', S.gastos], cartao: ['Cartão de crédito', S.cartao], invest: ['Investimentos', S.invest], painel: ['Painel completo', V.dashboard], checkup: ['Meu dinheiro hoje', V.checkup], lancamentos: ['Lançamentos', V.lancamentos], entradas: ['Entradas e clientes', V.entradas], contas: ['Contas fixas', V.contas],
  cartoes: ['Cartões', V.cartoes], analise: ['Análise', V.analise], investir: ['Ofertas e comparador', V.investir], reserva: ['Reserva', V.reserva],
  dividir: ['Minhas porcentagens', V.dividir], metas: ['Metas 2027', V.metas], relatorios: ['Relatórios', V.relatorios], bancos: ['Conectar meus bancos', V.bancos],
  ajustes: ['Ajustes', V.ajustes], inicio: ['Cadastro inicial', () => V.inicio(ui.wizStep || 0)],
};
const MENU = [['#', 'Principal'], ['', 'home', 'Início'], ['gastos', 'list', 'Gastos'], ['cartao', 'card', 'Cartão de crédito'], ['invest', 'trend', 'Investimentos'],
  ['#', 'Organizar'], ['dividir', 'split', 'Minhas porcentagens'], ['checkup', 'scan', 'Saldos das contas'], ['entradas', 'briefcase', 'Entradas e clientes'], ['contas', 'calendar', 'Contas fixas'], ['reserva', 'shield', 'Reserva de emergência'], ['metas', 'target', 'Metas até dez/2027'],
  ['#', 'Avançado'], ['painel', 'spark', 'Painel completo'], ['analise', 'spark', 'Análise inteligente'], ['investir', 'trend', 'Ofertas e comparador'], ['lancamentos', 'list', 'Todos os lançamentos'], ['relatorios', 'file', 'Relatórios'], ['bancos', 'bank', 'Importar extrato'], ['ajustes', 'gear', 'Ajustes']];

// ---------- Bloqueio ----------
async function showLock() {
  destroyCharts(); closeAllSheets(); H.stopAll();
  document.body.classList.add('locked');
  const exists = await C.vaultExists('real');
  $('#app').innerHTML = `<main class="lock">
    <div class="lock-card">${H.core({ size: 170, mood: 'idle' })}<span class="tag">Sistema financeiro · PF + PJ</span><h1>Meu Gestor Financeiro</h1>
    ${exists ? `<form id="unlock"><label>Senha<input type="password" name="pw" autocomplete="current-password" required autofocus></label><button class="btn primary block">Entrar</button><p class="err" hidden></p></form>`
    : `<form id="create"><p>Crie uma senha para proteger seus dados. Eles ficam <b>criptografados somente neste aparelho</b>.</p>
      <label>Nova senha (mínimo 8 caracteres)<input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>
      <label>Repita a senha<input type="password" name="pw2" minlength="8" autocomplete="new-password" required></label>
      <p class="muted small">⚠️ Não existe "esqueci a senha": sem ela os dados não podem ser abertos. Anote em local seguro e faça backups.</p>
      <button class="btn primary block">Criar meu cofre</button><p class="err" hidden></p></form>`}
    <button class="btn ghost block" id="demo">Explorar com dados de demonstração</button>
    <p class="muted small">A demonstração usa dados fictícios, separados dos seus dados reais.</p></div></main>`;
  H.mount($('#app'), { animate: false });
  const err = (m) => { const e = $('.err'); e.textContent = m; e.hidden = false; };
  $('#unlock')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Abrindo…';
    try { await C.unlockVault(e.target.pw.value, 'real'); H.boot(); start(); } catch { err('Senha incorreta.'); b.disabled = false; b.textContent = 'Entrar'; }
  });
  $('#create')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    if (f.pw.value !== f.pw2.value) return err('As senhas não conferem.');
    await C.createVault(f.pw.value, 'real'); C.audit('segurança', 'Cofre criado'); location.hash = '#/'; start();
  });
  $('#demo').onclick = async () => {
    const DEMO_PW = 'demonstracao-dados-ficticios';
    if (await C.vaultExists('demo')) await C.deleteVault('demo');
    await C.createVault(DEMO_PW, 'demo');
    buildDemo(C.state); await C.persist();
    location.hash = '#/'; H.boot(); start();
  };
}

// ---------- Auto-bloqueio ----------
let lastActive = Date.now(), hiddenAt = null;
const lockMs = () => (C.state?.profile.autoLockMin || 5) * 60000;
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => (lastActive = Date.now()), { passive: true }));
setInterval(() => { if (C.state && Date.now() - lastActive > lockMs()) doLock(); }, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); C.persist(); }
  else if (hiddenAt && C.state && Date.now() - hiddenAt > lockMs()) doLock();
});
async function doLock() { await C.persist(); C.lock(); showLock(); }

// ---------- Shell ----------
function start() {
  document.body.classList.remove('locked');
  F.updateSnapshot(); C.save();
  $('#app').innerHTML = `
  ${C.isDemo() ? '<div class="demo-banner">MODO DEMONSTRAÇÃO — dados fictícios, não são seus</div>' : ''}
  <header class="top"><button class="icon-btn" data-act="menu" aria-label="Menu">${H.icon('menu')}</button><h1 id="title"></h1><button class="icon-btn" data-act="lock" aria-label="Bloquear">${H.icon('lock')}</button></header>
  <nav class="side" id="side"><div class="brand">${H.core({ size: 34, mood: "idle" })}<div><b>Meu Gestor</b><small>Financeiro · PF + PJ</small></div></div>${MENU.map(([r, i, l]) => r === '#' ? `<div class="nav-group">${i}</div>` : `<a href="#/${r}" data-r="${r}">${H.icon(i)}${l}</a>`).join('')}</nav>
  <main id="view" class="view"></main>
  <nav class="tabbar"><a href="#/" data-r="">${H.icon('home')}Início</a><a href="#/gastos" data-r="gastos">${H.icon('list')}Gastos</a><button class="fab" data-act="new-out" aria-label="Lançar gasto">${H.icon('plus')}</button><a href="#/cartao" data-r="cartao">${H.icon('card')}Cartão</a><a href="#/invest" data-r="invest">${H.icon('trend')}Investir</a></nav>`;
  render();
}
function route() { return location.hash.replace(/^#\/?/, '').split('?')[0]; }
function render() {
  if (!C.state) return;
  const r = route(); const [title, view] = ROUTES[r] || ROUTES[''];
  destroyCharts(); V.mounts.length = 0;
  $('#title').textContent = title;
  const y = window.scrollY;
  try { $('#view').innerHTML = view(); }
  catch (e) { console.error(e); $('#view').innerHTML = `<section class="card"><p class="neg">Erro ao montar a tela: ${esc(e.message)}</p></section>`; }
  $$('[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === r));
  document.body.classList.remove('menu-open');
  V.mounts.forEach((m) => { try { m(); } catch (e) { console.error(e); } });
  try { H.mount($('#view'), { animate: !render.keepScroll }); } catch (e) { console.error(e); }
  if (render.keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  render.keepScroll = false;
}
const rerender = () => { render.keepScroll = true; render(); };
window.addEventListener('hashchange', () => { closeAllSheets(); render(); });
window.addEventListener('data-changed', rerender);

// ---------- Ações (cliques) ----------
const find = (col, id) => C.state[col].find((x) => x.id === id);
const actions = {
  menu: () => document.body.classList.toggle('menu-open'),
  lock: doLock,
  'core-tap': () => {
    const ms = ui.coreMetrics; if (!ms) return;
    ui.coreIdx = ((ui.coreIdx || 0) + 1) % ms.length; const m = ms[ui.coreIdx];
    document.querySelectorAll('.hud-dots i').forEach((d, i) => d.classList.toggle('on', i === ui.coreIdx));
    $('#core-k').textContent = m.k; $('#core-v').textContent = m.v; $('#core-s').textContent = m.s;
    H.rollOne($('#core-v'));
    navigator.vibrate?.(8);
  },
  speak: () => {
    const nw = F.netWorth('ALL'), av = F.availability(), h = H.health();
    const tip = ui.topTip || '';
    if (!H.speakSummary({ name: (C.state.profile.name || '').split(' ')[0], netWorth: nw.total, freeToSpend: av.freeToSpend, freeToInvest: av.freeToInvest, h, tip })) toast('Seu navegador não tem leitura em voz alta', 'warn');
  },
  fab: () => openSheet('Adicionar', `<div class="fab-menu"><button class="btn out big" data-act="new-out">− Saída / gasto</button><button class="btn in big" data-act="new-in">+ Entrada</button><button class="btn big" data-act="new-transfer">⇄ Transferência entre contas</button></div>`),
  'new-out': () => { closeAllSheets(); Fm.expenseForm(); },
  'new-out-card': (d) => { C.state.profile.lastOut = { ...(C.state.profile.lastOut || {}), kind: 'credito', cardId: d.id }; Fm.expenseForm(); },
  'new-in': () => { closeAllSheets(); Fm.incomeForm(null, (t) => offerDivide(t)); },
  'new-transfer': () => { closeAllSheets(); Fm.transferForm(); },
  'edit-tx': (d) => { const t = find('transactions', d.id); if (t) Fm.editTransaction(t); },
  scope: (d) => { ui.scope = d.v; rerender(); },
  month: (d) => { ui.month = F.addMonths(ui.month, Number(d.v)); rerender(); },
  period: (d) => { ui.period = d.v; rerender(); },
  'new-bill': () => Fm.billForm(), 'edit-bill': (d) => Fm.billForm(find('bills', d.id)),
  'pay-bill': (d) => Fm.payBill(find('bills', d.id), d.mk),
  'new-card': () => Fm.cardForm(), 'edit-card': (d) => Fm.cardForm(find('cards', d.id)),
  'pay-invoice': (d) => { const c = find('cards', d.id); Fm.payInvoice(c, F.cardInvoices(c).find((i) => i.key === d.key)); },
  'invoice-detail': (d) => { const c = find('cards', d.id); openSheet(`Fatura ${F.monthLabel(d.key, true)}`, V.invoiceDetail(c, d.key)); },
  'new-account': () => Fm.accountForm(), 'edit-account': (d) => Fm.accountForm(find('accounts', d.id)),
  'adjust-balance': (d) => Fm.adjustBalanceForm(find('accounts', d.id)),
  'quick-account': (d) => Fm.accountForm({ name: d.v === 'PF' ? 'Inter Pessoa Física' : 'Inter Empresas', bank: 'Banco Inter', scope: d.v, initialDate: F.today(), isNew: true }),
  'new-investment': () => Fm.investmentForm(), 'edit-investment': (d) => Fm.investmentForm(find('investments', d.id)),
  'inv-move': (d) => Fm.investMove(find('investments', d.id), d.v),
  'new-offer': () => Fm.offerForm(), 'edit-offer': (d) => Fm.offerForm(find('offers', d.id)),
  'new-goal': () => Fm.goalForm(), 'edit-goal': (d) => Fm.goalForm(find('goals', d.id)),
  'quick-goal-reserve': () => { C.upsert('goals', { name: 'Completar minha reserva de emergência', kind: 'reserva', deadline: '2027-12-31', scope: 'PF', active: true, investmentIds: [] }); Fm.changed(); },
  'gasto-tab': (d) => { ui.gastoTab = d.v; rerender(); },
  'pick-card': (d) => { ui.cardId = d.v; rerender(); },
  'invoice-amount': (d) => Fm.invoiceAmountForm(find('cards', d.id), d.key),
  'dash-chart': (d) => { ui.dashChart = d.v; rerender(); },
  'split-add': () => { ui.splitDraft = readSplitDraft(); ui.splitDraft.push({ name: '', kind: 'outro', pct: 5 }); rerender(); },
  'split-del': (d) => { ui.splitDraft = readSplitDraft(); ui.splitDraft.splice(Number(d.v), 1); rerender(); },
  'goto-offers': () => { ui.investTab = 'ofertas'; location.hash = '#/investir'; },
  'invest-tab': (d) => { ui.investTab = d.v; rerender(); },
  'ask-mode': (d) => { ui.ask = { ...(ui.ask || { scope: 'PF' }), mode: d.v }; rerender(); },
  'save-plan': () => { const p = ui.lastPlan; if (!p) return; C.state.plans.unshift({ date: F.today(), amount: p.amount, scope: p.scope, steps: p.steps.map((s) => ({ label: s.label, value: s.value })) }); C.audit('plans', `Proposta salva ${F.brl(p.amount)}`); toast('Proposta salva'); rerender(); },
  'divide-tx': (d) => { const t = find('transactions', d.id); ui.divPlan = I.distribute({ amount: Number(t.amount), scope: F.txScope(t), mode: 'income', alreadyRegistered: true }); ui.lastPlan = ui.divPlan; rerender(); },
  'cmp-days': (d) => { readCompare(); ui.compare.days = Number(d.v); rerender(); },
  'cmp-add': () => { readCompare(); ui.compare.items.push({ name: 'Novo produto', kind: 'cdb_prazo', rateType: 'cdi', rate: 100 }); rerender(); },
  'cmp-del': (d) => { readCompare(); ui.compare.items.splice(Number(d.v), 1); rerender(); },
  'cmp-offers': () => { readCompare(); ui.compare.items = C.state.offers.map((o) => ({ name: o.name, kind: o.kind, rateType: o.rateType, rate: o.rate })); rerender(); },
  'conn-info': (d) => connInfo(d.v),
  'import-cancel': () => { ui.importPreview = null; rerender(); },
  'import-commit': () => {
    const imp = ui.importPreview; const n = Imp.commit(imp.rows, imp.target, imp.fileName);
    if (imp.balance != null && imp.target.kind === 'account') {
      const acc = find('accounts', imp.target.id); const calc = F.accountBalance(acc);
      if (Math.abs(calc - imp.balance) > 0.01) toast(`Importado. Atenção: saldo calculado ${F.brl(calc)} ≠ saldo do extrato ${F.brl(imp.balance)}. Use "Conferir saldo" em Ajustes.`, 'warn');
    }
    C.audit('import', `Importados ${n} lançamentos de ${imp.fileName}`); ui.importPreview = null; Fm.changed(); toast(`${n} lançamentos importados`);
  },
  print: () => window.print(),
  'export-report-html': () => {
    const html = `<!doctype html><meta charset="utf-8"><title>Relatório ${ui.month}</title><style>body{font:14px system-ui;max-width:860px;margin:24px auto;padding:0 16px;color:#111}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left}.kpis{display:flex;flex-wrap:wrap;gap:8px}.kpi{border:1px solid #ddd;border-radius:8px;padding:8px;min-width:150px;display:flex;flex-direction:column}.muted{color:#666}.neg{color:#b42318}.pos{color:#067647}ul.insights{list-style:none;padding:0}</style>${$('#report').innerHTML}`;
    shareOrDownload(`relatorio-${ui.month}.html`, html, 'text/html');
  },
  'export-month-csv': () => shareOrDownload(`lancamentos-${ui.month}.csv`, toCSV(C.state.transactions.filter((t) => F.monthKey(t.date) === ui.month)), 'text/csv'),
  'export-all-csv': () => shareOrDownload('lancamentos-todos.csv', toCSV(C.state.transactions), 'text/csv'),
  backup: async () => {
    const pw = await promptPassword('Senha do backup', 'Escolha uma senha para criptografar o arquivo (pode ser a mesma do app). Ela será pedida para restaurar.');
    if (!pw) return;
    const content = await C.exportBackup(pw);
    C.state.profile.lastBackup = new Date().toISOString(); C.audit('backup', 'Backup exportado');
    await shareOrDownload(`gestor-financeiro-backup-${F.today()}.gfin`, content, 'application/json'); rerender();
  },
  'change-password': () => openSheet('Alterar senha', `<form><label>Senha atual<input type="password" name="old" required></label><label>Nova senha<input type="password" name="pw" minlength="8" required></label><label>Repita<input type="password" name="pw2" minlength="8" required></label><button class="btn primary block">Alterar</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; if (f.pw.value !== f.pw2.value) return toast('As senhas não conferem', 'warn'); try { await C.changePassword(f.old.value, f.pw.value); close(); toast('Senha alterada'); } catch { toast('Senha atual incorreta', 'warn'); } };
  }),
  'exit-demo': async () => { await C.deleteVault('demo'); C.lock(); location.hash = '#/'; showLock(); },
  wipe: () => openSheet('Apagar todos os dados', `<form><p class="neg">Isto apaga <b>definitivamente</b> todos os dados deste aparelho. Faça um backup antes.</p><label>Digite APAGAR para confirmar<input name="c" required></label><button class="btn danger block">Apagar tudo</button></form>`, (el, close) => {
    el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (e.target.c.value.trim().toUpperCase() !== 'APAGAR') return toast('Confirmação incorreta', 'warn'); const demo = C.isDemo(); await C.deleteVault(demo ? 'demo' : 'real'); C.lock(); close(); showLock(); };
  }),
  wiz: (d) => { ui.wizStep = Number(d.v); rerender(); },
  'skip-to-checkup': () => { C.state.setupDone = true; C.audit('profile', 'Cadastro inicial adiado: começou por Meu dinheiro hoje'); Fm.changed(); location.hash = '#/checkup'; },
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a || !C.state) return;
  const fn = actions[a.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(a.dataset, a);
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.actChange === 'restore' && t.files[0]) {
    const text = await t.files[0].text(); t.value = '';
    const pw = await promptPassword('Restaurar backup', 'Informe a senha usada ao criar o backup.'); if (!pw) return;
    try { const st = await C.readBackup(text, pw); if (await confirmBox(`Restaurar o backup de ${new Date(st.updatedAt || st.createdAt).toLocaleString('pt-BR')}? Os dados atuais deste aparelho serão substituídos.`, 'Restaurar', true)) { await C.replaceState(st); Fm.changed(); toast('Backup restaurado'); } }
    catch { toast('Não foi possível abrir: senha errada ou arquivo inválido', 'warn'); }
  }
  if (t.dataset.filter) { ui.lancFilter[t.dataset.filter] = t.value; rerender(); }
  if (t.dataset.imp) {
    const r = ui.importPreview.rows[Number(t.dataset.i)];
    if (t.dataset.imp === 'include') r.include = t.checked; else r[t.dataset.imp] = t.value;
    if (t.dataset.imp === 'type' && t.value === 'transfer' && !r.transferTo) r.transferTo = C.state.accounts.find((a) => a.id !== ui.importPreview.target.id)?.id;
    if (t.dataset.imp === 'type' && (t.value === 'in' || t.value === 'out')) r.category = Imp.guessCategory(r.description, t.value);
    if (t.dataset.imp !== 'include') rerender();
  }
});
document.addEventListener('input', (e) => { if (e.target.dataset.filter === 'q') { clearTimeout(window.__q); window.__q = setTimeout(() => { ui.lancFilter.q = e.target.value; rerender(); const s = $('[data-filter="q"]'); s?.focus(); s?.setSelectionRange(s.value.length, s.value.length); }, 350); } });

// ---------- Formulários das telas ----------
function readCompare() {
  const f = $('[data-form="compare"]'); if (!f) return;
  const c = ui.compare;
  c.amount = F.parseMoney(f.amount.value) || c.amount; c.days = parseInt(f.days.value) || c.days; c.scope = f.scope.value;
  c.items = c.items.map((it, i) => ({ name: f[`n${i}`].value, kind: f[`k${i}`].value, rateType: f[`t${i}`].value, rate: F.parseMoney(f[`r${i}`].value) || 0 }));
}
const num = (v) => { const n = F.parseMoney(v); return isNaN(n) ? null : n; };
document.addEventListener('submit', async (e) => {
  const f = e.target; const kind = f.dataset.form; if (!kind) return;
  e.preventDefault();
  const p = C.state.profile;
  switch (kind) {
    case 'ask': { const amount = num(f.amount.value); if (!(amount > 0)) return toast('Informe um valor', 'warn'); ui.ask = { ...(ui.ask || {}), mode: ui.ask?.mode || 'income', amount, scope: f.scope.value, covers: f.covers.checked }; ui.lastPlan = I.distribute({ amount, scope: f.scope.value, mode: ui.ask.mode, coversCommitments: f.covers.checked }); rerender(); break; }
    case 'compare': readCompare(); rerender(); break;
    case 'divide': { const amount = num(f.amount.value); if (!(amount > 0)) return; ui.divPlan = I.distribute({ amount, scope: f.scope.value, mode: 'income' }); ui.lastPlan = ui.divPlan; rerender(); break; }
    case 'dist-config': {
      const d = p.distribution; ['freePctOfSurplus', 'reservePct', 'goalsPct', 'longTermPct'].forEach((k) => (d[k] = Math.max(0, Math.min(100, Number(f[k].value) || 0))));
      C.audit('profile', 'Prioridades de distribuição alteradas'); Fm.changed(); toast('Pesos salvos'); break;
    }
    case 'split-rules': {
      const rules = readSplitDraft().filter((r) => r.pct > 0);
      const total = rules.reduce((a, r) => a + r.pct, 0);
      if (total > 100) return toast('A soma passou de 100%. Ajuste as porcentagens.', 'warn');
      p.splitRules = rules.map((r, i) => ({ id: C.uid(), name: r.name || F.SPLIT_KINDS[r.kind].label, kind: r.kind, pct: r.pct, order: i }));
      p.splitBase = f.splitBase.value;
      const t = p.splitRules.find((r) => r.kind === 'dizimo');
      p.titheEnabled = !!t; if (t) p.tithePct = t.pct;
      ui.splitDraft = null;
      C.audit('profile', `Porcentagens: ${p.splitRules.map((r) => `${r.name} ${r.pct}%`).join(', ') || 'nenhuma'}`);
      Fm.changed(); toast('Porcentagens salvas'); break;
    }
    case 'profile': {
      p.name = f.name.value.trim();
      ['monthlyIncomeEstimate', 'proLabore', 'dasValue', 'meiAnnualLimit', 'safetyBuffer', 'cdiAnnual', 'ipcaAnnual'].forEach((k) => (p[k] = num(f[k].value)));
      ['dasDueDay', 'reserveMonthsPF', 'reserveMonthsPJ', 'autoLockMin'].forEach((k) => (p[k] = Number(f[k].value) || p[k]));
      if (p.cdiAnnual != null) p.cdiDate = F.today();
      p.riskProfile = f.riskProfile.value;
      ['conservador', 'intermediario', 'otimista'].forEach((k) => (p.scenarios[k] = Number(f[`sc_${k}`].value) || p.scenarios[k]));
      C.audit('profile', 'Parâmetros alterados'); Fm.changed(); toast('Parâmetros salvos'); break;
    }
    case 'balances': {
      let changedN = 0;
      for (const a of C.state.accounts.filter((x) => !x.archived)) {
        const v = num(f[`bal_${a.id}`]?.value); if (v == null) continue;
        const onlySetup = !C.state.transactions.some((t) => (t.accountId === a.id || t.toAccountId === a.id) && t.type !== 'adjust');
        if (onlySetup) { C.state.transactions = C.state.transactions.filter((t) => !(t.type === 'adjust' && t.accountId === a.id)); a.initialBalance = v; a.initialDate = F.today(); }
        else { const diff = F.round2(v - F.accountBalance(a)); if (diff) C.state.transactions.push({ id: C.uid(), type: 'adjust', amount: diff, accountId: a.id, date: F.today(), description: 'Ajuste de saldo', category: 'Ajuste de saldo', scope: a.scope, createdAt: new Date().toISOString() }); }
        changedN++;
      }
      p.essentialMonthlyManual = num(f.essentialMonthlyManual.value);
      if (f.essentialMonthlyPJ) p.essentialMonthlyPJ = num(f.essentialMonthlyPJ.value);
      C.audit('accounts', `Saldos atualizados (${changedN} conta(s))`); Fm.changed(); toast('Saldos salvos'); break;
    }
    case 'budgets': { C.state.budgets = {}; for (const el of f.elements) if (el.name && num(el.value) > 0) C.state.budgets[el.name] = num(el.value); C.audit('budgets', 'Orçamentos alterados'); Fm.changed(); toast('Orçamentos salvos'); break; }
    case 'import': {
      const file = f.file.files[0]; if (!file) return;
      const text = await readText(file);
      const [k, id] = f.target.value.split(':');
      try {
        const parsed = /<OFX>|OFXHEADER/i.test(text) ? Imp.parseOFX(text) : Imp.parseCSV(text);
        if (!parsed.rows.length) return toast('Nenhuma movimentação encontrada no arquivo', 'warn');
        ui.importPreview = { fileName: file.name, target: { kind: k, id }, rows: Imp.prepare(parsed, { kind: k, id }), balance: parsed.balance };
        rerender();
      } catch (err) { toast(err.message || 'Arquivo não reconhecido', 'warn'); }
      break;
    }
    case 'wiz0': p.name = f.name.value.trim(); C.audit('profile', 'Nome informado'); ui.wizStep = 1; Fm.changed(); break;
    case 'wiz2': {
      ['monthlyIncomeEstimate', 'proLabore', 'dasValue'].forEach((k) => (p[k] = num(f[k].value)));
      p.dasDueDay = Number(f.dasDueDay.value) || 20; p.titheEnabled = f.titheEnabled.checked; p.tithePct = Number(f.tithePct.value) || 10;
      if (Array.isArray(p.splitRules)) { p.splitRules = p.splitRules.filter((r) => r.kind !== 'dizimo'); if (p.titheEnabled) p.splitRules.unshift({ id: C.uid(), name: 'Dízimo', kind: 'dizimo', pct: p.tithePct }); }
      const pj = C.state.accounts.find((a) => a.scope === 'PJ');
      if (f.createDas.checked && p.dasValue && pj && !C.state.bills.some((b) => /das/i.test(b.name))) C.upsert('bills', { name: 'DAS-MEI', amount: p.dasValue, dueDay: p.dasDueDay, frequency: 'mensal', startMonth: F.monthKey(), category: 'Impostos e MEI', accountId: pj.id, scope: 'PJ', active: true, paid: {} });
      ui.wizStep = 3; Fm.changed(); break;
    }
    case 'wizNext': ui.wizStep = (ui.wizStep || 0) + 1; rerender(); break;
    case 'wizDone': C.state.setupDone = true; C.audit('profile', 'Cadastro inicial concluído'); ui.wizStep = 0; Fm.changed(); location.hash = '#/'; toast('Tudo pronto! Este é seu painel.'); break;
  }
});
function readSplitDraft() {
  const f = document.querySelector('[data-form="split-rules"]'); if (!f) return ui.splitDraft || [];
  return (ui.splitDraft || []).map((_, k) => ({ name: f[`name_${k}`].value.trim(), kind: f[`kind_${k}`].value, pct: Math.max(0, Math.min(100, Number(String(f[`pct_${k}`].value).replace(',', '.')) || 0)) }));
}
async function readText(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�') || /CHARSET:1252|ENCODING:USASCII/i.test(text)) text = new TextDecoder('windows-1252').decode(buf);
  return text;
}
function toCSV(list) {
  const acc = (id) => C.state.accounts.find((a) => a.id === id)?.name || '';
  const card = (id) => C.state.cards.find((c) => c.id === id)?.name || '';
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Data', 'Tipo', 'Valor', 'Categoria', 'Descrição', 'Cliente', 'Conta', 'Conta destino', 'Cartão', 'Parcelas', 'PF/PJ', 'Forma de pagamento'];
  const rows = [...list].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.type, String(t.amount).replace('.', ','), t.category, t.description, t.client, acc(t.accountId), acc(t.toAccountId), card(t.cardId), t.installments || 1, F.txScope(t), t.method].map(q).join(';'));
  return '﻿' + [head.map(q).join(';'), ...rows].join('\n');
}
function offerDivide(t) {
  // Só mostra a divisão se você já salvou suas porcentagens; senão, não interrompe.
  if (!Array.isArray(C.state.profile.splitRules) || !C.state.profile.splitRules.length) return;
  const x = F.splitAmount(t.amount);
  const body = x.items.length
    ? `<p class="lead">Você recebeu <b>${F.brl(t.amount)}</b>. Separe assim:</p>${V.splitList(x)}<p class="muted small">Nada é transferido automaticamente. Quando separar no app do Inter, registre a aplicação em Investir para acompanhar.</p><div class="row gap end"><button class="btn ghost" data-plan>Plano detalhado</button><button class="btn primary" data-close-x>Entendi</button></div>`
    : `<p class="lead">Você recebeu <b>${F.brl(t.amount)}</b>.</p><p>Quer separar uma porcentagem fixa de tudo que recebe (ex.: dízimo e guardar)? Configure uma vez e eu calculo sempre.</p><div class="row gap end"><button class="btn ghost" data-close-x>Agora não</button><button class="btn primary" data-cfg>Definir porcentagens</button></div>`;
  setTimeout(() => openSheet('Quanto separar', body, (el, close) => {
    el.querySelector('[data-close-x]').onclick = close;
    el.querySelector('[data-cfg]')?.addEventListener('click', () => { close(); location.hash = '#/dividir'; });
    el.querySelector('[data-plan]')?.addEventListener('click', () => { close(); ui.divPlan = I.distribute({ amount: Number(t.amount), scope: F.txScope(t), mode: 'income', alreadyRegistered: true }); ui.lastPlan = ui.divPlan; location.hash = '#/dividir'; rerender(); });
  }), 350);
}
function connInfo(which) {
  const pf = `<h3>Banco Inter Pessoa Física — Open Finance</h3>
  <p>O Inter não oferece API própria para extrato de conta PF. O caminho oficial é o <b>Open Finance Brasil</b>, por meio de um provedor autorizado pelo Banco Central (ex.: Pluggy, Belvo). Você autoriza no próprio app do Inter, sem passar senha para ninguém, com acesso somente leitura.</p>
  <h4>Custos (pesquisa em 02/12/2026)</h4><ul>
  <li><b>Planos comerciais</b> desses provedores costumam partir de ~R$ 2.500/mês (Pluggy, sob consulta) — inviável para uso pessoal.</li>
  <li><b>Meu Pluggy</b>: opção gratuita da Pluggy em que você conecta suas próprias contas e consome os dados via API. Precisa de cadastro seu no Meu Pluggy e de um pequeno servidor para guardar a chave da API.</li>
  <li>Há períodos de teste gratuitos (ex.: 14 dias) — não servem para uso contínuo.</li></ul>
  <h4>O que seria necessário</h4><ol><li>Você criar conta no Meu Pluggy e autorizar o Inter PF lá.</li><li>Publicar um servidor pequeno (ex.: função serverless gratuita) que guarde a chave em segredo e repasse só as transações para o app.</li><li>Seu aval para cada etapa.</li></ol>
  <p class="muted small">Enquanto isso, use a importação OFX/CSV: mesmo resultado, só não é automático.</p>`;
  const pj = `<h3>Banco Inter Empresas — API oficial</h3>
  <p>O Inter Empresas oferece API oficial (OAuth 2.0 + certificado digital, mTLS) com escopo de leitura de <b>extrato e saldo</b>. É gratuita para correntistas PJ.</p>
  <h4>Passo a passo (feito por você no Internet Banking PJ)</h4><ol><li>Acesse o Internet Banking do Inter Empresas › Soluções para sua empresa › Nova integração.</li><li>Marque apenas <b>"Consultar extrato e saldo"</b> (somente leitura — não marque pagamentos nem Pix).</li><li>Baixe o Client ID, Client Secret, o certificado (.crt) e a chave (.key) — só podem ser baixados uma vez.</li></ol>
  <h4>Por que precisa de servidor</h4><p>O certificado e o Client Secret são credenciais da empresa; colocá-los no navegador/iPhone seria inseguro (e o navegador não consegue fazer mTLS com certificado próprio). O correto é um pequeno servidor que guarde essas credenciais criptografadas e entregue ao app só o extrato.</p>
  <p>Posso desenvolver esse servidor quando você quiser. Custo: R$ 0 em planos gratuitos de hospedagem, mas exige criar uma conta na plataforma escolhida — vou pedir sua aprovação antes.</p>
  <p class="muted small">Nomes de menus podem mudar; siga a documentação oficial em developers.inter.co.</p>`;
  openSheet('Como funciona a conexão', which === 'pf' ? pf : pj, null, { wide: true });
}

// ---------- Boot ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
showLock();
