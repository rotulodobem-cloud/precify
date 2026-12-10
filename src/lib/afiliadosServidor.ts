// Afiliados no servidor: guarda a comissão que a loja decidiu oferecer em cada
// anúncio e monta a lista resumo (teto, aberta e direcionada por produto e canal).
// As comissões ficam num JSON da tabela Configuracao (chave "afiliado_comissoes").
import db from '@/lib/db'
import { lerConfigMkt } from '@/lib/configMkt'
import { resultado, type Canal } from '@/lib/precificacaoMkt'
import { carregarProdutos, entradaDoVinculo } from '@/lib/concorrentes'
import { lerMeusAnuncios } from '@/lib/meusAnuncios'
import { gramasDoTitulo, unidadesDoTitulo } from '@/lib/concorrentesTexto'
import { planoAfiliado, gramasDoSku, chaveComissao, type PlanoAfiliado } from '@/lib/afiliado'

const CHAVE = 'afiliado_comissoes'
export const CANAIS_AFILIADO: Canal[] = ['shopee', 'tiktok', 'ml', 'mlComum']

export async function lerComissoes(): Promise<Record<string, number>> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE } })
  if (!l) return {}
  try {
    const j = JSON.parse(l.valor) as Record<string, unknown>
    return Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 0.9)) as Record<string, number>
  } catch { return {} }
}

/** Grava (ou apaga, com null) a comissão de um produto num canal. */
export async function salvarComissao(canal: string, sku: string, gramas: number | null, unidades: number, comissao: number | null) {
  if (!CANAIS_AFILIADO.includes(canal as Canal)) throw new Error('Canal inválido.')
  if (!sku.trim()) throw new Error('Produto inválido.')
  if (comissao != null && (!Number.isFinite(comissao) || comissao < 0 || comissao > 0.9)) throw new Error('Comissão inválida: digite a porcentagem, por exemplo 8.')
  const mapa = await lerComissoes()
  const k = chaveComissao(canal, sku.trim(), gramas, unidades)
  if (comissao == null) delete mapa[k]; else mapa[k] = Math.round(comissao * 1e4) / 1e4
  const valor = JSON.stringify(mapa)
  await db.configuracao.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor, descricao: 'Comissão de afiliado cadastrada por produto e canal' } })
  return mapa
}

export interface LinhaAfiliado {
  canal: Canal
  /** de onde veio o preço */
  origemPreco: 'anuncio' | 'venda' | 'referencia_shopee'
  codigo: string | null
  sku: string; gramas: number | null; unidades: number
  titulo: string; produto: string | null
  preco: number
  plano: PlanoAfiliado | null
  /** por que não deu para calcular */
  aviso: string | null
}

/** Lista resumo: cada anúncio próprio, no preço em que está hoje, com o teto e as sugestões. */
export async function montarResumo(): Promise<{ linhas: LinhaAfiliado[]; comissoes: Record<string, number> }> {
  const [cfg, meus, comissoes] = await Promise.all([lerConfigMkt(), lerMeusAnuncios(), lerComissoes()])

  const lista: { canal: Canal; origemPreco: LinhaAfiliado['origemPreco']; codigo: string | null; skuAnuncio: string; titulo: string; preco: number }[] = []
  for (const [codigo, a] of meus.ml) {
    if (!a.ativo || !a.sku || !a.preco) continue
    lista.push({ canal: a.full ? 'ml' : 'mlComum', origemPreco: 'anuncio', codigo, skuAnuncio: a.sku, titulo: a.titulo ?? a.sku, preco: a.preco })
  }
  for (const s of meus.shopeePrecos) {
    lista.push({ canal: 'shopee', origemPreco: 'venda', codigo: s.codigo, skuAnuncio: s.sku, titulo: s.titulo ?? s.sku, preco: s.preco })
    // o TikTok Shop não tem os anúncios ligados ao sistema: usa o preço da Shopee como referência
    lista.push({ canal: 'tiktok', origemPreco: 'referencia_shopee', codigo: null, skuAnuncio: s.sku, titulo: s.titulo ?? s.sku, preco: s.preco })
  }

  const base = (sku: string) => sku.split('-')[0].trim()
  const produtos = await carregarProdutos([...new Set(lista.map(l => base(l.skuAnuncio)))])

  const linhas = lista.map((l): LinhaAfiliado => {
    const sku = base(l.skuAnuncio)
    const p = produtos.get(sku) ?? produtos.get(sku.toUpperCase())
    const gramas = p?.tipo === 'granel' ? (gramasDoTitulo(l.titulo) ?? gramasDoSku(l.skuAnuncio)) : null
    // código de kit já é o kit inteiro; nos demais, "Kit 2", "2 unidades" no título multiplicam
    const unidades = p?.tipo === 'kit' ? 1 : unidadesDoTitulo(l.titulo)
    const comum = { canal: l.canal, origemPreco: l.origemPreco, codigo: l.codigo, sku, gramas, unidades, titulo: l.titulo, produto: p?.nome ?? null, preco: l.preco }
    if (!p) return { ...comum, plano: null, aviso: 'produto sem cadastro no Precify' }
    const e = entradaDoVinculo(p, { sku, gramas, unidades })
    if (!e) return { ...comum, plano: null, aviso: p.custo == null ? 'produto sem custo no Precify' : 'não achei a gramatura do pacote' }
    const r = resultado(l.canal, l.preco, e, cfg)
    const salva = comissoes[chaveComissao(l.canal, sku, gramas, unidades)]
    // Mercado Livre começa em 0% (lá quem paga o afiliado é o próprio ML, a confirmar)
    const comissao = salva ?? (l.canal === 'ml' || l.canal === 'mlComum' ? 0 : null)
    return { ...comum, plano: planoAfiliado(r.sobraAntesAds, comissao, cfg.reservaAds), aviso: null }
  })

  // um produto/pacote por canal: se há mais de um anúncio igual, fica o de menor sobra (o mais apertado)
  const unicas = new Map<string, LinhaAfiliado>()
  for (const l of linhas) {
    const k = chaveComissao(l.canal, l.sku, l.gramas, l.unidades)
    const atual = unicas.get(k)
    if (!atual || (l.plano && (!atual.plano || l.plano.sobra < atual.plano.sobra))) unicas.set(k, l)
  }
  return { linhas: [...unicas.values()].sort((a, b) => a.titulo.localeCompare(b.titulo)), comissoes }
}
