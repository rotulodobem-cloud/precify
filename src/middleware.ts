import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { roleFromCookie } from '@/lib/auth'
import { funcionarioAbreTela, funcionarioChamaRota, INICIO_FUNCIONARIO } from '@/lib/permissoes'

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isApi = pathname.startsWith('/api')
  const isPublic = pathname === '/login'
    || pathname === '/api/auth/login'
    || pathname === '/api/auth/logout'
    || pathname === '/api/gestao' // API pública -- autenticada por chave própria, não por cookie (ver route.ts)
    || pathname.startsWith('/api/concorrentes/ext/') // extensão do Chrome -- chave de escopo "concorrentes" ou sessão (ver lib/concorrentes.ts)

  if (isPublic) return NextResponse.next()

  const role = roleFromCookie(request.cookies.get('precify_auth')?.value)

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
