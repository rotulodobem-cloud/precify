import { NextRequest, NextResponse } from 'next/server'
import { salvarConfigMkt } from '@/lib/configMkt'
import { lerConfigMktComRegua } from '@/lib/reguaCheia'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await lerConfigMktComRegua())
}

export async function PUT(req: NextRequest) {
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'Envie os parâmetros.' }, { status: 400 })
  try {
    await salvarConfigMkt(corpo)
    return NextResponse.json(await lerConfigMktComRegua())
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
