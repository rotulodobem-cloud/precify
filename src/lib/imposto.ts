// Imposto Simples: um valor só para a empresa toda. Fica gravado nos parâmetros
// da loja/site, nos dos marketplaces e no cadastro de cada plataforma, e mudar
// em qualquer um desses lugares atualiza os outros. Só roda no servidor.
import db from '@/lib/db'

export const IMPOSTO_MAX = 0.5

export function validarImposto(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0 || n > IMPOSTO_MAX) {
    throw new Error('Imposto inválido: digite a porcentagem, por exemplo 8,5.')
  }
  return Math.round(n * 1e6) / 1e6
}

/** Grava o imposto em todos os lugares que o usam. */
export async function sincronizarImposto(valor: number) {
  const v = validarImposto(valor)
  await db.$transaction(async tx => {
    await tx.configuracao.upsert({
      where: { chave: 'precificar_imposto' },
      update: { valor: String(v) },
      create: { chave: 'precificar_imposto', valor: String(v), descricao: 'Precificação loja e site' },
    })
    const mkt = await tx.configuracao.findUnique({ where: { chave: 'mkt_config' } })
    if (mkt) {
      let cfg: Record<string, unknown> = {}
      try { cfg = JSON.parse(mkt.valor) } catch { /* JSON estragado: regrava só o imposto */ }
      await tx.configuracao.update({ where: { chave: 'mkt_config' }, data: { valor: JSON.stringify({ ...cfg, imposto: v }) } })
    } else {
      // sem parâmetros salvos ainda: os outros campos continuam no padrão
      await tx.configuracao.create({ data: { chave: 'mkt_config', valor: JSON.stringify({ imposto: v }), descricao: 'Precificação de marketplaces' } })
    }
    await tx.plataforma.updateMany({ data: { impostoPct: v } })
  })
  return v
}
