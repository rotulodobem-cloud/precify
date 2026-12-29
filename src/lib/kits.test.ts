import { test } from 'node:test'
import assert from 'node:assert'
import { numeroForm, ehGranel } from './kits'

test('numeroForm aceita vírgula, ponto e vazio sem quebrar o salvamento', () => {
  assert.equal(numeroForm('0,80'), 0.8)
  assert.equal(numeroForm('0.80'), 0.8)
  assert.equal(numeroForm('1.234,50'), 1234.5)
  assert.equal(numeroForm(' 250 '), 250)
  assert.equal(numeroForm(2), 2)
  assert.equal(numeroForm(''), null)
  assert.equal(numeroForm('abc'), null)
  assert.equal(numeroForm(undefined), null)
  assert.equal(numeroForm(NaN), null)
})

test('granel de verdade é só o produto por quilo com código numérico', () => {
  assert.equal(ehGranel('242', 'kg'), true)
  assert.equal(ehGranel('CP000295', 'kg'), false)
  assert.equal(ehGranel('242', 'unidade'), false)
})
