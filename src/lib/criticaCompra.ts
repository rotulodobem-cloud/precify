// Travas do lançamento de compras, usadas no lançamento manual e nas importações:
// código sempre em maiúsculas e sem espaço, e crítica quando o custo muda mais
// de 3 vezes em relação à última compra (quase sempre é quantidade errada).
import db from '@/lib/db'

export const LIMITE_SALTO = 3

export interface CriticaCusto {
  sku: string; produto: string
  custoLancado: number; quantidade: number; custoTotal: number
  ultimoCusto: number; ultimaData: Date; ultimaQuantidade: number; ultimoFornecedor: string
  subiu: boolean; vezes: number
}

/** Código limpo, apontando para o cadastro que já existe (sem diferenciar maiúscula de minúscula). */
export async function skuDoCadastro(digitado: string): Promise<string> {
  const limpo = String(digitado).replace(/\s+/g, '').toUpperCase()
  const existente = await db.produto.findFirst({ where: { skuPrincipal: { equals: limpo, mode: 'insensitive' } }, select: { skuPrincipal: true } })
  return existente?.skuPrincipal ?? limpo
}

/** Devolve a crítica quando o custo lançado está mais de 3 vezes acima ou abaixo da última compra; senão, null. */
export async function criticarCusto(sku: string, produto: string, quantidade: number, custoTotal: number): Promise<CriticaCusto | null> {
  if (!(quantidade > 0) || !(custoTotal > 0)) return null
  const ultima = await db.compra.findFirst({ where: { skuPrincipal: sku }, orderBy: { dataCompra: 'desc' }, select: { custoUnitario: true, dataCompra: true, quantidade: true, fornecedor: true } })
  if (!ultima || !(ultima.custoUnitario > 0)) return null
  const custo = Math.round((custoTotal / quantidade) * 100) / 100
  const vezes = custo / ultima.custoUnitario
  if (vezes < LIMITE_SALTO && vezes > 1 / LIMITE_SALTO) return null
  return {
    sku, produto, custoLancado: custo, quantidade, custoTotal,
    ultimoCusto: ultima.custoUnitario, ultimaData: ultima.dataCompra, ultimaQuantidade: ultima.quantidade, ultimoFornecedor: ultima.fornecedor,
    subiu: vezes >= LIMITE_SALTO, vezes: vezes >= LIMITE_SALTO ? vezes : 1 / vezes,
  }
}

export const textoDaCritica = (c: CriticaCusto) =>
  `${c.produto} (${c.sku}): lançado R$ ${c.custoLancado.toFixed(2).replace('.', ',')}, na última compra foi R$ ${c.ultimoCusto.toFixed(2).replace('.', ',')} ` +
  `(${c.vezes.toFixed(1).replace('.', ',')} vezes ${c.subiu ? 'mais caro' : 'mais barato'}). Confira a quantidade na nota.`
