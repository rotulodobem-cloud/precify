// Gastos fixos pelo DRE do Farol: média mensal dos últimos 3 meses fechados.
// Só devolve os números; quem decide gravar é a pessoa, na tela.
import { NextRequest, NextResponse } from 'next/server'
import { lerFixosDoDre } from '@/lib/precoCheioServidor'
import { COOKIE_PIN, liberado } from '@/lib/pinCheio'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!(await liberado(req.cookies.get(COOKIE_PIN)?.value))) return NextResponse.json({ error: 'Digite o PIN da Calculadora completa.', pin: true }, { status: 401 })
  try {
    return NextResponse.json(await lerFixosDoDre())
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 })
  }
}
