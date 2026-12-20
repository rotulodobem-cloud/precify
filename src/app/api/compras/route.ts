import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { round2 } from '@/lib/calculos'
import { saveCompra } from '@/lib/saveCompra'

// compras com muitos itens fazem várias queries sequenciais por item; o limite padrão da Vercel estoura
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const q          = searchParams.get('q')
  const fornecedor = searchParams.get('fornecedor')
  const status     = searchParams.get('status')
  const dataInicio = searchParams.get('dataInicio')
  const dataFim    = searchParams.get('dataFim')

  const where: Record<string, unknown> = {}
  if (q) where.OR = [{ skuPrincipal: { contains: q, mode: 'insensitive' } }, { nomeProduto: { contains: q, mode: 'insensitive' } }]
  if (fornecedor) where.fornecedor = { contains: fornecedor, mode: 'insensitive' }
  if (status) where.statusVariacao = status
  if (dataInicio || dataFim) {
    where.dataCompra = {}
    if (dataInicio) (where.dataCompra as Record<string,unknown>).gte = new Date(dataInicio)
    if (dataFim) {
      const fim = new Date(dataFim)
      fim.setHours(23, 59, 59, 999)
      ;(where.dataCompra as Record<string,unknown>).lte = fim
    }
  }

  const compras = await db.compra.findMany({
    where,
    include: { produto: { select: { nome: true, categoria: true } } },
    orderBy: { dataCompra: 'desc' },
    take: 500,
  })
  return NextResponse.json(compras)
}

interface ItemCompra {
  skuPrincipal: string; nomeProduto: string; quantidade: string | number; custoTotal: string | number
  outrosCustos?: string | number; precoVenda?: string | number
}

export async function POST(req: NextRequest) {
  const b = await req.json()
  const itens: ItemCompra[] = b.itens ?? []

  if (!b.fornecedor) return NextResponse.json({ error: 'Fornecedor é obrigatório' }, { status: 400 })
  if (!itens.length) return NextResponse.json({ error: 'Adicione ao menos um produto' }, { status: 400 })
  for (const it of itens) {
    if (!it.skuPrincipal || !it.nomeProduto || !it.quantidade || !it.custoTotal)
      return NextResponse.json({ error: 'SKU, produto, quantidade e custo total são obrigatórios em cada item' }, { status: 400 })
  }

  // Trava 1: o código vale sempre em maiúsculas e sem espaços, e usa o cadastro que já existe
  for (const it of itens) {
    const limpo = String(it.skuPrincipal).replace(/\s+/g, '').toUpperCase()
    const existente = await db.produto.findFirst({ where: { skuPrincipal: { equals: limpo, mode: 'insensitive' } }, select: { skuPrincipal: true } })
    it.skuPrincipal = existente?.skuPrincipal ?? limpo
  }

  // Trava 2: custo que mudou mais de 3 vezes em relação à última compra não sobe sem a pessoa
  // conferir a nota. Nada é gravado enquanto houver crítica sem confirmação.
  const confirmados = new Set<string>(Array.isArray(b.confirmados) ? b.confirmados.map((s: unknown) => String(s)) : [])
  const criticas = []
  for (const it of itens) {
    const qtd = parseFloat(String(it.quantidade)), total = parseFloat(String(it.custoTotal))
    if (!(qtd > 0) || !(total > 0)) return NextResponse.json({ error: `Quantidade e custo total de "${it.nomeProduto}" precisam ser maiores que zero.` }, { status: 400 })
    const ultima = await db.compra.findFirst({ where: { skuPrincipal: it.skuPrincipal }, orderBy: { dataCompra: 'desc' }, select: { custoUnitario: true, dataCompra: true, quantidade: true, fornecedor: true } })
    if (!ultima || !(ultima.custoUnitario > 0)) continue
    const custo = round2(total / qtd)
    const vezes = custo / ultima.custoUnitario
    if ((vezes >= 3 || vezes <= 1 / 3) && !confirmados.has(it.skuPrincipal)) {
      criticas.push({
        sku: it.skuPrincipal, produto: it.nomeProduto, custoLancado: custo, quantidade: qtd, custoTotal: total,
        ultimoCusto: ultima.custoUnitario, ultimaData: ultima.dataCompra, ultimaQuantidade: ultima.quantidade, ultimoFornecedor: ultima.fornecedor,
        subiu: vezes >= 3, vezes: vezes >= 3 ? vezes : 1 / vezes,
      })
    }
  }
  if (criticas.length) return NextResponse.json({ error: 'Confira os valores destacados antes de salvar.', criticas }, { status: 409 })

  const freteTotal = parseFloat(b.frete ?? 0)
  const somaCusto  = itens.reduce((s, it) => s + parseFloat(String(it.custoTotal)), 0)

  const compras = []
  for (const it of itens) {
    const custoItem = parseFloat(String(it.custoTotal))
    const freteItem = freteTotal > 0 && somaCusto > 0 ? round2(freteTotal * (custoItem / somaCusto)) : 0
    const compra = await saveCompra({
      dataCompra: b.dataCompra || new Date().toISOString(),
      skuPrincipal: it.skuPrincipal, nomeProduto: it.nomeProduto,
      fornecedor: b.fornecedor,
      quantidade: parseFloat(String(it.quantidade)), custoTotal: custoItem,
      frete: freteItem, outrosCustos: parseFloat(String(it.outrosCustos ?? 0)),
      precoVenda: it.precoVenda ? parseFloat(String(it.precoVenda)) : null,
      numeroNF: b.numeroNF || undefined, numeroPedido: b.numeroPedido || undefined,
    })
    compras.push(compra)
  }

  return NextResponse.json(compras, { status: 201 })
}
