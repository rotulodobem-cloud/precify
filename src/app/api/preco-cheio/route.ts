// Precificação cheia (com gastos fixos).
//  GET → configuração + dados do negócio (produtos com custo, quantidade e preço atual; participação dos canais)
//  PUT → grava gastos fixos, variáveis por canal, margem, participação e produtos estratégicos
import { NextRequest, NextResponse } from 'next/server'
import { dadosDoNegocio, salvarConfigCheio } from '@/lib/precoCheioServidor'
import { ErroFarol } from '@/lib/giroEstoque'
import { COOKIE_PIN, liberado } from '@/lib/pinCheio'

const semPin = () => NextResponse.json({ error: 'Digite o PIN da Calculadora completa.', pin: true }, { status: 401 })

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!(await liberado(req.cookies.get(COOKIE_PIN)?.value))) return semPin()
  try {
    return NextResponse.json(await dadosDoNegocio())
  } catch (e) {
    if (e instanceof ErroFarol) return NextResponse.json({ error: e.mensagem }, { status: 503 })
    console.error('[preco-cheio]', e)
    return NextResponse.json({ error: 'Não foi possível montar a calculadora.' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  if (!(await liberado(req.cookies.get(COOKIE_PIN)?.value))) return semPin()
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Envie os dados.' }, { status: 400 })
  try {
    return NextResponse.json({ config: await salvarConfigCheio(b) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
