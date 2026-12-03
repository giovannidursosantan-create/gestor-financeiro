const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/'; const OUT = process.argv[3] || '/tmp';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await page.fill('input[name=pw]', 'senhaforte123'); await page.fill('input[name=pw2]', 'senhaforte123'); await page.click('text=Criar meu cofre');
  await page.waitForSelector('[data-act=quick-account]'); await page.goto(URL + '#/checkup'); await page.waitForSelector('text=1. Saldo nas contas');
  await page.click('text=+ Conta Inter PF'); await page.fill('.sheet input[name=initialBalance]', '4.000'); await page.click('.sheet >> text=Salvar'); await page.waitForTimeout(300);
  await page.fill('input[name=essentialMonthlyManual]', '2.500'); await page.click('text=Salvar saldos'); await page.waitForTimeout(300);
  const add = async (name, kind, bal, rate, purpose, liq, mat) => {
    await page.click('[data-act=new-investment]'); await page.fill('.sheet input[name=name]', name); await page.selectOption('.sheet select[name=kind]', kind);
    await page.fill('.sheet input[name=balance]', bal); if (rate) await page.fill('.sheet input[name=rate]', rate);
    await page.selectOption('.sheet select[name=purpose]', purpose); await page.selectOption('.sheet select[name=liquidity]', liq); if (mat) await page.fill('.sheet input[name=maturity]', mat);
    await page.click('.sheet >> text=Salvar'); await page.waitForTimeout(300);
  };
  await add('Porquinho Dia a Dia', 'porquinho', '3.000', '80', 'reserva', 'diaria');
  await add('Poupança', 'poupanca', '1.500', '', 'reserva', 'diaria');
  await add('CDB Inter 2028', 'cdb_prazo', '5.000', '110', 'longo', 'vencimento', '2028-06-01');
  await page.waitForSelector('text=4. Onde realocar');
  await page.screenshot({ path: `${OUT}/checkup.png`, fullPage: true });
  console.log((await page.$eval('.plan', (e) => e.innerText)).slice(0, 900));
  // saldo atualizado depois
  await page.fill(`input[name^=bal_]`, '3.500'); await page.click('text=Salvar saldos'); await page.waitForTimeout(300);
  await page.goto(URL + '#/painel'); await page.waitForTimeout(1600);
  console.log('Nas contas (painel):', await page.$eval('.stat-strip b', (e) => e.textContent));
  console.log('ERROS:', errors.length ? errors : 'nenhum'); await b.close();
})().catch((e) => { console.error('FALHA', e); process.exit(1); });
