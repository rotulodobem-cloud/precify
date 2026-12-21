// Precificação "cheia": o preço paga o custo, os gastos variáveis do canal, a
// parte dos gastos fixos da empresa e ainda deixa a margem de lucro desejada.
// O fixo entra de forma global, como % do faturamento, e NÃO é rateado produto
// a produto. Sem banco: pode ser testado sozinho e roda também na tela.

export type CanalId = 'fisica' | 'online' | 'ml' | 'shopee' | 'tiktok'
export const CANAIS_CHEIO: { id: CanalId; nome: string }[] = [
  { id: 'fisica', nome: 'Loja física' }, { id: 'online', nome: 'Loja online' },
  { id: 'ml', nome: 'Mercado Livre Full' }, { id: 'shopee', nome: 'Shopee' }, { id: 'tiktok', nome: 'TikTok Shop' },
]

/** Gastos variáveis de um canal: só percentuais do preço, mais um custo em R$ por unidade vendida. */
export interface VariaveisCanal {
  pagamento: number; comissao: number; frete: number; perda: number; vendedor: number
  /** anúncio (Ads) do canal, como % do preço de venda */
  anuncio: number
  /** R$ por unidade (tarifa fixa do canal, embalagem do pedido); soma ao custo na fórmula */
  custoUn: number
}
export const CAMPOS_VARIAVEIS: { chave: keyof VariaveisCanal; rotulo: string; tipo: 'pct' | 'reais' }[] = [
  { chave: 'pagamento', rotulo: 'Taxa de meio de pagamento', tipo: 'pct' },
  { chave: 'comissao', rotulo: 'Comissão e taxas do canal', tipo: 'pct' },
  { chave: 'anuncio', rotulo: 'Anúncio', tipo: 'pct' },
  { chave: 'frete', rotulo: 'Frete subsidiado pela loja', tipo: 'pct' },
  { chave: 'perda', rotulo: 'Perda no fracionamento', tipo: 'pct' },
  { chave: 'vendedor', rotulo: 'Comissão de vendedor', tipo: 'pct' },
  { chave: 'custoUn', rotulo: 'Custo variável por unidade (R$)', tipo: 'reais' },
]

/** Soma dos percentuais variáveis de um canal, já com o Simples. */
export const variavelDoCanal = (v: VariaveisCanal, simples: number) => simples + v.pagamento + v.comissao + (v.anuncio || 0) + v.frete + v.perda + v.vendedor

export interface ItemCheio { custo: number; qtdMes: number }

export interface Negocio {
  /** soma de custo × quantidade de todos os produtos, por mês */
  custoTotal: number
  fixos: number
  variavelMedio: number
  margem: number
  /** null quando variáveis + margem passam de 100%: a conta não fecha */
  faturamentoNecessario: number | null
  pctFixos: number | null
  /** faturamento necessário ÷ custo total: preço rápido de um produto novo = custo × markup global */
  markupGlobal: number | null
}

export function negocio(itens: ItemCheio[], fixos: number, variavelMedio: number, margem: number): Negocio {
  const custoTotal = itens.reduce((s, i) => s + i.custo * i.qtdMes, 0)
  const den = 1 - (variavelMedio + margem)
  const fat = den > 1e-9 && custoTotal + fixos > 0 ? (custoTotal + fixos) / den : null
  return {
    custoTotal, fixos, variavelMedio, margem,
    faturamentoNecessario: fat,
    pctFixos: fat ? fixos / fat : null,
    markupGlobal: fat && custoTotal > 0 ? fat / custoTotal : null,
  }
}

/** Linha de publicidade do DRE: aparece na lista só como informação e fica fora da soma (o anúncio entra como % por canal). */
export const DRE_PUBLICIDADE = 100
/** Total dos gastos fixos que entram na conta. */
export const somaFixos = (fixos: { valor: number; dre?: number }[]) => fixos.reduce((s, f) => s + (f.dre === DRE_PUBLICIDADE ? 0 : f.valor), 0)

/**
 * Com um faturamento esperado informado, o % de fixos é gastos fixos ÷ esse faturamento, e o markup
 * global sai desse %. Sem ele, vale a conta do faturamento necessário.
 */
export function comFaturamentoEsperado(n: Negocio, esperado: number | null | undefined): Negocio {
  if (!esperado || !(esperado > 0)) return n
  const pctFixos = n.fixos / esperado
  const den = 1 - (n.variavelMedio + pctFixos + n.margem)
  return { ...n, pctFixos, markupGlobal: den > 1e-9 ? 1 / den : null }
}

/** Denominador da fórmula no canal. Zero ou negativo = não existe preço que feche a conta cheia. */
export const denominador = (variavelPct: number, pctFixos: number, margem: number) => 1 - (variavelPct + pctFixos + margem)

/** Preço do produto no canal; null quando a conta cheia não fecha. */
export function precoCheio(custo: number, custoUn: number, variavelPct: number, pctFixos: number, margem: number): number | null {
  const den = denominador(variavelPct, pctFixos, margem)
  return den > 1e-9 ? (custo + custoUn) / den : null
}

/** Markup mínimo da empresa no canal: abaixo dele, o preço não entrega a margem desejada. */
export const markupMinimo = (variavelPct: number, pctFixos: number, margem: number) => {
  const den = denominador(variavelPct, pctFixos, margem)
  return den > 1e-9 ? 1 / den : null
}

export interface Simulacao {
  /** margem de contribuição: preço − custo − variáveis */
  mcValor: number; mcPct: number
  /** margem de lucro: contribuição menos a parte dos fixos */
  lucroPct: number
  markup: number | null
}

/** Modo inverso: dado o preço que o mercado aceita, quanto sobra. */
export function simular(preco: number, custo: number, custoUn: number, variavelPct: number, pctFixos: number): Simulacao | null {
  if (!(preco > 0)) return null
  const mcValor = preco - custo - custoUn - preco * variavelPct
  const mcPct = mcValor / preco
  return { mcValor, mcPct, lucroPct: mcPct - pctFixos, markup: custo > 0 ? preco / custo : null }
}

export type AlertaCheio = 'contribuicao_negativa' | 'markup_baixo' | 'abaixo_da_meta' | null

/** Alerta do preço atual. Produto estratégico fica abaixo de propósito e só alerta se der prejuízo direto. */
export function alertaDoPreco(s: Simulacao | null, minimo: number | null, estrategico: boolean): AlertaCheio {
  if (!s) return null
  if (s.mcValor < 0) return 'contribuicao_negativa'
  if (estrategico || s.markup == null) return null
  if (s.markup < 2) return 'markup_baixo'
  if (minimo != null && s.markup < minimo - 1e-9) return 'abaixo_da_meta'
  return null
}

export interface MiniDre {
  faturamento: number; cmv: number; variaveis: number
  contribuicao: number; contribuicaoPct: number
  fixos: number; lucro: number; lucroPct: number
}

/** Prova: com todos os produtos no preço calculado (pelo variável médio), o lucro tem que dar a margem desejada. */
export function miniDre(n: Negocio): MiniDre | null {
  if (n.faturamentoNecessario == null) return null
  const faturamento = n.faturamentoNecessario
  const variaveis = faturamento * n.variavelMedio
  const contribuicao = faturamento - n.custoTotal - variaveis
  const lucro = contribuicao - n.fixos
  return { faturamento, cmv: n.custoTotal, variaveis, contribuicao, contribuicaoPct: contribuicao / faturamento, fixos: n.fixos, lucro, lucroPct: lucro / faturamento }
}

/** Variável médio do negócio: cada canal pesa pela parte que tem no faturamento. */
export function variavelMedio(variavelPorCanal: Record<CanalId, number>, participacao: Record<CanalId, number>): number {
  const total = CANAIS_CHEIO.reduce((s, c) => s + (participacao[c.id] || 0), 0)
  if (total <= 0) return variavelPorCanal.online
  return CANAIS_CHEIO.reduce((s, c) => s + variavelPorCanal[c.id] * ((participacao[c.id] || 0) / total), 0)
}
