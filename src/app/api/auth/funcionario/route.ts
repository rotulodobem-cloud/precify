// Login do funcionário: só a dona da loja (admin) vê, cria, troca ou remove.
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { roleFromCookie } from '@/lib/auth'
import { usuarioFuncionario, definirFuncionario, removerFuncionario } from '@/lib/loginFuncionario'

export const dynamic = 'force-dynamic'

const ehAdmin = () => roleFromCookie(cookies().get('precify_auth')?.value) === 'admin'
const negado = () => NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

export async function GET() {
  if (!ehAdmin()) return negado()
  return NextResponse.json({ usuario: await usuarioFuncionario() })
}

export async function PUT(req: NextRequest) {
  if (!ehAdmin()) return negado()
  const b = await req.json().catch(() => ({}))
  try {
    return NextResponse.json({ usuario: await definirFuncionario(b?.usuario, b?.senha) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}

export async function DELETE() {
  if (!ehAdmin()) return negado()
  await removerFuncionario()
  return NextResponse.json({ usuario: null })
}
