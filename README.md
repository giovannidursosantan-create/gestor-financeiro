# Meu Gestor Financeiro

Sistema de gestão financeira pessoal (PF) e empresarial (MEI/PJ), feito para usar principalmente no iPhone como aplicativo (PWA).
Meta: chegar a **dezembro de 2027** com uma realidade financeira muito melhor.

## Como funciona (em linguagem simples)

- **É um site que vira app.** Você abre no Safari, toca em *Compartilhar › Adicionar à Tela de Início* e ele passa a abrir como um aplicativo, inclusive sem internet.
- **Seus dados ficam só no seu iPhone**, guardados de forma **criptografada** (AES-256). A chave é gerada a partir da sua senha e nunca é gravada. Não existe servidor com seus dados. Nada é enviado para a internet.
- **Sem senha bancária, nunca.** O sistema não pede, não guarda e não faz nenhuma operação no banco. Ele só registra e calcula. A decisão e a execução ficam com você.
- **Backup:** em *Ajustes › Backup* você gera um arquivo criptografado e guarda no iCloud Drive. Se trocar de celular, restaura com ele.
- ⚠️ **Se esquecer a senha, não há como recuperar os dados.** Por isso o backup é importante.

## Tecnologias

| Parte | Tecnologia | Por quê |
|---|---|---|
| Interface | HTML + CSS + JavaScript puro (módulos) | Leve, rápido no iPhone, sem custo, fácil de hospedar em qualquer lugar |
| Gráficos | Chart.js 4.4.7 (copiado para dentro do projeto) | Gráficos interativos que funcionam offline |
| Banco de dados | IndexedDB do navegador | Armazenamento local e persistente no aparelho |
| Segurança | Web Crypto: PBKDF2 (310 mil iterações) + AES-256-GCM | Criptografia forte, padrão do navegador |
| App instalável | Manifest + Service Worker (PWA) | Ícone na tela de início, abre em tela cheia, funciona offline |
| Testes | `node --test` (cálculos) e Playwright (fluxos no navegador) | Garantir que os números estão certos |

## Como usar no dia a dia (versão simples)
- **4 abas:** Início, Gastos, Cartão e Investimentos. O resto fica no menu (☰).
- **Lançar gasto:** botão + → valor → Débito/Pix ou Crédito → categoria → Salvar.
- **Cartão:** mostra a fatura aberta; em "Informar valor" você copia o valor do app do Inter.
- **Investimentos:** seus valores ficam salvos e a "Minha estratégia no Inter" mostra o que mover e quanto ganha a mais.

## O que está pronto

| Área | Situação |
|---|---|
| Cadastro inicial (contas, renda, MEI/DAS, dízimo, gastos fixos, cartões, investimentos, metas) | ✅ |
| **Meu dinheiro hoje**: informar saldo + investimentos e receber diagnóstico (o que rende mal, dinheiro parado) e plano de realocação com ganho estimado por ano | ✅ |
| Painel com as 8 respostas ("quanto tenho, devo, posso gastar…"), indicadores e 5 gráficos | ✅ |
| Entradas com cliente, origem, categoria; relatório por cliente e renda variável | ✅ |
| Saídas com registro rápido (valor → categoria → salvar), PF/PJ, recorrente, cartão e parcelas | ✅ |
| Contas fixas: vencimentos, alertas, pagas/pendentes, % da renda comprometida, projeção de 6 meses | ✅ |
| Cartões: limite, fechamento/vencimento, faturas futuras, parcelas, assinaturas, pagamento de fatura | ✅ |
| Análise inteligente semanal/mensal/trimestral com alertas baseados só nos seus dados | ✅ |
| Estrategista de investimentos: perguntar ("recebi R$ X", "tenho R$ X"), ofertas do Inter, comparador, guia de produtos | ✅ |
| Reserva de emergência PF e PJ separadas | ✅ |
| **Minhas porcentagens**: separar sempre X% de tudo que recebe (ex.: dízimo 10%, guardar 25%), com aviso a cada entrada e acompanhamento no mês | ✅ |
| Plano detalhado de divisão (obrigações primeiro, prioridades configuráveis) | ✅ |
| Metas até dez/2027 com 3 cenários de projeção | ✅ |
| Relatório mensal com exportação (PDF pela impressão, HTML, CSV) | ✅ |
| Importação de extratos OFX/CSV (conta e fatura), sem duplicar, detectando transferências entre suas contas | ✅ |
| Senha, bloqueio automático, backup criptografado, histórico de alterações, modo escuro | ✅ |
| Visual futurista (HUD): núcleo animado com nota de saúde financeira, números que giram, mapa animado do fluxo do dinheiro, anéis de progresso, resumo falado | ✅ |
| Conexão automática com o Inter (PF e PJ) | ⏳ Depende de decisões suas, veja abaixo |

## Integração com o Banco Inter: o que existe de verdade

### Inter Empresas (PJ): API oficial
- O Inter Empresas tem uma **API oficial e gratuita** para correntistas PJ, com permissão **somente leitura de extrato e saldo**.
- Você cria a "integração" no Internet Banking PJ e recebe Client ID, Client Secret e um **certificado digital**.
- **Limitação:** esse certificado e o "secret" não podem ficar no iPhone/navegador (seria inseguro, e o navegador não consegue usar esse tipo de certificado). É preciso um **pequeno servidor** que guarde as credenciais e repasse só o extrato.
- Custo: dá para hospedar em plano gratuito, mas é preciso criar uma conta na plataforma escolhida (**só com sua aprovação**).

### Inter Pessoa Física: Open Finance
- Para conta PF o caminho oficial é o **Open Finance Brasil**, por meio de um provedor autorizado (ex.: Pluggy, Belvo). Você autoriza no app do Inter, sem dar senha, com acesso só de leitura.
- **Custos (pesquisa em 02/12/2026):** planos comerciais de provedores começam por volta de **R$ 2.500/mês** (Pluggy, sob consulta), o que não compensa para uso pessoal. Existe o **Meu Pluggy**, opção gratuita para conectar as próprias contas. Também precisa do servidor citado acima.

### Hoje, sem custo: importação de extratos
- Exporte o extrato do app Inter em **OFX** (preferível) ou **CSV** e importe em *Conectar meus bancos*.
- O sistema: categoriza automaticamente (e aprende com suas correções), ignora o que já foi importado, reconhece transferências entre suas contas PF↔PJ, aplicações, resgates e pagamentos de fatura, e importa faturas de cartão com parcelas.

## Investimentos: o que o sistema faz e o que não faz
- **Não inventa rentabilidade.** As taxas dos produtos do Inter mudam todo dia e variam entre PF e PJ. Você copia do app do Inter as ofertas que vê (nome, taxa, prazo, liquidez, mínimo) em *Investir › Ofertas do Inter*, e a data da consulta fica registrada. As recomendações usam essas ofertas.
- **Regras verificadas e aplicadas nos cálculos** (conferidas em 02/12/2026, confirme antes de decisões importantes):
  - IR regressivo em CDB, Tesouro e fundos: 22,5% (até 180 dias), 20% (até 360), 17,5% (até 720), 15% (acima). A MP 1.303/2025, que mudaria isso, perdeu a validade em 08/10/2025.
  - LCI/LCA/CRI/CRA: isentas de IR **só para pessoa física**. Carência mínima de LCI/LCA: 6 meses (regra do CMN de 2025, para papéis sem índice de preços).
  - IOF regressivo em resgates com menos de 30 dias. FGC até R$ 250 mil por CPF/CNPJ por instituição. Taxa B3 de 0,20% a.a. no Tesouro (Tesouro Selic isento até R$ 10 mil). Tesouro Direto: só CPF.
  - Referência de mercado: Selic 13,75% a.a. (Copom de 04/11/2026, próxima reunião em 09/12/2026). O CDI é editável em *Ajustes*.
  - DAS-MEI 2026 para prestador de serviço: R$ 81,05 (INSS) + R$ 5,00 (ISS) = R$ 86,05. Confira o seu no PGMEI.
- Este sistema é uma **ferramenta educativa e de organização**, não uma recomendação de instituição autorizada.

## Limitações conhecidas
1. Os dados ficam num único aparelho. Para usar em dois aparelhos (ex.: iPhone e computador), use o backup ou, futuramente, uma sincronização com servidor (a decidir).
2. O iOS pode apagar dados de sites **não instalados** que ficam semanas sem uso. **Instale na Tela de Início** e faça backups.
3. Saldos de investimentos são atualizados por você (botão "Atualizar saldo"), até existir a integração.
4. Projeções supõem CDI constante e sobra média constante. São estimativas, não garantias.

## Rodar no computador (desenvolvimento)
```bash
cd docs && python3 -m http.server 8765    # abra http://localhost:8765
node --test tests/unit.test.mjs          # testes de cálculo
node tests/e2e.cjs http://localhost:8765/ ./screenshots   # teste completo no navegador
```

## Publicar (para abrir no iPhone)
A pasta `docs/` é um site estático: pode ser publicada gratuitamente no GitHub Pages, Cloudflare Pages ou Netlify. Precisa de **HTTPS** (todas essas oferecem) para o app ser instalável. O código publicado **não contém nenhum dado seu**, já que os dados ficam só no aparelho.

## Próximas etapas sugeridas
1. Publicar o app (decisão sua: onde).
2. Você usar por 2 a 4 semanas registrando gastos/importando extratos e me dizer o que ajustar.
3. (Opcional) Servidor seguro para a API do Inter Empresas, somente leitura.
4. (Opcional) Open Finance PF via Meu Pluggy.
5. (Opcional) Sincronização criptografada entre aparelhos.
