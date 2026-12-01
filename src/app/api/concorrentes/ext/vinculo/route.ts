// Liga anúncios de concorrentes a um produto (ou kit) da loja.
//  - um anúncio: grava a gramatura e as unidades informadas;
//  - a busca toda ("todos": true): só os anúncios ainda sem vínculo, com a
//    gramatura e as unidades lidas do título de cada um.
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { autorizado, carregarProdutos, gravarVinculo } from '@/lib/concorrentes'
import { gramasDoTitulo, unidadesDoTitulo } from '@/lib/concorrentesTexto'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!(await autorizado(req))) return NextResponse.json({ error: 'Chave de acesso inválida.' }, { status: 401 })
  const b = await req.json().catch(() => null)
  const canal = b?.canal === 'ml' || b?.canal === 'shopee' ? b.canal : null
  const codigos: string[] = Array.isArray(b?.codigos) ? b.codigos.filter((c: unknown) => typeof c === 'string' && /^[A-Za-z0-9._-]{1,60}$/.test(c)).slice(0, 150) : []
  if (!canal || !codigos.length) return NextResponse.json({ error: 'Informe o canal e os anúncios.' }, { status: 400 })

  try {
    if (b.sku === null) { await gravarVinculo(canal, codigos, null); return NextResponse.json({ ok: true }) }
    const sku = typeof b.sku === 'string' ? b.sku.trim() : ''
    const produto = (await carregarProdutos([sku])).get(sku)
    if (!produto) return NextResponse.json({ error: 'Produto não encontrado no Precify.' }, { status: 404 })

    if (b.todos === true) {
      const anuncios = await db.concorrenteAnuncio.findMany({ where: { canal, codigo: { in: codigos }, skuVinculo: null }, select: { id: true, titulo: true } })
      await db.$transaction(anuncios.map(a => db.concorrenteAnuncio.update({
        where: { id: a.id },
        data: { skuVinculo: sku, gramasVinculo: produto.tipo === 'granel' ? gramasDoTitulo(a.titulo) : null, unidadesVinculo: unidadesDoTitulo(a.titulo) },
      })))
      return NextResponse.json({ ok: true, vinculados: anuncios.length })
    }

    const gramas = typeof b.gramas === 'number' && b.gramas > 0 && b.gramas <= 50000 ? b.gramas : null
    const unidades = typeof b.unidades === 'number' && b.unidades > 0 && b.unidades <= 100 ? b.unidades : 1
    if (produto.tipo === 'granel' && !gramas) return NextResponse.json({ error: 'Informe a gramatura do pacote (ex.: 500).' }, { status: 400 })
    await gravarVinculo(canal, codigos, { sku, gramas: produto.tipo === 'granel' ? gramas : null, unidades })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[concorrentes/vinculo]', e)
    return NextResponse.json({ error: 'Não foi possível gravar o vínculo.' }, { status: 500 })
  }
}
