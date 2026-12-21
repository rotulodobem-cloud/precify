// Concorrentes: recebe o que a extensão do Chrome leu nas páginas do Mercado
// Livre e da Shopee, guarda uma leitura por anúncio por dia e devolve a sobra
// que a loja teria vendendo pelo preço do concorrente. A sobra usa a mesma
// conta da tela "Precificar marketplaces" (sem Ads). Só roda no servidor.
import type { NextRequest } from 'next/server'
import db from '@/lib/db'
import { validarChaveApi } from '@/lib/apiKeys'
import { roleFromCookie } from '@/lib/auth'
import { lerConfigMkt } from '@/lib/configMkt'
import { resultado, type Canal, type ConfigMkt, type EntradaMkt } from '@/lib/precificacaoMkt'
import { gramasDoTitulo, unidadesDoTitulo } from '@/lib/concorrentesTexto'
import { lerMeusAnuncios, meuAnuncio } from '@/lib/meusAnuncios'

export type CanalConc = 'ml' | 'shopee'

/** Vale a chave de escopo "concorrentes" (extensão) ou a sessão da dona da loja (telas). */
export async function autorizado(req: NextRequest): Promise<boolean> {
  if (roleFromCookie(req.cookies.get('precify_auth')?.value) === 'admin') return true
  const chave = await validarChaveApi(req.headers.get('x-api-key'))
  return chave?.escopo === 'concorrentes'
}

// ── Limpeza do que chega ─────────────────────────────────────
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v: unknown, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null)
const int = (v: unknown, max = 1e9) => { const n = num(v, max); return n == null ? null : Math.round(n) }
const bool = (v: unknown) => (typeof v === 'boolean' ? v : null)

export interface ItemLido {
  codigo: string; titulo: string; loja: string | null; lojaId: string | null; url: string | null
  preco: number | null; precoDe: number | null
  vendidosTotal: number | null; vendidosFaixa: boolean; vendidosMes: number | null
  opinioes: number | null; nota: number | null
  patrocinado: boolean | null; full: boolean | null
  criadoEm: Date | null
  posicao: number | null; posicaoOrganica: number | null
}

/** Aceita só os campos combinados; qualquer outro dado que vier na chamada é ignorado. */
export function limparItens(bruto: unknown): ItemLido[] {
  if (!Array.isArray(bruto)) return []
  const vistos = new Set<string>()
  const itens: ItemLido[] = []
  for (const b of bruto.slice(0, 150)) {
    if (!b || typeof b !== 'object') continue
    const o = b as Record<string, unknown>
    const codigo = txt(o.codigo, 60)
    const titulo = txt(o.titulo, 300)
    if (!codigo || !titulo || !/^[A-Za-z0-9._-]+$/.test(codigo) || vistos.has(codigo)) continue
    vistos.add(codigo)
    const url = txt(o.url, 500)
    const criado = num(o.criadoEm, 4e9)
    itens.push({
      codigo, titulo,
      loja: txt(o.loja, 120) || null, lojaId: txt(String(o.lojaId ?? ''), 40) || null,
      url: /^https:\/\/([a-z0-9-]+\.)*(shopee\.com\.br|mercadolivre\.com\.br)\//.test(url) ? url : null,
      preco: num(o.preco, 1e6), precoDe: num(o.precoDe, 1e6),
      vendidosTotal: int(o.vendidosTotal), vendidosFaixa: o.vendidosFaixa === true, vendidosMes: int(o.vendidosMes),
      opinioes: int(o.opinioes), nota: num(o.nota, 5),
      patrocinado: bool(o.patrocinado), full: bool(o.full),
      criadoEm: criado && criado > 1e9 ? new Date(criado * 1000) : null,
      posicao: int(o.posicao, 10000), posicaoOrganica: int(o.posicaoOrganica, 10000),
    })
  }
  return itens
}

/** Dia de hoje no horário de Brasília, como data pura. */
export function hojeBrasil(): Date {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  return new Date(`${s}T00:00:00.000Z`)
}

// ── Custo do produto vinculado ───────────────────────────────
export interface ProdutoBase {
  sku: string; nome: string
  tipo: 'granel' | 'unidade' | 'kit'
  /** granel: custo por kg; unidade e kit: custo de uma unidade */
  custo: number | null
  /** kit e unidade: peso de uma unidade em kg (kit: soma da composição) */
  pesoKgUn: number | null
}

export async function carregarProdutos(skus: string[]): Promise<Map<string, ProdutoBase>> {
  const mapa = new Map<string, ProdutoBase>()
  const lista = [...new Set(skus.filter(Boolean))]
  if (!lista.length) return mapa
  const [produtos, kits] = await Promise.all([
    db.produto.findMany({ where: { skuPrincipal: { in: lista } }, select: { skuPrincipal: true, nome: true, unidadeCompra: true, custoAtualizado: true, custoPorKg: true, custoUnitario: true } }),
    db.kit.findMany({ where: { skuKit: { in: lista } }, select: { skuKit: true, nome: true, custoTotal: true, componentes: { select: { quantidadeGramas: true } } } }),
  ])
  for (const p of produtos) {
    const granel = p.unidadeCompra === 'kg' && /^[0-9]+$/.test(p.skuPrincipal)
    mapa.set(p.skuPrincipal, {
      sku: p.skuPrincipal, nome: p.nome, tipo: granel ? 'granel' : 'unidade',
      custo: p.custoAtualizado ?? (granel ? p.custoPorKg : p.custoUnitario) ?? null, pesoKgUn: granel ? null : 0.3,
    })
  }
  for (const k of kits) {
    const gramas = k.componentes.reduce((s, c) => s + (c.quantidadeGramas ?? 0), 0)
    mapa.set(k.skuKit, { sku: k.skuKit, nome: k.nome, tipo: 'kit', custo: k.custoTotal && k.custoTotal > 0 ? k.custoTotal : null, pesoKgUn: gramas > 0 ? gramas / 1000 : 0.3 })
  }
  return mapa
}

export interface Vinculo { sku: string; gramas: number | null; unidades: number }
export interface Sobra {
  /** R$ que sobram por venda e a mesma sobra como fração do preço (sem Ads) */
  valor: number; pct: number; semaforo: 'VERDE' | 'AMARELO' | 'VERMELHO'
  custo: number
  /** maior Ads que ainda deixa a reserva configurada */
  adsMaximo: number
  /** conta usada: Shopee, Mercado Livre Full ou Mercado Livre comum */
  conta: Canal
}

/** Custo e peso do item anunciado: o pacote inteiro, não o kg. null se falta dado. */
export function entradaDoVinculo(p: ProdutoBase | undefined, v: Vinculo): EntradaMkt | null {
  if (!p || p.custo == null || p.custo <= 0) return null
  const un = v.unidades > 0 ? v.unidades : 1
  if (p.tipo === 'granel') {
    if (!v.gramas || v.gramas <= 0) return null
    const kg = v.gramas / 1000
    return { custo: p.custo * kg * un, pesoKg: kg * un, adsML: 0, adsShopee: 0, adsTiktok: 0, entregaShopee: 'media' }
  }
  return { custo: p.custo * un, pesoKg: (p.pesoKgUn ?? 0.3) * un, adsML: 0, adsShopee: 0, adsTiktok: 0, entregaShopee: 'media' }
}

/** No Mercado Livre a conta depende do envio: Full usa a tabela do Full Super; o resto, o ML comum. */
export function calcularSobra(canal: CanalConc, full: boolean | null, preco: number | null, p: ProdutoBase | undefined, v: Vinculo, cfg: ConfigMkt): Sobra | null {
  if (!preco || preco <= 0) return null
  const e = entradaDoVinculo(p, v)
  if (!e) return null
  const conta: Canal = canal === 'shopee' ? 'shopee' : full ? 'ml' : 'mlComum'
  const r = resultado(conta, preco, e, cfg)
  return { valor: r.margem, pct: r.margemPct, semaforo: r.semaforo, custo: e.custo, adsMaximo: r.adsMaximo, conta }
}

// ── Gravar a leitura de uma busca ────────────────────────────
export interface RespostaItem {
  codigo: string
  /** é um anúncio da própria loja */
  meu: boolean
  vinculo: (Vinculo & { nome: string; tipo: ProdutoBase['tipo']; herdado: boolean }) | null
  sobra: Sobra | null
  /** por que não há sobra, em palavras para a tela */
  aviso: string | null
  vendasDia: number | null
}

/** Tira os campos vazios: uma leitura mais pobre não apaga o que outra do mesmo dia já trouxe. */
const soPreenchidos = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<T>

export async function gravarBusca(canal: CanalConc, origem: 'busca' | 'anuncio', termo: string, total: number | null, itens: ItemLido[], sugestoes: string[] | null) {
  const dia = hojeBrasil()
  const agora = new Date()
  const meus = await lerMeusAnuncios()
  const ehMeu = new Set(itens.filter(i => meuAnuncio(meus, canal, i)).map(i => i.codigo))
  const existentes = await db.concorrenteAnuncio.findMany({ where: { canal, codigo: { in: itens.map(i => i.codigo) } } })
  const porCodigo = new Map(existentes.map(a => [a.codigo, a]))

  // Produto mais vinculado entre os anúncios desta busca: vira a sugestão dos que ainda não têm vínculo
  const contagem = new Map<string, number>()
  for (const a of existentes) if (a.skuVinculo) contagem.set(a.skuVinculo, (contagem.get(a.skuVinculo) ?? 0) + 1)
  const skuDaBusca = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null

  await db.$transaction(async tx => {
    for (const i of itens) {
      const dados = { titulo: i.titulo, loja: i.loja, lojaId: i.lojaId, url: i.url, full: i.full, criadoNoCanalEm: i.criadoEm, ultimaLeitura: agora }
      const a = porCodigo.get(i.codigo)
        ? await tx.concorrenteAnuncio.update({ where: { canal_codigo: { canal, codigo: i.codigo } }, data: { ...soPreenchidos(dados), ...(ehMeu.has(i.codigo) ? { meu: true } : {}) } })
        : await tx.concorrenteAnuncio.create({ data: { canal, codigo: i.codigo, ...dados, meu: ehMeu.has(i.codigo) } })
      porCodigo.set(i.codigo, a)
      const leitura = {
        origem, preco: i.preco, precoDe: i.precoDe, vendidosTotal: i.vendidosTotal, vendidosFaixa: i.vendidosFaixa,
        vendidosMes: i.vendidosMes, opinioes: i.opinioes, nota: i.nota, patrocinado: i.patrocinado, atualizadoEm: agora,
      }
      await tx.concorrenteLeitura.upsert({
        where: { anuncioId_dia: { anuncioId: a.id, dia } },
        update: soPreenchidos(leitura), create: { anuncioId: a.id, dia, ...leitura },
      })
    }
    if (termo && origem === 'busca') {
      const organicos = itens.filter(i => !i.patrocinado).sort((a, b) => (a.posicaoOrganica ?? a.posicao ?? 9999) - (b.posicaoOrganica ?? b.posicao ?? 9999)).slice(0, 10)
      const porPosicao = [...itens].sort((a, b) => (a.posicao ?? 9999) - (b.posicao ?? 9999))
      const resumo = {
        totalResultados: total,
        patrocinadosTopo: porPosicao.slice(0, 20).filter(i => i.patrocinado).length,
        // "força" da palavra: quanto o topo orgânico vende por mês (Shopee) ou no total (ML, faixa)
        forca: organicos.reduce((s, i) => s + (i.vendidosMes ?? (canal === 'ml' ? i.vendidosTotal ?? 0 : 0)), 0),
        itens: porPosicao.map(i => ({ c: i.codigo, p: i.posicao, o: i.posicaoOrganica, ad: i.patrocinado === true, ...(ehMeu.has(i.codigo) ? { m: true } : {}) })),
        ...(sugestoes ? { sugestoes } : {}),
        atualizadoEm: agora,
      }
      await tx.concorrenteBusca.upsert({
        where: { canal_termo_dia: { canal, termo, dia } },
        update: resumo, create: { canal, termo, dia, ...resumo },
      })
    }
  }, { timeout: 30000 })

  return responder(canal, itens, porCodigo, skuDaBusca, ehMeu)
}

type AnuncioSalvo = { skuVinculo: string | null; gramasVinculo: number | null; unidadesVinculo: number | null; full: boolean | null }

async function responder(canal: CanalConc, itens: ItemLido[], porCodigo: Map<string, AnuncioSalvo>, skuDaBusca: string | null, ehMeu: Set<string>): Promise<{ itens: RespostaItem[]; skuDaBusca: string | null }> {
  // import tardio: a régua depende da calculadora completa, que por sua vez usa este arquivo
  const cfg = await (await import('@/lib/reguaCheia')).lerConfigMktComRegua().catch(() => lerConfigMkt())
  const produtos = await carregarProdutos([...new Set([...porCodigo.values()].map(a => a.skuVinculo).concat(skuDaBusca).filter((s): s is string => !!s))])
  const resp = itens.map((i): RespostaItem => {
    const a = porCodigo.get(i.codigo)
    const vendasDia = i.vendidosMes != null ? i.vendidosMes / 30 : null
    const proprio = !!a?.skuVinculo
    const sku = a?.skuVinculo ?? skuDaBusca
    if (!sku) return { codigo: i.codigo, meu: ehMeu.has(i.codigo), vinculo: null, sobra: null, aviso: null, vendasDia }
    const p = produtos.get(sku)
    if (!p) return { codigo: i.codigo, meu: ehMeu.has(i.codigo), vinculo: null, sobra: null, aviso: null, vendasDia }
    // sem vínculo próprio, a gramatura e as unidades saem do título do anúncio
    const v: Vinculo = proprio
      ? { sku, gramas: a!.gramasVinculo, unidades: a!.unidadesVinculo ?? 1 }
      : { sku, gramas: gramasDoTitulo(i.titulo), unidades: unidadesDoTitulo(i.titulo) }
    const sobra = calcularSobra(canal, i.full ?? a?.full ?? null, i.preco, p, v, cfg)
    const aviso = sobra ? null
      : p.custo == null ? 'produto sem custo no Precify'
      : p.tipo === 'granel' && !v.gramas ? 'informe a gramatura'
      : !i.preco ? 'sem preço' : null
    return { codigo: i.codigo, meu: ehMeu.has(i.codigo), vinculo: { ...v, nome: p.nome, tipo: p.tipo, herdado: !proprio }, sobra, aviso, vendasDia }
  })
  return { itens: resp, skuDaBusca }
}

/** Grava o vínculo de um ou mais anúncios com um produto da loja. */
export async function gravarVinculo(canal: CanalConc, codigos: string[], v: Vinculo | null) {
  await db.concorrenteAnuncio.updateMany({
    where: { canal, codigo: { in: codigos } },
    data: v ? { skuVinculo: v.sku, gramasVinculo: v.gramas, unidadesVinculo: v.unidades } : { skuVinculo: null, gramasVinculo: null, unidadesVinculo: null },
  })
}

/** Produtos e kits para escolher no vínculo. */
export async function buscarProdutos(q: string) {
  const termos = q.trim().split(/\s+/).filter(Boolean).slice(0, 5)
  if (!termos.length) return []
  const filtroP = { AND: termos.map(t => ({ OR: [{ nome: { contains: t, mode: 'insensitive' as const } }, { skuPrincipal: { contains: t, mode: 'insensitive' as const } }] })) }
  const filtroK = { AND: termos.map(t => ({ OR: [{ nome: { contains: t, mode: 'insensitive' as const } }, { skuKit: { contains: t, mode: 'insensitive' as const } }] })) }
  const [ps, ks] = await Promise.all([
    db.produto.findMany({ where: { status: 'ativo', ...filtroP }, select: { skuPrincipal: true, nome: true, unidadeCompra: true }, take: 12, orderBy: { nome: 'asc' } }),
    db.kit.findMany({ where: { status: 'ativo', ...filtroK }, select: { skuKit: true, nome: true }, take: 6, orderBy: { nome: 'asc' } }),
  ])
  return [
    ...ps.filter(p => !/^KIT/i.test(p.skuPrincipal)).map(p => ({ sku: p.skuPrincipal, nome: p.nome, tipo: p.unidadeCompra === 'kg' && /^[0-9]+$/.test(p.skuPrincipal) ? 'granel' as const : 'unidade' as const })),
    ...ks.map(k => ({ sku: k.skuKit, nome: k.nome, tipo: 'kit' as const })),
  ]
}
