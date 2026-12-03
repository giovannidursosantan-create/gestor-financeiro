// Teste de ponta a ponta (Playwright). Uso: node tests/e2e.cjs [url] [pasta-screenshots]
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/';
const OUT = process.argv[3] || '/tmp/shots';
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL);
  // ---- Fluxo real: criar cofre + cadastro inicial ----
  await page.fill('input[name=pw]', 'senhaforte123'); await page.fill('input[name=pw2]', 'senhaforte123');
  await page.click('text=Criar meu cofre');
  await page.waitForSelector('[data-act=quick-account]'); // tela inicial simples
  await page.goto(URL + '#/inicio'); await page.waitForSelector('.wizard');
  await page.fill('input[name=name]', 'Teste'); await page.click('text=Começar');
  await page.click('text=+ Inter Pessoa Física'); await page.fill('.sheet input[name=initialBalance]', '1.500,00'); await page.click('.sheet >> text=Salvar');
  await page.waitForTimeout(300);
  await page.click('text=+ Inter Empresas (PJ)'); await page.fill('.sheet input[name=initialBalance]', '3000'); await page.click('.sheet >> text=Salvar');
  await page.waitForTimeout(300);
  await page.click('.wizard >> text=Continuar');
  await page.fill('input[name=monthlyIncomeEstimate]', '4000'); await page.fill('input[name=proLabore]', '2000'); await page.fill('input[name=dasValue]', '86,05');
  await page.click('.wizard >> text=Continuar');
  await page.click('text=+ Adicionar gasto fixo'); await page.fill('.sheet input[name=name]', 'Aluguel'); await page.fill('.sheet input[name=amount]', '1000'); await page.click('.sheet >> text=Salvar');
  await page.waitForTimeout(300);
  await page.click('.wizard >> text=Continuar');
  await page.click('text=+ Adicionar cartão'); await page.fill('.sheet input[name=name]', 'Inter Black'); await page.fill('.sheet input[name=limit]', '5000'); await page.click('.sheet >> text=Salvar');
  await page.waitForTimeout(300);
  await page.click('.wizard >> text=Continuar');
  await page.click('.wizard >> text=Continuar');
  await page.click('text=+ Completar minha reserva');
  await page.waitForTimeout(300);
  await page.click('text=Concluir');
  await page.waitForSelector('.hud-hero');
  // ---- gasto rápido (cronometrado) ----
  const t0 = Date.now();
  await page.click('.fab');
  await page.fill('.sheet input[name=amount]', '23,50'); await page.click('.sheet [data-cat="Alimentação"]'); await page.click('.sheet >> text=Salvar gasto');
  await page.waitForSelector('.toast');
  console.log('Tempo para registrar gasto (automação):', Date.now() - t0, 'ms');
  // compra parcelada no cartão
  await page.click('.fab');
  await page.fill('.sheet input[name=amount]', '1200'); await page.click('.sheet [data-pay=credito]');
  for (let i = 0; i < 5; i++) await page.click('.sheet [data-n="1"]');
  await page.click('.sheet [data-cat="Equipamentos de trabalho"]');
  await page.click('.sheet >> text=Salvar gasto'); await page.waitForTimeout(300);
  // entrada + dividir
  await page.goto(URL + '#/'); await page.waitForTimeout(300); await page.click('.hero-actions [data-act=new-in]');
  await page.fill('.sheet input[name=amount]', '2500'); await page.fill('.sheet input[name=client]', 'Cliente Real');
  await page.click('.sheet >> text=Salvar entrada');
  await page.waitForTimeout(400); await page.goto(URL + '#/dividir'); await page.waitForSelector('[data-form=split-rules]');
  await page.click('text=Salvar minhas porcentagens'); await page.waitForSelector('text=Salvas');
  await page.fill('#split-try', '2000'); await page.waitForTimeout(200);
  console.log('Divisão de R$ 2.000:', (await page.$eval('#split-out', (e) => e.innerText)).replace(/\n+/g, ' | '));
  await page.click('[data-act=divide-tx]'); await page.waitForSelector('.plan');
  await page.screenshot({ path: `${OUT}/real-dividir.png`, fullPage: true });
  await page.goto(URL + '#/cartao'); await page.waitForTimeout(300);
  console.log('Fatura atual (cartão):', await page.$eval('.cc-v', (e) => e.textContent));
  await page.goto(URL + '#/painel'); await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/real-dashboard.png`, fullPage: true });
  const kpis = await page.$$eval('.statement li', (els) => els.map((e) => e.innerText.replace(/\n/g, ' | ')));
  console.log(kpis.slice(0, 6).join('\n'));
  // bloquear e desbloquear (persistência criptografada)
  await page.click('[data-act=lock]'); await page.waitForSelector('#unlock');
  await page.fill('input[name=pw]', 'errada'); await page.click('text=Entrar'); await page.waitForSelector('.err:not([hidden])');
  await page.fill('input[name=pw]', 'senhaforte123'); await page.click('text=Entrar'); await page.waitForSelector('.hud-hero');
  await page.waitForTimeout(1500); const persisted = await page.$eval('#core-v', (e) => e.textContent);
  console.log('Valor do núcleo após desbloquear:', persisted);
  // backup
  const [dl] = await Promise.all([page.waitForEvent('download').catch(() => null), (async () => { await page.goto(URL + '#/ajustes'); await page.click('text=Fazer backup'); await page.fill('.sheet input[name=pw]', 'bkp12345'); await page.click('.sheet >> text=Continuar'); })()]);
  console.log('Backup gerado:', dl ? await dl.suggestedFilename() : 'NÃO');
  // ---- Demo: todas as telas ----
  await page.click('[data-act=lock]'); await page.waitForSelector('#demo'); await page.click('#demo'); await page.waitForSelector('.hud-hero');
  for (const r of ['', 'gastos', 'cartao', 'invest', 'painel', 'checkup', 'lancamentos', 'entradas', 'contas', 'cartoes', 'analise', 'investir', 'reserva', 'dividir', 'metas', 'relatorios', 'bancos', 'ajustes']) {
    await page.goto(URL + '#/' + r); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/demo-${r || 'inicio'}.png`, fullPage: true });
  }
  await page.goto(URL + '#/investir');
  await page.fill('input[name=amount]', '1500'); await page.click('text=Analisar'); await page.waitForSelector('.plan');
  await page.screenshot({ path: `${OUT}/demo-perguntar.png`, fullPage: true });
  for (const tab of ['Comparador', 'Guia de produtos', 'Ofertas do Inter', 'Meus investimentos']) { await page.click(`.tabs >> text=${tab}`); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/demo-inv-${tab.split(' ')[0]}.png`, fullPage: true }); }
  for (const p of ['semana', 'trimestre']) { await page.goto(URL + '#/analise'); await page.click(`[data-act=period][data-v=${p}]`); await page.waitForTimeout(200); }
  // importar OFX na demo
  await page.goto(URL + '#/bancos');
  await page.setInputFiles('input[name=file]', { name: 'extrato.ofx', mimeType: 'application/x-ofx', buffer: Buffer.from('OFXHEADER:100\n<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201<TRNAMT>-12.00<FITID>Z1<MEMO>PADARIA BOA</STMTTRN></BANKTRANLIST></OFX>') });
  await page.click('text=Ler arquivo'); await page.waitForSelector('table.imp');
  await page.screenshot({ path: `${OUT}/demo-import.png`, fullPage: true });
  await page.click('text=/Importar 1 lan/'); await page.waitForTimeout(300);
  // Desktop claro
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
  const p2 = await ctx2.newPage(); p2.on('pageerror', (e) => errors.push('desk: ' + e.message));
  await p2.goto(URL); await p2.click('#demo'); await p2.waitForSelector('.hud-hero'); await p2.waitForTimeout(600);
  await p2.screenshot({ path: `${OUT}/desktop-light.png`, fullPage: true });
  console.log('ERROS:', errors.length ? errors : 'nenhum');
  await browser.close();
})().catch((e) => { console.error('FALHA', e); process.exit(1); });
