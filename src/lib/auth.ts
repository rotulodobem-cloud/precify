// Dois perfis: a dona da loja (admin, vê tudo) e o funcionário, que só lança compras,
// usa a calculadora de marketplaces e vê palavras-chave (lista em lib/permissoes.ts).
//
// O cookie do admin segue o formato antigo. O do funcionário é uma sessão
// aleatória ("f.<token>"), conferida no banco (lib/loginFuncionario.ts): não
// carrega segredo nenhum, vence em 12 horas e deixa de valer quando o login do
// funcionário é trocado ou removido.
export type Role = 'admin' | 'funcionario'

export const COOKIE_AUTH = 'precify_auth'
export const PREFIXO_FUNCIONARIO = 'f.'

export function cookieValueForRole(role: 'admin'): string | null {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret) return null
  return `${secret}|${role}`
}

/** Só reconhece o admin. A sessão do funcionário precisa do banco: use sessaoFuncionarioValida. */
export function roleFromCookie(value: string | undefined): 'admin' | null {
  if (!value) return null
  return value === cookieValueForRole('admin') ? 'admin' : null
}

/** O cookie tem o formato de uma sessão de funcionário? (não diz se ela ainda vale) */
export const pareceSessaoFuncionario = (value: string | undefined): value is string =>
  !!value && value.startsWith(PREFIXO_FUNCIONARIO) && /^f\.[0-9a-f]{64}$/.test(value)
