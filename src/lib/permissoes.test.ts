import { test } from 'node:test'
import assert from 'node:assert'
import { funcionarioAbreTela, funcionarioChamaRota } from './permissoes'

test('funcionário abre só compras, importar, precificar marketplaces e palavras-chave', () => {
  for (const t of ['/compras', '/importar', '/precificar-marketplaces', '/palavras-chave']) assert.equal(funcionarioAbreTela(t), true, t)
  for (const t of ['/', '/preco-cheio', '/precificar', '/analise-precos', '/promocoes', '/afiliados', '/configuracoes', '/chaves-api', '/produtos', '/kits', '/painel-marketplaces', '/compras-secretas']) assert.equal(funcionarioAbreTela(t), false, t)
})

test('funcionário lança compras e consulta, mas não muda parâmetros nem vê o resto', () => {
  assert.equal(funcionarioChamaRota('/api/compras', 'POST'), true)
  assert.equal(funcionarioChamaRota('/api/compras/dashboard', 'GET'), true)
  assert.equal(funcionarioChamaRota('/api/importar/confirmar', 'POST'), true)
  assert.equal(funcionarioChamaRota('/api/precificar', 'GET'), true)
  assert.equal(funcionarioChamaRota('/api/precificar-mkt/config', 'GET'), true)
  assert.equal(funcionarioChamaRota('/api/concorrentes/palavras', 'GET'), true)
  assert.equal(funcionarioChamaRota('/api/auth/logout', 'POST'), true)
  for (const [rota, metodo] of [
    ['/api/precificar-mkt/config', 'PUT'], ['/api/precificar/config', 'GET'], ['/api/precificar/config', 'PUT'], ['/api/afiliados', 'PUT'],
    ['/api/preco-cheio', 'GET'], ['/api/preco-cheio/pin', 'POST'], ['/api/preco-cheio/dre', 'GET'], ['/api/auth/funcionario', 'GET'], ['/api/auth/funcionario', 'PUT'],
    ['/api/configuracao/imposto', 'PUT'], ['/api/chaves-api', 'GET'], ['/api/exportar', 'GET'], ['/api/dashboard', 'GET'], ['/api/rentabilidade', 'GET'],
    ['/api/produtos/242', 'PUT'], ['/api/kits', 'POST'], ['/api/perguntar', 'POST'], ['/api/shopee/status', 'GET'], ['/api/comprasx', 'GET'],
  ] as const) assert.equal(funcionarioChamaRota(rota, metodo), false, `${metodo} ${rota}`)
})
