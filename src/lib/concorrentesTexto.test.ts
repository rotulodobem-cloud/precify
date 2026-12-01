import { test } from 'node:test'
import assert from 'node:assert'
import { gramasDoTitulo, unidadesDoTitulo } from './concorrentesTexto'

test('gramatura do título', () => {
  assert.equal(gramasDoTitulo('Semente de Chia 500g Premium'), 500)
  assert.equal(gramasDoTitulo('Chia 1kg a granel'), 1000)
  assert.equal(gramasDoTitulo('Chia 1,5 Kg'), 1500)
  assert.equal(gramasDoTitulo('Psyllium 250 gr'), 250)
  assert.equal(gramasDoTitulo('Linhaça dourada 200 gramas'), 200)
  assert.equal(gramasDoTitulo('Kit 2 Chia 500g'), 500)
  assert.equal(gramasDoTitulo('Óleo de coco 200ml'), null)
  assert.equal(gramasDoTitulo('Chia em grãos natural'), null)
})

test('unidades do título', () => {
  assert.equal(unidadesDoTitulo('Kit 2 Chia 500g'), 2)
  assert.equal(unidadesDoTitulo('Kit com 3 Semente de Chia 1kg'), 3)
  assert.equal(unidadesDoTitulo('2x 500g Chia'), 2)
  assert.equal(unidadesDoTitulo('Chia 500g 4 unidades'), 4)
  assert.equal(unidadesDoTitulo('Chia 500g'), 1)
  assert.equal(unidadesDoTitulo('Kit 500g Chia e Linhaça'), 1)
  assert.equal(unidadesDoTitulo('Kit Chia e Linhaça'), 1)
})
