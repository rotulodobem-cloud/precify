// Régua da Calculadora completa aplicada às telas de loja e site (Precificar,
// Análise de preços e Promoções). A margem dessas telas continua sendo a de
// contribuição; o que muda são as linhas de corte:
//   mínimo  = a parte dos gastos fixos (abaixo disso o produto não paga a estrutura)
//   meta    = gastos fixos + margem de lucro desejada
//   atenção = o meio do caminho (metade do lucro desejado)
// Só roda no servidor.
import { lerConfigLoja } from '@/lib/configLoja'
import { dadosDoNegocio, lerConfigCheio } from '@/lib/precoCheioServidor'
import { CANAIS_CHEIO, comFaturamentoEsperado, negocio, somaFixos, variavelDoCanal, variavelMedio, type CanalId } from '@/lib/precoCheio'
import type { ConfigLoja } from '@/lib/precificacaoLoja'
import { lerConfigMkt } from '@/lib/configMkt'
import type { ConfigMkt } from '@/lib/precificacaoMkt'

/** `anuncio` = % de anúncio do canal olhado (loja física ou site), que entra como taxa sobre o preço */
export interface Regua { fixos: number; lucro: number; anuncio: number }
export type CanalLoja = 'fisica' | 'online'
/** Config da loja com as linhas de corte da Calculadora completa. `fixos` e `lucro` só vêm quando a régua foi calculada. */
export type ConfigLojaRegua = ConfigLoja & Partial<Regua>

// A parte pesada (vendas e custos de todos os produtos, participação dos canais) fica 10 minutos guardada;
// os gastos fixos e a margem são lidos a cada chamada, para valer assim que forem salvos.
const VALIDADE_MS = 10 * 60 * 1000
let base: { em: number; custoTotal: number; simples: number; participacao: Record<CanalId, number> | null } | null = null

export async function lerRegua(forcar = false, canal: CanalLoja = 'fisica'): Promise<Regua | null> {
  try {
    if (forcar || !base || Date.now() - base.em > VALIDADE_MS) {
      const d = await dadosDoNegocio()
      base = { em: Date.now(), custoTotal: d.produtos.reduce((s, p) => s + p.custo * p.qtdMes, 0), simples: d.simples, participacao: d.participacaoFarol }
    }
    const cfg = await lerConfigCheio()
    const varCanal = Object.fromEntries(CANAIS_CHEIO.map(c => [c.id, variavelDoCanal(cfg.canais[c.id], base!.simples)])) as Record<CanalId, number>
    const part = cfg.participacaoManual ?? base.participacao ?? { fisica: 50, online: 15, ml: 20, shopee: 14, tiktok: 1 }
    const n = comFaturamentoEsperado(negocio([{ custo: base.custoTotal, qtdMes: 1 }], somaFixos(cfg.fixos), variavelMedio(varCanal, part), cfg.margem), cfg.faturamentoEsperado)
    if (n.pctFixos == null || !(n.pctFixos > 0) || n.pctFixos + cfg.margem >= 0.85) return null
    return { fixos: n.pctFixos, lucro: cfg.margem, anuncio: cfg.canais[canal].anuncio || 0 }
  } catch {
    return null
  }
}

/** Sem a régua (Farol fora do ar, conta que não fecha) valem os percentuais antigos dos parâmetros. */
export async function lerConfigLojaComRegua(forcar = false, canal: CanalLoja = 'fisica'): Promise<ConfigLojaRegua> {
  const [cfg, r] = await Promise.all([lerConfigLoja(), lerRegua(forcar, canal)])
  if (!r) return cfg
  return { ...cfg, minimo: r.fixos, atencao: r.fixos + r.lucro / 2, meta: r.fixos + r.lucro, fixos: r.fixos, lucro: r.lucro, anuncio: r.anuncio }
}

/**
 * Config dos marketplaces com a régua da Calculadora completa, já somada por canal.
 * Vai só o resultado (meta, mínimo, reserva e teto de anúncio): a lista de gastos fixos não sai daqui.
 */
export async function lerConfigMktComRegua(): Promise<ConfigMkt> {
  const [cfg, r, cheio] = await Promise.all([lerConfigMkt(), lerRegua(), lerConfigCheio().catch(() => null)])
  if (!r || !cheio) return cfg
  const anuncio = { ml: cheio.canais.ml.anuncio || 0, shopee: cheio.canais.shopee.anuncio || 0, tiktok: cheio.canais.tiktok.anuncio || 0 }
  const soma = (extra: number) => ({ ml: r.fixos + extra + anuncio.ml, shopee: r.fixos + extra + anuncio.shopee, tiktok: r.fixos + extra + anuncio.tiktok })
  return { ...cfg, regua: { meta: soma(r.lucro), piso: soma(0), anuncio, reserva: r.fixos } }
}
