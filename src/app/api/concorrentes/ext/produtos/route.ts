// Busca de produtos e kits da loja, para vincular a um anúncio de concorrente.
import { NextRequest, NextResponse } from 'next/server'
import { autorizado, buscarProdutos } from '@/lib/concorrentes'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!(await autorizado(req))) return NextResponse.json({ error: 'Chave de acesso inválida.' }, { status: 401 })
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80)
  return NextResponse.json({ produtos: await buscarProdutos(q) })
}
