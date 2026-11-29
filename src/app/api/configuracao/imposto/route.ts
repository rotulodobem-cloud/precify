// Imposto Simples da empresa: um valor só para loja, site, marketplaces e plataformas.
import { NextRequest, NextResponse } from 'next/server'
import { lerConfigLoja } from '@/lib/configLoja'
import { sincronizarImposto } from '@/lib/imposto'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ imposto: (await lerConfigLoja()).imposto })
}

export async function PUT(req: NextRequest) {
  const b = await req.json().catch(() => null)
  try {
    return NextResponse.json({ imposto: await sincronizarImposto(Number(b?.imposto)) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
