// Comissão de afiliado.
//  GET               → lista resumo (cada anúncio próprio com teto, aberta e direcionada) + comissões cadastradas
//  GET ?so=comissoes → só as comissões cadastradas (a calculadora usa)
//  PUT               → grava ou apaga a comissão de um produto num canal
import { NextRequest, NextResponse } from 'next/server'
import { lerComissoes, montarResumo, salvarComissao } from '@/lib/afiliadosServidor'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    if (new URL(req.url).searchParams.get('so') === 'comissoes') return NextResponse.json({ comissoes: await lerComissoes() })
    return NextResponse.json(await montarResumo())
  } catch (e) {
    console.error('[afiliados]', e)
    return NextResponse.json({ error: 'Não foi possível montar a lista de afiliados.' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const b = await req.json().catch(() => null)
  if (!b || typeof b.canal !== 'string' || typeof b.sku !== 'string') return NextResponse.json({ error: 'Informe o canal e o produto.' }, { status: 400 })
  const gramas = typeof b.gramas === 'number' && b.gramas > 0 ? b.gramas : null
  const unidades = typeof b.unidades === 'number' && b.unidades > 0 ? b.unidades : 1
  const comissao = b.comissao === null ? null : Number(b.comissao)
  try {
    return NextResponse.json({ comissoes: await salvarComissao(b.canal, b.sku, gramas, unidades, comissao) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
