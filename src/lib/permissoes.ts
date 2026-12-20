// O que o login de funcionário pode abrir. Tudo o que não está nesta lista é
// negado: uma tela ou rota nova nasce fechada para o funcionário até alguém
// liberar aqui. Sem banco e sem Node: roda também no middleware.

/** Telas do funcionário: lançar compras, precificar marketplaces e ver palavras-chave. */
export const TELAS_FUNCIONARIO = ['/compras', '/importar', '/precificar-marketplaces', '/palavras-chave']
export const INICIO_FUNCIONARIO = '/compras'

const LER = ['GET'], LANCAR = ['GET', 'POST', 'PUT', 'DELETE']
const ROTAS_FUNCIONARIO: [RegExp, string[]][] = [
  [/^\/api\/auth\/(login|logout)$/, ['GET', 'POST']],
  // compras: lançar, corrigir, importar, fornecedores, nomes no fornecedor, pedidos e lotes
  [/^\/api\/compras(\/|$)/, LANCAR],
  [/^\/api\/importar(\/|$)/, ['GET', 'POST']],
  [/^\/api\/fornecedores(\/|$)/, ['GET', 'POST']],
  [/^\/api\/aliases(\/|$)/, LANCAR],
  [/^\/api\/pedidos(\/|$)/, LANCAR],
  [/^\/api\/lotes(\/|$)/, ['GET', 'POST']],
  [/^\/api\/produtos(\/|$)/, LER],
  [/^\/api\/busca(\/|$)/, LER],
  // precificar marketplaces: usa a calculadora, mas não muda parâmetros nem comissão de afiliado
  [/^\/api\/precificar$/, LER],
  [/^\/api\/precificar-mkt\/config$/, LER],
  [/^\/api\/afiliados$/, LER],
  // palavras-chave: só consulta
  [/^\/api\/concorrentes\/palavras$/, LER],
]

export const funcionarioAbreTela = (pathname: string) => TELAS_FUNCIONARIO.some(t => pathname === t || pathname.startsWith(t + '/'))
export const funcionarioChamaRota = (pathname: string, metodo: string) =>
  ROTAS_FUNCIONARIO.some(([padrao, metodos]) => padrao.test(pathname) && metodos.includes(metodo.toUpperCase()))
