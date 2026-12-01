import { test } from 'node:test'
import assert from 'node:assert'
import { createRequire } from 'node:module'
import { limparItens } from './concorrentes'

// o leitor da extensão é JavaScript puro, carregado como no navegador
const { lerItem, fecharLista } = createRequire(import.meta.url)('../../extensao/shopee-leitura.js')

// Montado a partir do mapeamento do escopo (seção 5.4), não de uma página salva.
// Leva de propósito campos que NÃO podem sair daqui.
const card = (extra: Record<string, unknown> = {}) => ({
  itemid: 22334455, shopid: 998877, adsid: null, location: 0, nonAdsLocation: 0,
  item_card_displayed_asset: { name: 'Semente de Chia 500g Premium', shop_location: 'São Paulo' },
  item_data: {
    item_card_display_price: { price: 1943000, strikethrough_price: 2990000, discount: 35 },
    item_card_display_sold_count: { historical_sold_count: 12873, monthly_sold_count: 941 },
    ctime: 1650000000, item_rating: { rating_star: 4.8612, rating_count: [3120, 5, 9, 40, 300, 2766] },
    shop_data: { shop_name: 'Loja Exemplo' }, catid: 100630,
    buyer_address: 'Rua X, 123', csrf_token: 'segredo', userid: 555,
  },
  ...extra,
})

test('lê os campos combinados de um card da busca da Shopee', () => {
  const i = lerItem(card())
  assert.equal(i.codigo, '998877.22334455')
  assert.equal(i.titulo, 'Semente de Chia 500g Premium')
  assert.equal(i.preco, 19.43)
  assert.equal(i.precoDe, 29.9)
  assert.equal(i.vendidosTotal, 12873)
  assert.equal(i.vendidosMes, 941)
  assert.equal(i.vendidosFaixa, false)
  assert.equal(i.opinioes, 3120)
  assert.equal(i.nota, 4.86)
  assert.equal(i.loja, 'Loja Exemplo')
  assert.equal(i.criadoEm, 1650000000)
  assert.equal(i.patrocinado, false)
  assert.equal(i.url, 'https://shopee.com.br/product/998877/22334455')
})

test('nenhum dado pessoal ou token sai da leitura', () => {
  const texto = JSON.stringify(lerItem(card()))
  for (const proibido of ['Rua X', 'segredo', '555', 'csrf', 'buyer', 'userid']) assert.ok(!texto.includes(proibido), proibido)
})

test('patrocinado pelo adsid; anúncio não tem posição orgânica', () => {
  const lista = fecharLista([lerItem(card({ adsid: 777, location: 0, nonAdsLocation: -1 })), lerItem(card({ itemid: 2, location: 1, nonAdsLocation: 0 }))])
  assert.equal(lista[0].patrocinado, true)
  assert.equal(lista[0].posicao, 1)
  assert.equal(lista[0].posicaoOrganica, null)
  assert.equal(lista[1].posicao, 2)
  assert.equal(lista[1].posicaoOrganica, 1)
  assert.ok(!('posicaoBruta' in lista[0]))
})

test('card irreconhecível vira null e repetido é descartado', () => {
  assert.equal(lerItem(null), null)
  assert.equal(lerItem({ foo: 1 }), null)
  assert.equal(lerItem({ itemid: 1, shopid: 2 }), null) // sem título
  assert.equal(fecharLista([lerItem(card()), lerItem(card())]).length, 1)
})

test('o servidor só aceita os campos combinados e descarta o resto', () => {
  const [limpo] = limparItens([{ ...fecharLista([lerItem(card())])[0], endereco: 'Rua X', token: 'abc' }])
  assert.equal(limpo.codigo, '998877.22334455')
  assert.equal(limpo.preco, 19.43)
  assert.ok(limpo.criadoEm instanceof Date)
  assert.ok(!('endereco' in limpo) && !('token' in limpo))
  assert.equal(limparItens([{ codigo: 'x y', titulo: 'a' }, { codigo: 'ok', titulo: '' }, 'lixo']).length, 0)
  assert.equal(limparItens([{ codigo: 'a.1', titulo: 't', url: 'https://malicioso.com/x' }])[0].url, null)
})
