// Diz se o cookie recebido é de uma sessão de funcionário ainda válida. O
// middleware não fala com o banco, então pergunta aqui. Não devolve dado nenhum
// além de sim ou não, e só sobre o cookie de quem perguntou.
import { NextRequest, NextResponse } from 'next/server'
import { sessaoFuncionarioValida } from '@/lib/loginFuncionario'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const ok = await sessaoFuncionarioValida(req.cookies.get('precify_auth')?.value).catch(() => false)
  return NextResponse.json({ ok }, { headers: { 'Cache-Control': 'no-store' } })
}
