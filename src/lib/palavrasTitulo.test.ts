import { test } from 'node:test'
import assert from 'node:assert'
import { palavrasDe, palavrasDosLideres } from './palavrasTitulo'
import { meuAnuncio, type MeusAnuncios } from './meusAnuncios'

test('palavras úteis de um título: sem medidas, números e ligações', () => {
  assert.deepEqual(palavrasDe('Semente de Chia 500g Premium Sem Glúten Kit 2 Un'), ['semente', 'chia', 'premium', 'gluten'])
  assert.deepEqual(palavrasDe('CHIA chia Chia 1kg'), ['chia'])
})

test('palavras dos líderes comparadas com o título da loja', () => {
  const r = palavrasDosLideres(['Chia Premium Pura 500g', 'Semente de Chia Pura 1kg', 'Chia Premium Importada'], 'Semente de Chia 500g')
  assert.deepEqual(r.map(x => [x.palavra, x.vezes, x.noMeu]), [['chia', 3, true], ['premium', 2, false], ['pura', 2, false]])
  assert.equal(palavrasDosLideres(['Chia', 'Linhaça']).length, 0)
})

test('reconhece os anúncios da própria loja', () => {
  const m: MeusAnuncios = {
    mlLoja: 'ROTULODOBEMNATURAIS', mlLojaId: '749219678',
    ml: new Map([['MLB4070496799', { sku: '323-O250', titulo: 'Capim Cidreira' }]]),
    shopee: new Map([['22794144114', { sku: 'CP000289', titulo: 'Blend' }]]),
    shopeePrecos: [],
  }
  assert.equal(meuAnuncio(m, 'shopee', { codigo: '998877.22794144114', loja: null, lojaId: '998877' })?.sku, 'CP000289')
  assert.equal(meuAnuncio(m, 'shopee', { codigo: '998877.1', loja: null, lojaId: '998877' }), null)
  assert.equal(meuAnuncio(m, 'ml', { codigo: 'mlb4070496799', loja: null, lojaId: null })?.sku, '323-O250')
  assert.ok(meuAnuncio(m, 'ml', { codigo: 'MLB75875659', loja: null, lojaId: '749219678' }))
  assert.ok(meuAnuncio(m, 'ml', { codigo: 'MLB1', loja: 'Rotulo do Bem Naturais', lojaId: null }))
  assert.equal(meuAnuncio(m, 'ml', { codigo: 'MLB1', loja: 'Castanha do Bem', lojaId: null }), null)
})
