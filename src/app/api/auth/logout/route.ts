import { NextRequest, NextResponse } from 'next/server'
import { fecharSessaoFuncionario } from '@/lib/loginFuncionario'

export async function POST(req: NextRequest) {
  // sessão de funcionário é apagada também no servidor
  await fecharSessaoFuncionario(req.cookies.get('precify_auth')?.value).catch(() => {})
  const res = NextResponse.json({ ok: true })
  res.cookies.set('precify_auth', '', { path: '/', maxAge: 0 })
  return res
}
