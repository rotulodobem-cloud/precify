import { test } from 'node:test'
import assert from 'node:assert'
import { negocio, precoCheio, markupMinimo, simular, alertaDoPreco, miniDre, variavelMedio, variavelDoCanal, denominador, somaFixos, comFaturamentoEsperado } from './precoCheio'

const perto = (a: number | null, b: number, tol = 0.006) => assert.ok(a != null && Math.abs(a - b) <= tol, `${a} ≠ ${b}`)

// Caso de teste da especificação (seção 6): Psyllium na loja online
const ONLINE = variavelDoCanal({ pagamento: 0.0228, comissao: 0, anuncio: 0, frete: 0, perda: 0.01, vendedor: 0, custoUn: 0 }, 0.088)

test('Psyllium, loja online: R$ 29,23 e markup 2,78 com fixos de 32% e margem de 20%', () => {
  perto(ONLINE, 0.1208, 1e-9)
  const p = precoCheio(10.5, 0, ONLINE, 0.32, 0.20)
  perto(p, 29.23)
  perto(p! / 10.5, 2.78)
  perto(markupMinimo(ONLINE, 0.32, 0.20), 2.78)
})

test('com fixos de 25% o preço cai para R$ 24,46 (markup 2,33)', () => {
  const p = precoCheio(10.5, 0, ONLINE, 0.25, 0.20)
  perto(p, 24.46); perto(p! / 10.5, 2.33)
})

test('Shopee a 25,5%: a conta cheia dá cerca de R$ 82,68', () => {
  const shopee = variavelDoCanal({ pagamento: 0, comissao: 0.255, anuncio: 0, frete: 0, perda: 0.01, vendedor: 0, custoUn: 0 }, 0.088)
  perto(precoCheio(10.5, 0, shopee, 0.32, 0.20), 82.68)
})

test('denominador zero ou negativo: não existe preço, sem quebrar', () => {
  assert.equal(precoCheio(10.5, 0, 0.5, 0.32, 0.20), null)
  assert.equal(markupMinimo(0.5, 0.32, 0.20), null)
  assert.ok(denominador(0.5, 0.32, 0.20) < 0)
  assert.equal(negocio([{ custo: 10, qtdMes: 5 }], 100, 0.85, 0.20).faturamentoNecessario, null)
})

test('custo variável por unidade soma ao custo', () => {
  perto(precoCheio(10.5, 2, ONLINE, 0.32, 0.20), 12.5 / 0.3592)
})

test('simulação com R$ 30: margem real do Psyllium', () => {
  const s = simular(30, 10.5, 0, ONLINE, 0.32)!
  perto(s.mcValor, 30 - 10.5 - 30 * 0.1208)       // R$ 15,88
  perto(s.mcPct, 0.5292, 1e-4)
  perto(s.lucroPct, 0.2092, 1e-4)                  // dentro da meta de 20%, no limite
  perto(s.markup, 2.857, 1e-3)
  assert.equal(alertaDoPreco(s, markupMinimo(ONLINE, 0.32, 0.20), false), null)
  assert.equal(simular(0, 10, 0, ONLINE, 0.32), null)
})

test('alertas: contribuição negativa, markup abaixo de 2, abaixo do markup mínimo; estratégico não alerta', () => {
  const min = markupMinimo(ONLINE, 0.32, 0.20)
  assert.equal(alertaDoPreco(simular(11, 10.5, 0, ONLINE, 0.32), min, false), 'contribuicao_negativa')
  assert.equal(alertaDoPreco(simular(18, 10.5, 0, ONLINE, 0.32), min, false), 'markup_baixo')
  assert.equal(alertaDoPreco(simular(26, 10.5, 0, ONLINE, 0.32), min, false), 'abaixo_da_meta')
  assert.equal(alertaDoPreco(simular(18, 10.5, 0, ONLINE, 0.32), min, true), null)
  assert.equal(alertaDoPreco(simular(11, 10.5, 0, ONLINE, 0.32), min, true), 'contribuicao_negativa')
})

test('negócio inteiro: % de fixos, markup global e mini-DRE fechando na margem desejada', () => {
  const itens = [{ custo: 10.5, qtdMes: 400 }, { custo: 40, qtdMes: 150 }, { custo: 4, qtdMes: 900 }]
  const n = negocio(itens, 20000, 0.18, 0.20)
  const custo = 10.5 * 400 + 40 * 150 + 4 * 900
  perto(n.custoTotal, custo)
  perto(n.faturamentoNecessario, (custo + 20000) / 0.62)
  perto(n.pctFixos, 20000 / ((custo + 20000) / 0.62), 1e-9)
  perto(n.markupGlobal, (custo + 20000) / 0.62 / custo, 1e-9)
  const d = miniDre(n)!
  perto(d.lucroPct, 0.20, 1e-9)
  perto(d.contribuicao - d.fixos, d.lucro, 1e-6)
  // os preços produto a produto, somados, dão o mesmo faturamento
  const soma = itens.reduce((s, i) => s + precoCheio(i.custo, 0, 0.18, n.pctFixos!, 0.20)! * i.qtdMes, 0)
  perto(soma, n.faturamentoNecessario!, 1e-6)
})

test('mudar o aluguel muda o % de fixos e os preços', () => {
  const itens = [{ custo: 10.5, qtdMes: 1000 }]
  const antes = negocio(itens, 10000, 0.1208, 0.20), depois = negocio(itens, 13000, 0.1208, 0.20)
  assert.ok(depois.pctFixos! > antes.pctFixos!)
  assert.ok(precoCheio(10.5, 0, 0.1208, depois.pctFixos!, 0.20)! > precoCheio(10.5, 0, 0.1208, antes.pctFixos!, 0.20)!)
})

test('variável médio pesa cada canal pela participação no faturamento', () => {
  const v = { fisica: 0.10, online: 0.12, ml: 0.24, shopee: 0.35, tiktok: 0.30 }
  perto(variavelMedio(v, { fisica: 50, online: 50, ml: 0, shopee: 0, tiktok: 0 }), 0.11, 1e-9)
  perto(variavelMedio(v, { fisica: 0, online: 0, ml: 0, shopee: 0, tiktok: 0 }), 0.12, 1e-9)
})

test('anúncio do canal entra nos variáveis como % do preço', () => {
  const site = variavelDoCanal({ pagamento: 0.0228, comissao: 0, anuncio: 0.126, frete: 0, perda: 0.01, vendedor: 0, custoUn: 0 }, 0.088)
  perto(site, 0.2468, 1e-9)
  // com o anúncio, o mesmo produto precisa de preço maior no site que na loja física
  assert.ok(precoCheio(10.5, 0, site, 0.24, 0.20)! > precoCheio(10.5, 0, ONLINE, 0.24, 0.20)!)
})

test('publicidade do DRE fica fora da soma dos gastos fixos', () => {
  perto(somaFixos([{ valor: 43071.67, dre: 110 }, { valor: 9000.14, dre: 120 }, { valor: 11696.46, dre: 100 }, { valor: 2677.79, dre: 130 }, { valor: -6835.6 }]), 47914, 0.001)
})

test('com faturamento esperado, o % de fixos é fixos ÷ faturamento', () => {
  const n = negocio([{ custo: 72868, qtdMes: 1 }], 47914, 0.212, 0.20)
  const e = comFaturamentoEsperado(n, 200000)
  perto(e.pctFixos, 0.23957, 1e-5)
  perto(e.markupGlobal, 1 / (1 - 0.212 - 0.23957 - 0.20), 1e-6)
  assert.strictEqual(comFaturamentoEsperado(n, null), n)
})
