// Concorrentes: os anúncios que a extensão já leu, com o preço de agora, o da
// leitura anterior e a sobra que a loja teria vendendo por aquele preço.
//  GET        → todos os anúncios lidos nos últimos 90 dias
//  GET ?id=   → histórico dia a dia de um anúncio
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { lerConfigMktComRegua } from '@/lib/reguaCheia'
import { calcularSobra, carregarProdutos, type CanalConc, type Vinculo } from '@/lib/concorrentes'
import { gramasDoTitulo, unidadesDoTitulo } from '@/lib/concorrentesTexto'

export const dynamic = 'force-dynamic'

const diaTxt = (d: Date) => d.toISOString().slice(0, 10)
const DIA_MS = 86400000

export async function GET(req: NextRequest) {
  const id = new URL(req.url).searchParams.get('id')

  if (id) {
    const a = await db.concorrenteAnuncio.findUnique({ where: { id }, select: { leituras: { orderBy: { dia: 'asc' } } } })
    if (!a) return NextResponse.json({ error: 'Anúncio não encontrado.' }, { status: 404 })
    return NextResponse.json({
      historico: a.leituras.map(l => ({
        dia: diaTxt(l.dia), preco: l.preco, precoDe: l.precoDe, vendidosTotal: l.vendidosTotal, vendidosFaixa: l.vendidosFaixa,
        vendidosMes: l.vendidosMes, opinioes: l.opinioes, nota: l.nota, patrocinado: l.patrocinado,
      })),
    })
  }

  const desde = new Date(Date.now() - 90 * DIA_MS)
  const anuncios = await db.concorrenteAnuncio.findMany({
    where: { ultimaLeitura: { gte: desde } },
    select: {
      id: true, canal: true, codigo: true, titulo: true, loja: true, url: true, full: true, meu: true,
      skuVinculo: true, gramasVinculo: true, unidadesVinculo: true,
      leituras: { where: { dia: { gte: desde } }, orderBy: { dia: 'desc' }, select: { dia: true, preco: true, vendidosTotal: true, vendidosFaixa: true, vendidosMes: true, opinioes: true, nota: true } },
    },
  })
  const [cfg, produtos] = await Promise.all([
    lerConfigMktComRegua(),
    carregarProdutos(anuncios.map(a => a.skuVinculo).filter((s): s is string => !!s)),
  ])

  const linhas = anuncios.flatMap(a => {
    const u = a.leituras[0]
    if (!u) return []
    // leitura anterior com preço, para mostrar se subiu ou baixou
    const ant = a.leituras.slice(1).find(l => l.preco != null) ?? null
    const p = a.skuVinculo ? produtos.get(a.skuVinculo) : undefined
    const gramas = a.skuVinculo ? a.gramasVinculo ?? null : gramasDoTitulo(a.titulo)
    const unidades = a.skuVinculo ? a.unidadesVinculo ?? 1 : unidadesDoTitulo(a.titulo)
    const v: Vinculo | null = a.skuVinculo ? { sku: a.skuVinculo, gramas, unidades } : null
    const sobra = v && (a.canal === 'ml' || a.canal === 'shopee') ? calcularSobra(a.canal as CanalConc, a.full, u.preco, p, v, cfg) : null
    const kg = gramas && gramas > 0 ? (gramas / 1000) * (unidades > 0 ? unidades : 1) : null

    // vendas por dia: a diferença do contador entre duas leituras quando ele é exato; senão, o mês da Shopee
    const base = a.leituras.slice(1).reverse().find(l => l.vendidosTotal != null && !l.vendidosFaixa)
    let vendasDia: number | null = null
    if (base && u.vendidosTotal != null && !u.vendidosFaixa) {
      const dias = Math.round((u.dia.getTime() - base.dia.getTime()) / DIA_MS)
      if (dias > 0 && u.vendidosTotal >= base.vendidosTotal!) vendasDia = (u.vendidosTotal - base.vendidosTotal!) / dias
    }
    if (vendasDia == null && u.vendidosMes != null) vendasDia = u.vendidosMes / 30

    return [{
      id: a.id, canal: a.canal, titulo: a.titulo, loja: a.loja, url: a.url, full: a.full, meu: a.meu,
      sku: a.skuVinculo, produto: p?.nome ?? null, gramas, unidades,
      preco: u.preco, precoKg: u.preco != null && kg ? u.preco / kg : null,
      precoAnterior: ant?.preco ?? null, diaAnterior: ant ? diaTxt(ant.dia) : null,
      vendidosMes: u.vendidosMes, vendidosTotal: u.vendidosTotal, vendidosFaixa: u.vendidosFaixa, vendasDia,
      opinioes: u.opinioes, nota: u.nota,
      dia: diaTxt(u.dia), dias: a.leituras.length,
      sobra: sobra ? { valor: sobra.valor, pct: sobra.pct, semaforo: sobra.semaforo } : null,
    }]
  })
  return NextResponse.json({ anuncios: linhas })
}
