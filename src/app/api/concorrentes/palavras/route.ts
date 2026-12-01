// Palavras-chave: o que ficou guardado das buscas abertas com a extensão.
//  GET                       → uma linha por palavra (última leitura e a anterior)
//  GET ?canal=shopee&termo=  → detalhe: histórico por dia, topo da busca, palavras dos títulos e sugestões
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { palavrasDosLideres } from '@/lib/palavrasTitulo'

export const dynamic = 'force-dynamic'

interface ItemBusca { c: string; p: number | null; o: number | null; ad?: boolean; m?: boolean }
const itensDe = (j: unknown): ItemBusca[] => (Array.isArray(j) ? (j as ItemBusca[]).filter(i => i && typeof i.c === 'string') : [])
/** Melhor posição da loja na busca: geral e sem contar patrocinados. */
function minhaPosicao(itens: ItemBusca[]) {
  const meus = itens.filter(i => i.m)
  if (!meus.length) return { posicao: null, organica: null }
  const pos = meus.map(i => i.p).filter((p): p is number => p != null)
  const org = meus.map(i => i.o).filter((p): p is number => p != null)
  return { posicao: pos.length ? Math.min(...pos) : null, organica: org.length ? Math.min(...org) : null }
}
const diaTxt = (d: Date) => d.toISOString().slice(0, 10)

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const canal = sp.get('canal'), termo = sp.get('termo')

  if (canal && termo) {
    const leituras = await db.concorrenteBusca.findMany({ where: { canal, termo }, orderBy: { dia: 'desc' }, take: 90 })
    if (!leituras.length) return NextResponse.json({ error: 'Palavra não encontrada.' }, { status: 404 })
    const ultima = leituras[0]
    const itens = itensDe(ultima.itens).sort((a, b) => (a.p ?? 9999) - (b.p ?? 9999))
    const topo = itens.slice(0, 20)
    const anuncios = await db.concorrenteAnuncio.findMany({
      where: { canal, codigo: { in: topo.map(i => i.c) } },
      select: { codigo: true, titulo: true, loja: true, url: true, full: true, leituras: { where: { dia: ultima.dia }, select: { preco: true, vendidosTotal: true, vendidosMes: true, vendidosFaixa: true, opinioes: true } } },
    })
    const porCodigo = new Map(anuncios.map(a => [a.codigo, a]))
    const linhas = topo.flatMap(i => {
      const a = porCodigo.get(i.c)
      if (!a) return []
      const l = a.leituras[0]
      return [{ codigo: i.c, posicao: i.p, organica: i.o, patrocinado: !!i.ad, meu: !!i.m, titulo: a.titulo, loja: a.loja, url: a.url, full: a.full,
        preco: l?.preco ?? null, vendidosTotal: l?.vendidosTotal ?? null, vendidosMes: l?.vendidosMes ?? null, vendidosFaixa: l?.vendidosFaixa ?? false, opinioes: l?.opinioes ?? null }]
    })
    const lideres = linhas.filter(l => !l.patrocinado && !l.meu).slice(0, 10)
    const meuTitulo = linhas.find(l => l.meu)?.titulo ?? null
    const sugestoes = leituras.map(l => l.sugestoes).find(s => Array.isArray(s) && s.length) ?? []
    return NextResponse.json({
      canal, termo, meuTitulo,
      historico: leituras.map(l => ({ dia: diaTxt(l.dia), forca: l.forca, total: l.totalResultados, patrocinadosTopo: l.patrocinadosTopo, ...minhaPosicao(itensDe(l.itens)) })).reverse(),
      topo: linhas,
      palavras: palavrasDosLideres(lideres.map(l => l.titulo), meuTitulo),
      sugestoes,
    })
  }

  const todas = await db.concorrenteBusca.findMany({ orderBy: { dia: 'desc' }, take: 3000, select: { canal: true, termo: true, dia: true, totalResultados: true, patrocinadosTopo: true, forca: true, itens: true } })
  const grupos = new Map<string, typeof todas>()
  for (const b of todas) {
    const k = `${b.canal}|${b.termo}`
    const g = grupos.get(k); if (g) g.push(b); else grupos.set(k, [b])
  }
  const palavras = [...grupos.values()].map(g => {
    const [u, ant] = g
    const eu = minhaPosicao(itensDe(u.itens)), euAntes = ant ? minhaPosicao(itensDe(ant.itens)) : null
    return {
      canal: u.canal, termo: u.termo, dia: diaTxt(u.dia), dias: g.length,
      total: u.totalResultados, patrocinadosTopo: u.patrocinadosTopo,
      forca: u.forca, forcaAnterior: ant?.forca ?? null,
      posicao: eu.posicao, organica: eu.organica, posicaoAnterior: euAntes?.posicao ?? null,
    }
  })
  return NextResponse.json({ palavras })
}
