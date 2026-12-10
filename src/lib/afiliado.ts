// Comissão de afiliado: quanto dá para oferecer sem comer a margem. A comissão
// é paga só nas vendas que vieram por afiliado, então NÃO entra no preço: o
// preço continua calculado sem ela. Sem banco: pode ser testado sozinho.

/** Abaixo disto de sobra (antes de anúncio), o produto não vai para afiliado. */
export const SOBRA_MINIMA_AFILIADO = 0.12
/** Uma venda via afiliado precisa deixar pelo menos isto. */
export const RESERVA_AFILIADO = 0.08

export interface PlanoAfiliado {
  /** sobra antes de anúncio, como fração do preço */
  sobra: number
  /** maior comissão possível: sobra − reserva (nunca negativo) */
  teto: number
  liberar: boolean
  /** sugestões em % inteiro, arredondadas para baixo */
  aberta: number        // qualquer afiliado: metade do teto
  direcionada: number   // criador escolhido: o teto
  /** comissão cadastrada (fração) e o que sobra numa venda que veio por afiliado */
  comissao: number | null
  sobraViaAfiliado: number | null
  /** a comissão cadastrada passou do teto: baixar */
  acimaDoTeto: boolean
  /** a venda via afiliado deixa menos que a reserva */
  sobraBaixa: boolean
}

// folga para o arredondamento de ponto flutuante não derrubar 8,0000001% para 7%
const paraBaixo = (fracao: number) => Math.max(0, Math.floor(fracao * 100 + 1e-9))

export function planoAfiliado(sobraAntesAds: number, comissao: number | null = null, reserva = RESERVA_AFILIADO): PlanoAfiliado {
  const teto = Math.max(0, sobraAntesAds - reserva)
  const liberar = sobraAntesAds >= SOBRA_MINIMA_AFILIADO - 1e-9
  const c = comissao != null && comissao >= 0 ? comissao : null
  const sobraVia = c != null ? sobraAntesAds - c : null
  return {
    sobra: sobraAntesAds, teto, liberar,
    aberta: liberar ? paraBaixo(teto / 2) : 0,
    direcionada: liberar ? paraBaixo(teto) : 0,
    comissao: c, sobraViaAfiliado: sobraVia,
    acimaDoTeto: c != null && c > 0 && c > teto + 1e-9,
    sobraBaixa: sobraVia != null && c! > 0 && sobraVia < reserva - 1e-9,
  }
}

/** Gramatura pelo código do pacote ("421-O500" → 500, "299-O1kg" → 1000, "197-E1" → 1000). null se não der para saber. */
export function gramasDoSku(sku: string): number | null {
  const sufixo = sku.split('-')[1]
  if (!sufixo) return null
  const kg = sufixo.match(/(\d+(?:[.,]\d+)?)\s*kg/i)
  if (kg) return Math.round(parseFloat(kg[1].replace(',', '.')) * 1000)
  const n = sufixo.match(/^[A-Za-z]*(\d+)$/)
  if (!n) return null
  const v = parseInt(n[1], 10)
  return v <= 5 ? v * 1000 : v
}

/** Chave de uma comissão cadastrada: canal + produto + pacote. */
export const chaveComissao = (canal: string, sku: string, gramas: number | null, unidades: number) =>
  `${canal}|${sku.toUpperCase()}|${gramas ? Math.round(gramas) : 0}|${unidades > 0 ? unidades : 1}`
