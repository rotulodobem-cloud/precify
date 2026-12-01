// Recebe da extensão do Chrome o que foi lido numa busca e devolve a sobra de cada anúncio.
import { NextRequest, NextResponse } from 'next/server'
import { autorizado, gravarBusca, limparItens } from '@/lib/concorrentes'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!(await autorizado(req))) return NextResponse.json({ error: 'Chave de acesso inválida. Confira a chave nas opções da extensão.' }, { status: 401 })
  const b = await req.json().catch(() => null)
  const canal = b?.canal === 'ml' || b?.canal === 'shopee' ? b.canal : null
  if (!canal) return NextResponse.json({ error: 'Canal inválido.' }, { status: 400 })
  const itens = limparItens(b.itens)
  if (!itens.length) return NextResponse.json({ error: 'Nenhum anúncio lido.' }, { status: 400 })
  const termo = typeof b.termo === 'string' ? b.termo.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120) : ''
  const total = typeof b.total === 'number' && Number.isFinite(b.total) && b.total >= 0 ? Math.round(b.total) : null
  const sugestoes = Array.isArray(b.sugestoes) ? b.sugestoes.filter((s: unknown) => typeof s === 'string').slice(0, 30).map((s: string) => s.slice(0, 120)) : null
  try {
    const origem = b.origem === 'anuncio' ? 'anuncio' : 'busca'
    return NextResponse.json(await gravarBusca(canal, origem, termo, total, itens, sugestoes))
  } catch (e) {
    console.error('[concorrentes/leituras]', e)
    return NextResponse.json({ error: 'Não foi possível guardar a leitura.' }, { status: 500 })
  }
}
