import { test } from 'node:test'
import assert from 'node:assert'
import { createRequire } from 'node:module'
import { CONFIG_MKT_PADRAO, resultado, precoParaMargem, planoAds } from './precificacaoMkt'
import { calcularSobra, type ProdutoBase } from './concorrentes'

const ML = createRequire(import.meta.url)('../../extensao/ml-leitura.js')

test('faixa de vendidos do Mercado Livre', () => {
  assert.equal(ML.vendidosDoTexto('+5 mil vendidos'), 5000)
  assert.equal(ML.vendidosDoTexto('Novo | +10mil vendidos'), 10000)
  assert.equal(ML.vendidosDoTexto('4.7 (674) | +500 vendidos'), 500)
  assert.equal(ML.vendidosDoTexto('+1000 vendidos'), 1000)
  assert.equal(ML.vendidosDoTexto('Frete grátis'), null)
})

test('código do anúncio pelo link', () => {
  assert.equal(ML.codigoDoLink('https://www.mercadolivre.com.br/semente-chia-500g/p/MLB75875659?pdp_filters=x#polycard'), 'MLB75875659')
  assert.equal(ML.codigoDoLink('https://produto.mercadolivre.com.br/MLB-7277433190-semente-de-chia-_JM'), 'MLB7277433190')
  assert.equal(ML.codigoDoLink('https://www.mercadolivre.com.br/chia/up/MLBU123456789'), 'MLBU123456789')
  assert.equal(ML.codigoDoLink('https://click1.mercadolivre.com.br/mclics/clicks/external/MLB/count?a=xyz'), null)
  assert.equal(ML.codigoReserva('Chia 500g', 'Loja A'), ML.codigoReserva('Chia 500g', 'Loja A'))
  assert.match(ML.codigoReserva('Chia 500g', 'Loja A'), /^AD[0-9A-Z]+$/)
})

// Montado a partir do mapeamento do escopo (seção 5.1) e do critério de aceite, não de uma página salva.
const componentes = {
  track: { melidata_event: { event_data: {
    item_id: 'MLB7277433190', catalog_product_id: 'MLB75875659', price: 14.9, original_price: 19.9, sold_quantity: 5000,
    reviews: { count: 674, rate: 4.7 }, seller_name: 'CASTANHA DO BEM', reputation_level: '5_green', power_seller_status: 'platinum',
    logistic_type: 'fulfillment', free_shipping: false, listing_type_id: 'gold_special', highlights: { best_seller_position: 8 },
    buyer_zip: '01000-000', csrf: 'segredo',
  } } },
  seller_summary: { seller: { id: 123456 } },
  others_products: { products: [{ title: { text: '2 opções a partir de R$ 14,90' } }] },
}

test('lê a página de anúncio de catálogo do Mercado Livre', () => {
  const { item, extra } = ML.lerAnuncio(componentes, 'https://www.mercadolivre.com.br/chia/p/MLB75875659?x=1#y', 'Semente De Chia 500g | MercadoLivre')
  assert.equal(item.codigo, 'MLB75875659')
  assert.equal(item.titulo, 'Semente De Chia 500g')
  assert.equal(item.preco, 14.9)
  assert.equal(item.precoDe, 19.9)
  assert.equal(item.vendidosTotal, 5000)
  assert.equal(item.vendidosFaixa, true)
  assert.equal(item.opinioes, 674)
  assert.equal(item.full, true)
  assert.equal(item.url, 'https://www.mercadolivre.com.br/chia/p/MLB75875659')
  assert.equal(extra.maisVendido, 8)
  assert.equal(extra.outrasOfertas, '2 opções a partir de R$ 14,90')
  const texto = JSON.stringify({ item, extra })
  assert.ok(!texto.includes('01000') && !texto.includes('segredo'))
  assert.equal(ML.lerAnuncio({}, 'x', 'y'), null)
})

test('Mercado Livre comum: taxa fixa abaixo do limite, frete a partir dele', () => {
  const c = CONFIG_MKT_PADRAO
  const e = { custo: 5, pesoKg: 0.5, adsML: 0 }
  const barato = resultado('mlComum', 20, e, c)
  // 20 − 5 (custo) − 2,80 (14%) − 6,25 (taxa fixa) − 1,74 (8,7%) − 1,50 (embalagem) = 2,71
  assert.ok(Math.abs(barato.margem - 2.71) < 0.005)
  const caro = resultado('mlComum', 100, { ...e, custo: 30 }, c)
  // 100 − 30 − 14 − 16 (frete) − 8,70 − 1,50 = 29,80
  assert.ok(Math.abs(caro.margem - 29.8) < 0.005)
  const ideal = precoParaMargem('mlComum', c.meta, e, c)
  assert.ok(ideal.preco != null && Math.abs(resultado('mlComum', ideal.preco!, e, c).margemPct - c.meta) < 1e-6)
  assert.equal(planoAds('mlComum', barato, c).fator, c.ml.fatorRoas)
})

test('sobra no Mercado Livre: Full usa o Full Super, o resto usa o ML comum', () => {
  const p: ProdutoBase = { sku: '249', nome: 'Chia', tipo: 'granel', custo: 10, pesoKgUn: null }
  const v = { sku: '249', gramas: 500, unidades: 1 }
  const full = calcularSobra('ml', true, 14.9, p, v, CONFIG_MKT_PADRAO)!
  const comum = calcularSobra('ml', false, 14.9, p, v, CONFIG_MKT_PADRAO)!
  assert.equal(full.conta, 'ml'); assert.equal(comum.conta, 'mlComum')
  assert.ok(Math.abs(full.valor - resultado('ml', 14.9, { custo: 5, pesoKg: 0.5, adsML: 0 }, CONFIG_MKT_PADRAO).margem) < 1e-9)
  assert.ok(full.valor > comum.valor)
  assert.equal(calcularSobra('shopee', null, 19.43, p, v, CONFIG_MKT_PADRAO)!.conta, 'shopee')
  assert.equal(calcularSobra('ml', true, 14.9, p, { ...v, gramas: null }, CONFIG_MKT_PADRAO), null)
})
