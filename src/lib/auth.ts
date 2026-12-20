// Dois perfis: a dona da loja (admin, vê tudo) e o funcionário, que só lança compras,
// usa a calculadora de marketplaces e vê palavras-chave (lista em lib/permissoes.ts).
export type Role = 'admin' | 'funcionario'

export function cookieValueForRole(role: Role): string | null {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret) return null
  return `${secret}|${role}`
}

export function roleFromCookie(value: string | undefined): Role | null {
  if (!value) return null
  if (value === cookieValueForRole('admin')) return 'admin'
  if (value === cookieValueForRole('funcionario')) return 'funcionario'
  return null
}
