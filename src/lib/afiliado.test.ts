import { test } from 'node:test'
import assert from 'node:assert'
import { planoAfiliado, gramasDoSku, chaveComissao } from './afiliado'

test('teto = sobra − 8 pontos; aberta é metade e direcionada é o teto, para baixo', () => {
  const p = planoAfiliado(0.25)
  assert.ok(Math.abs(p.teto - 0.17) < 1e-9)
  assert.equal(p.liberar, true)
  assert.equal(p.direcionada, 17)
  assert.equal(p.aberta, 8)       // 8,5 → 8
  assert.equal(planoAfiliado(0.2).direcionada, 12)
  assert.equal(planoAfiliado(0.2).aberta, 6)
})

test('sobra abaixo de 12% não libera para afiliado', () => {
  for (const s of [0.119, 0.08, 0.02, -0.05]) {
    const p = planoAfiliado(s)
    assert.equal(p.liberar, false); assert.equal(p.aberta, 0); assert.equal(p.direcionada, 0)
  }
  const limite = planoAfiliado(0.12)
  assert.equal(limite.liberar, true); assert.equal(limite.direcionada, 4); assert.equal(limite.aberta, 2)
  assert.equal(planoAfiliado(-0.05).teto, 0)
})

test('comissão cadastrada: sobra da venda via afiliado e alertas', () => {
  const ok = planoAfiliado(0.25, 0.10)
  assert.ok(Math.abs(ok.sobraViaAfiliado! - 0.15) < 1e-9)
  assert.equal(ok.acimaDoTeto, false); assert.equal(ok.sobraBaixa, false)
  const alta = planoAfiliado(0.25, 0.20)   // teto 17%
  assert.equal(alta.acimaDoTeto, true); assert.equal(alta.sobraBaixa, true)
  const noTeto = planoAfiliado(0.25, 0.17)
  assert.equal(noTeto.acimaDoTeto, false); assert.equal(noTeto.sobraBaixa, false)
  // Mercado Livre começa em 0%: nada a alertar, a sobra não muda
  const zero = planoAfiliado(0.10, 0)
  assert.equal(zero.acimaDoTeto, false); assert.equal(zero.sobraBaixa, false); assert.equal(zero.sobraViaAfiliado, 0.10)
  assert.equal(planoAfiliado(0.25).sobraViaAfiliado, null)
})

test('recalcula quando o custo ou a taxa muda: comissão antiga passa do teto novo', () => {
  assert.equal(planoAfiliado(0.25, 0.15).acimaDoTeto, false)
  assert.equal(planoAfiliado(0.20, 0.15).acimaDoTeto, true)   // a sobra caiu para 20%: teto 12%
})

test('gramatura pelo código do pacote e chave da comissão', () => {
  assert.equal(gramasDoSku('421-O500'), 500)
  assert.equal(gramasDoSku('299-O1kg'), 1000)
  assert.equal(gramasDoSku('197-E1'), 1000)
  assert.equal(gramasDoSku('197-E250'), 250)
  assert.equal(gramasDoSku('102-O'), null)
  assert.equal(gramasDoSku('AB000927'), null)
  assert.equal(chaveComissao('shopee', 'kit0056', null, 1), 'shopee|KIT0056|0|1')
  assert.equal(chaveComissao('tiktok', '249', 500, 2), 'tiktok|249|500|2')
})
