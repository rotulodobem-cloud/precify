import { NextRequest, NextResponse } from 'next/server'
import { salvarConfigLoja } from '@/lib/configLoja'
import { lerConfigLojaComRegua } from '@/lib/reguaCheia'

export const dynamic = 'force-dynamic'

const canalDe = (req: NextRequest) => (new URL(req.url).searchParams.get('canal') === 'online' ? 'online' as const : 'fisica' as const)

export async function GET(req: NextRequest) {
  return NextResponse.json(await lerConfigLojaComRegua(false, canalDe(req)))
}

export async function PUT(req: NextRequest) {
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'Envie os parâmetros.' }, { status: 400 })
  try {
    await salvarConfigLoja(corpo)
    return NextResponse.json(await lerConfigLojaComRegua(false, canalDe(req)))
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
