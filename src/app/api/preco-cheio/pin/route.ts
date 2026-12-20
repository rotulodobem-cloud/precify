// PIN da Calculadora completa.
//  GET    → o PIN já existe? este navegador está liberado?
//  POST   → { pin } entra; { pin, criar: true } cria o PIN no primeiro acesso
//  PUT    → { atual, novo } troca o PIN
//  DELETE → tranca de novo neste navegador
import { NextRequest, NextResponse } from 'next/server'
import { COOKIE_PIN, VALIDADE_S, criarPin, entrar, trocarPin, liberado, pinDefinido, type Resultado } from '@/lib/pinCheio'

export const dynamic = 'force-dynamic'

function responder(r: Resultado, req: NextRequest) {
  if (!r.ok) return NextResponse.json({ error: r.erro }, { status: r.status })
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE_PIN, r.cookie, { httpOnly: true, sameSite: 'strict', secure: new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https', maxAge: VALIDADE_S, path: '/' })
  return res
}

export async function GET(req: NextRequest) {
  return NextResponse.json({ definido: await pinDefinido(), liberado: await liberado(req.cookies.get(COOKIE_PIN)?.value) })
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  return responder(b?.criar === true ? await criarPin(b.pin) : await entrar(b?.pin), req)
}

export async function PUT(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  return responder(await trocarPin(b?.atual, b?.novo), req)
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE_PIN, '', { httpOnly: true, maxAge: 0, path: '/' })
  return res
}
