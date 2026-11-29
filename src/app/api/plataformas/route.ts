import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { numeroForm } from '@/lib/kits'
import { lerConfigLoja } from '@/lib/configLoja'

export async function GET() {
  const p = await db.plataforma.findMany({ orderBy: { nome: 'asc' } })
  return NextResponse.json(p)
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  if (!b.nome?.trim()) return NextResponse.json({ error: "Informe o nome da plataforma." }, { status: 400 })
  const comissao = numeroForm(b.comissaoPct)
  if (comissao == null) return NextResponse.json({ error: "Informe a comissão, por exemplo 0,14 para 14%." }, { status: 400 })
  try {
    // o imposto vem de Configurações: é um só para a empresa
    const imposto = (await lerConfigLoja()).imposto
    const p = await db.plataforma.create({
      data: {
        nome: b.nome.trim(), slug: b.slug || b.nome.trim().toLowerCase().replace(/s/g, "_"),
        comissaoPct: comissao,
        taxaFixa: numeroForm(b.taxaFixa) ?? 0,
        custoFrete: numeroForm(b.custoFrete) ?? 0,
        custoColeta: numeroForm(b.custoColeta) ?? 0,
        custoEmbalagem: numeroForm(b.custoEmbalagem) ?? 0,
        impostoPct: imposto,
        corHex: b.corHex || "#64748b",
        observacoes: b.observacoes || null,
      },
    })
    return NextResponse.json(p, { status: 201 })
  } catch (e) {
    console.error("[plataformas]", e)
    return NextResponse.json({ error: "Não foi possível salvar a plataforma. Confira os campos e tente de novo." }, { status: 500 })
  }
}
