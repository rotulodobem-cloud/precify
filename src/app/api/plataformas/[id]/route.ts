import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { numeroForm } from '@/lib/kits'

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const b = await req.json().catch(() => ({}))
  const comissao = numeroForm(b.comissaoPct)
  if (comissao == null) return NextResponse.json({ error: 'Informe a comissão, por exemplo 0,14 para 14%.' }, { status: 400 })
  try {
    // o imposto não é editado aqui: vem de Configurações e vale para todas
    const p = await db.plataforma.update({
      where: { id: params.id },
      data: {
        nome: typeof b.nome === 'string' && b.nome.trim() ? b.nome.trim() : undefined,
        comissaoPct: comissao,
        taxaFixa: numeroForm(b.taxaFixa) ?? 0,
        custoFrete: numeroForm(b.custoFrete) ?? 0,
        custoColeta: numeroForm(b.custoColeta) ?? 0,
        custoEmbalagem: numeroForm(b.custoEmbalagem) ?? 0,
        corHex: b.corHex || '#64748b', observacoes: b.observacoes || null, ativa: b.ativa ?? true,
      },
    })
    return NextResponse.json(p)
  } catch (e) {
    console.error('[plataformas]', e)
    return NextResponse.json({ error: 'Não foi possível salvar a plataforma. Confira os campos e tente de novo.' }, { status: 500 })
  }
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  await db.plataforma.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
