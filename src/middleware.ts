import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { roleFromCookie, pareceSessaoFuncionario, COOKIE_AUTH, type Role } from '@/lib/auth'
import { funcionarioAbreTela, funcionarioChamaRota, INICIO_FUNCIONARIO } from '@/lib/permissoes'

// Sessão de funcionário: o middleware não fala com o banco, então pergunta à rota
// /api/auth/sessao. A resposta fica guardada por 20 segundos para não consultar a
// cada clique; é esse o prazo máximo para uma sessão revogada deixar de valer.
const CACHE_MS = 20_000
const sessoes = new Map<string, { ok: boolean; ate: number }>()

// Endereço do próprio servidor para a conferência. Sempre fixo: o endereço que vem no
// pedido (cabeçalho Host) pode ser forjado e nunca é usado aqui. Se o servidor não
// responder nesse endereço, a sessão não vale.
const INTERNO = (process.env.PRECIFY_INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, '')

async function sessaoValida(cookie: string): Promise<boolean> {
  const guardada = sessoes.get(cookie)
  if (guardada && guardada.ate > Date.now()) return guardada.ok
  let ok = false
  try {
    const r = await fetch(`${INTERNO}/api/auth/sessao`, { headers: { cookie: `${COOKIE_AUTH}=${cookie}` }, cache: 'no-store' })
    if (r.ok) ok = (await r.json()).ok === true
  } catch { /* sem resposta: não vale */ }
  if (sessoes.size > 200) sessoes.clear()
  sessoes.set(cookie, { ok, ate: Date.now() + CACHE_MS })
  return ok
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isApi = pathname.startsWith('/api')
  const isPublic = pathname === '/login'
    || pathname === '/api/auth/login'
    || pathname === '/api/auth/logout'
    || pathname === '/api/auth/sessao' // só responde se o cookie recebido é uma sessão válida
    || pathname === '/api/gestao' // API pública -- autenticada por chave própria, não por cookie (ver route.ts)
    || pathname.startsWith('/api/concorrentes/ext/') // extensão do Chrome -- chave de escopo "concorrentes" ou sessão (ver lib/concorrentes.ts)

  if (isPublic) return NextResponse.next()

  const cookie = request.cookies.get(COOKIE_AUTH)?.value
  let role: Role | null = roleFromCookie(cookie)
  if (!role && pareceSessaoFuncionario(cookie) && (await sessaoValida(cookie))) role = 'funcionario'

  if (!role) {
    if (isApi) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // funcionário: só o que está liberado em lib/permissoes.ts; o resto é negado
  if (role === 'funcionario') {
    if (isApi) {
      if (!funcionarioChamaRota(pathname, request.method)) return NextResponse.json({ error: 'Seu login não tem acesso a isso.' }, { status: 403 })
    } else if (!funcionarioAbreTela(pathname)) {
      return NextResponse.redirect(new URL(INICIO_FUNCIONARIO, request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next|favicon.ico).*)'],
}
