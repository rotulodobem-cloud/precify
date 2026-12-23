// Precificação cheia no servidor: guarda os gastos fixos, os variáveis por canal e
// a margem desejada (JSON na tabela Configuracao, chave "preco_cheio") e junta os
// dados do negócio: custo e quantidade vendida de cada produto, participação de
// cada canal no faturamento e preço atual.
import db from '@/lib/db'
import { lerConfigLoja } from '@/lib/configLoja'
import { lerConfigMkt } from '@/lib/configMkt'
import { montarSugestoes, lerPrecosFarol, lerRentabilidade } from '@/lib/giroEstoque'
import { CANAIS_CHEIO, DRE_PUBLICIDADE, type CanalId, type VariaveisCanal } from '@/lib/precoCheio'
import { lerMeusAnuncios } from '@/lib/meusAnuncios'
import { carregarProdutos, entradaDoVinculo } from '@/lib/concorrentes'
import { gramasDoTitulo, unidadesDoTitulo } from '@/lib/concorrentesTexto'
import { gramasDoSku } from '@/lib/afiliado'

const CHAVE = 'preco_cheio'

/** `dre` = linha do DRE do Farol de onde o valor vem (100 publicidade, 110 fixos dos canais, 120 compartilhados, 130 a classificar) */
export interface GastoFixo { nome: string; valor: number; dre?: number }
export const LINHAS_DRE = [110, 120, 100, 130]

export interface FixosDoDre {
  inicio: string; fim: string; receita_mes: number | null; linhas: { ordem: number; linha: string; media_mes: number }[]
  /** "planejado" = o Farol já entrega o custo fixo planejado, pronto para uso (sem ajuste manual por cima) */
  origem?: string | null
  /** anúncio planejado de cada canal, como fração da venda do próprio canal */
  ads?: Partial<Record<CanalId, number>> | null
  total_fixo?: number | null; pct_fixo?: number | null
}
const ADS_DO_FAROL: Record<string, CanalId> = { site: 'online', ml: 'ml', shopee: 'shopee', tiktok: 'tiktok', loja: 'fisica' }
/** Último dia do mês de uma data (o Farol manda o fim do período como o dia 1º do último mês). */
const fimDoMes = (d: string) => (/^\d{4}-\d{2}-01$/.test(d) ? new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10) : d)

/** Gastos fixos que o Farol entrega (consulta só de leitura): o custo fixo planejado ou, no formato antigo, a média dos 3 meses fechados. */
export async function lerFixosDoDre(): Promise<FixosDoDre> {
  const { FAROL_URL, FAROL_ANON_KEY, FAROL_CHAVE_LEITURA } = process.env
  if (!FAROL_URL || !FAROL_ANON_KEY || !FAROL_CHAVE_LEITURA) throw new Error('A ligação com o Farol não está configurada neste servidor.')
  const r = await fetch(`${FAROL_URL}/rest/v1/rpc/precify_gastos_fixos`, {
    method: 'POST', cache: 'no-store',
    headers: { apikey: FAROL_ANON_KEY, Authorization: `Bearer ${FAROL_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_chave: FAROL_CHAVE_LEITURA }),
  })
  if (!r.ok) throw new Error(`O Farol não respondeu (erro ${r.status}).`)
  const j = (await r.json()) as FixosDoDre
  const receita = Number((j as { receita_mes?: unknown }).receita_mes)
  const bruto = (j as { ads?: unknown }).ads
  let ads: Partial<Record<CanalId, number>> | null = null
  if (bruto && typeof bruto === 'object') {
    ads = {}
    for (const [k, v] of Object.entries(bruto as Record<string, unknown>)) {
      const id = ADS_DO_FAROL[k], n = Number(v)
      if (id && Number.isFinite(n) && n >= 0 && n <= 95) ads[id] = Math.round(n * 100) / 10000
    }
  }
  const numero = (v: unknown) => (Number.isFinite(Number(v)) && v != null ? Number(v) : null)
  return {
    inicio: j.inicio, fim: fimDoMes(String(j.fim ?? '')), receita_mes: Number.isFinite(receita) && receita > 0 ? receita : null,
    linhas: (j.linhas ?? []).filter(l => LINHAS_DRE.includes(l.ordem) && Number.isFinite(Number(l.media_mes))).map(l => ({ ...l, media_mes: Math.max(0, Number(l.media_mes)) })),
    origem: typeof j.origem === 'string' ? j.origem : null, ads,
    total_fixo: numero((j as { total_fixo?: unknown }).total_fixo), pct_fixo: numero((j as { pct_fixo?: unknown }).pct_fixo),
  }
}
export const ehPlanejado = (d: { origem?: string | null } | null | undefined) => d?.origem === 'planejado'
// ── Conferência automática com o DRE ─────────────────────────
// Uma vez por dia o servidor relê o DRE do Farol e guarda o resultado. A tela compara com o que
// estava no DRE quando os gastos fixos foram salvos pela última vez e só avisa se a diferença for grande.
const CHAVE_DRE = 'preco_cheio_dre'
/** Venda e publicidade de cada canal nos mesmos 3 meses fechados: o anúncio real é publicidade ÷ venda do próprio canal. */
export type AnuncioReal = Record<CanalId, { receita: number; publicidade: number }>
/**
 * Os percentuais de anúncio e o faturamento esperado são o plano de 2027 (teto de publicidade já fechado).
 * Por isso a conferência só olha meses fechados a partir daqui: o que veio antes é só referência e não gera aviso.
 */
export const PLANO_DESDE = '2027-01-01'
export interface DreGuardado extends FixosDoDre {
  lidoEm: string
  /** os 3 meses fechados, só referência */
  canais?: AnuncioReal | null
  /** meses fechados já dentro do plano (até 3): é com eles que a conferência compara */
  plano?: { inicio: string; fim: string; meses: number; canais: AnuncioReal } | null
}

/** De qual canal da calculadora é cada canal de venda do Farol. */
const canalDoFarol = (c: { canal: string; plataforma: string | null }): CanalId => {
  const p = (c.plataforma ?? '').toLowerCase()
  return p.startsWith('ml') ? 'ml' : p === 'shopee' ? 'shopee' : p === 'tiktok' ? 'tiktok' : /online|site|nuvem/i.test(c.canal) ? 'online' : 'fisica'
}
async function anuncioReal(inicio: string, fim: string, meses = 3): Promise<AnuncioReal | null> {
  try {
    const r = await lerRentabilidade(inicio, fim)
    const soma = Object.fromEntries(CANAIS_CHEIO.map(c => [c.id, { receita: 0, publicidade: 0 }])) as AnuncioReal
    for (const c of r.canais) {
      const id = canalDoFarol(c)
      soma[id].receita += Number(c.receita) || 0
      soma[id].publicidade += Math.abs(Number(c.publicidade) || 0)
    }
    for (const c of CANAIS_CHEIO) { soma[c.id].receita = Math.round(soma[c.id].receita / meses * 100) / 100; soma[c.id].publicidade = Math.round(soma[c.id].publicidade / meses * 100) / 100 }
    return soma
  } catch { return null }
}
/** Gastos fixos do DRE sem a publicidade. */
export const fixosSemPublicidade = (d: FixosDoDre) => Math.round(d.linhas.reduce((s, l) => s + (l.ordem === DRE_PUBLICIDADE ? 0 : l.media_mes), 0) * 100) / 100

export async function lerDreGuardado(): Promise<DreGuardado | null> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE_DRE } })
  if (!l) return null
  try { const j = JSON.parse(l.valor) as DreGuardado; return Array.isArray(j.linhas) && j.lidoEm ? j : null } catch { return null }
}
let relendo = false
export async function atualizarDreGuardado(): Promise<DreGuardado | null> {
  if (relendo) return null
  relendo = true
  try {
    const fixos = await lerFixosDoDre()
    if (!fixos.linhas.length) return null
    const d: DreGuardado = { ...fixos, lidoEm: new Date().toISOString(), canais: await anuncioReal(fixos.inicio, fixos.fim), plano: null }
    // meses fechados que já são do plano
    const ini = fixos.inicio > PLANO_DESDE ? fixos.inicio : PLANO_DESDE
    if (ini <= fixos.fim) {
      const meses = (Number(fixos.fim.slice(0, 4)) - Number(ini.slice(0, 4))) * 12 + Number(fixos.fim.slice(5, 7)) - Number(ini.slice(5, 7)) + 1
      const canais = await anuncioReal(ini, fixos.fim, meses)
      if (canais) d.plano = { inicio: ini, fim: fixos.fim, meses, canais }
    }
    const valor = JSON.stringify(d)
    await db.configuracao.upsert({ where: { chave: CHAVE_DRE }, update: { valor }, create: { chave: CHAVE_DRE, valor, descricao: 'Calculadora completa: última leitura do DRE do Farol (conferência automática)' } })
    return d
  } catch { return null } finally { relendo = false }
}
/** Devolve a última leitura e, se ela tem mais de um dia, dispara outra sem segurar a tela. */
async function dreDoDia(): Promise<DreGuardado | null> {
  const d = await lerDreGuardado().catch(() => null)
  // leitura guardada ainda no formato antigo (sem "origem"): espera a nova, porque o custo fixo passa a vir dela
  if (!d || d.origem === undefined) return (await atualizarDreGuardado()) ?? d
  if (Date.now() - new Date(d.lidoEm).getTime() > 24 * 3600 * 1000) void atualizarDreGuardado()
  return d
}

export interface ConfigCheio {
  /** faturamento esperado por mês: o % de fixos é gastos fixos ÷ este valor; null = usar o faturamento necessário */
  faturamentoEsperado: number | null
  /** retrato do DRE quando os gastos fixos foram salvos pela última vez (base da conferência automática) */
  revisao: { fixosDre: number; receita: number | null; em: string } | null
  margem: number
  fixos: GastoFixo[]
  canais: Record<CanalId, VariaveisCanal>
  /** participação de cada canal no faturamento, digitada à mão; null = usar a dos últimos 90 dias */
  participacaoManual: Record<CanalId, number> | null
  /** produtos de entrada, que ficam abaixo da meta de propósito */
  estrategicos: string[]
  /** preço do concorrente anotado por produto (loja online; vale também para a física) */
  mercado: Record<string, number>
}

/** Gastos fixos de partida: média mensal do DRE do Farol de set a nov/2026, por grupo. A dona da loja detalha depois. */
const FIXOS_INICIAIS: GastoFixo[] = [
  { nome: 'Fixos das lojas e canais (pessoal, aluguel, sistemas) — média DRE set-nov/26', valor: 43071.67, dre: 110 },
  { nome: 'Fixos compartilhados (contador, financeiro, administrativo) — média DRE set-nov/26', valor: 9000.14, dre: 120 },
  { nome: 'Publicidade (Google, Meta e ads dos marketplaces) — média DRE set-nov/26', valor: 11696.46, dre: 100 },
  { nome: 'Despesas ainda sem classificação no DRE — média set-nov/26', valor: 2677.79, dre: 130 },
  { nome: 'Provisão de 13º (1/12 por mês)', valor: 0 },
  { nome: 'Provisão de férias (1/12 por mês)', valor: 0 },
]

/** Anúncio padrão de cada canal: o planejado no Farol; sem ele, os valores de partida. */
const anuncioPadrao = (dre: FixosDoDre | null): Record<CanalId, number> => ({ fisica: 0, online: 0.126, ml: 0.05, shopee: 0.05, tiktok: 0, ...(ehPlanejado(dre) ? dre!.ads ?? {} : {}) })

async function padrao(dre: FixosDoDre | null = null): Promise<ConfigCheio> {
  const [loja, mkt] = await Promise.all([lerConfigLoja(), lerConfigMkt()])
  const perda = loja.perda
  const ad = anuncioPadrao(dre)
  return {
    faturamentoEsperado: null,
    revisao: null,
    margem: 0.20,
    fixos: FIXOS_INICIAIS,
    canais: {
      fisica: { pagamento: loja.taxaVariavel, comissao: 0, anuncio: ad.fisica, frete: 0, perda, vendedor: 0, custoUn: 0 },
      online: { pagamento: loja.taxaVariavel, comissao: 0, anuncio: ad.online, frete: 0, perda, vendedor: 0, custoUn: 0 },
      ml: { pagamento: 0, comissao: mkt.ml.comissao, anuncio: ad.ml, frete: 0, perda, vendedor: 0, custoUn: mkt.ml.embalagem + mkt.ml.coleta + mkt.ml.armazenagem },
      shopee: { pagamento: 0, comissao: mkt.shopee.comissao + mkt.shopee.servico + mkt.shopee.transacao, anuncio: ad.shopee, frete: 0, perda, vendedor: 0, custoUn: 4.5 + mkt.shopee.embalagem + mkt.shopee.devolucao + mkt.shopee.frete },
      tiktok: { pagamento: 0, comissao: mkt.tiktok.comissaoBaixa + mkt.tiktok.outras, anuncio: ad.tiktok, frete: 0, perda, vendedor: 0, custoUn: mkt.tiktok.taxaFixaBaixa + mkt.tiktok.embalagem + mkt.tiktok.frete },
    },
    participacaoManual: null,
    estrategicos: [],
    mercado: {},
  }
}

const pct = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 0.95 ? v : null)
const reais = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e7 ? Math.round(v * 100) / 100 : null)

/** Aplica sobre a base só o que veio válido; com `estrito`, valor inválido vira erro para a tela. */
function mesclar(base: ConfigCheio, o: unknown, estrito: boolean): ConfigCheio {
  if (!o || typeof o !== 'object') return base
  const j = o as Record<string, unknown>
  const erro = (m: string) => { if (estrito) throw new Error(m) }
  const cfg: ConfigCheio = { ...base, canais: { ...base.canais } }
  if (j.margem !== undefined) { const m = pct(j.margem); if (m != null && m <= 0.6) cfg.margem = m; else erro('Margem inválida: digite a porcentagem, por exemplo 20.') }
  if (Array.isArray(j.fixos)) {
    const lista: GastoFixo[] = []
    for (const f of j.fixos.slice(0, 80) as Record<string, unknown>[]) {
      const nome = typeof f?.nome === 'string' ? f.nome.trim().slice(0, 120) : ''
      // valor negativo é um ajuste: desconta de uma linha que veio do DRE (ex.: aluguel que vai baixar)
      const bruto = typeof f?.valor === 'number' ? f.valor : NaN
      const valor = bruto < 0 ? (reais(-bruto) != null ? -reais(-bruto)! : null) : reais(bruto)
      if (!nome) continue
      if (valor == null) { erro(`Valor inválido em "${nome}".`); continue }
      const dre = LINHAS_DRE.includes(Number(f?.dre)) ? Number(f.dre) : undefined
      lista.push(dre ? { nome, valor, dre } : { nome, valor })
    }
    cfg.fixos = lista
  }
  if (j.canais && typeof j.canais === 'object') {
    for (const c of CANAIS_CHEIO) {
      const v = (j.canais as Record<string, Record<string, unknown>>)[c.id]
      if (!v || typeof v !== 'object') continue
      const atual = { ...cfg.canais[c.id] }
      for (const k of ['pagamento', 'comissao', 'anuncio', 'frete', 'perda', 'vendedor'] as const) {
        if (v[k] === undefined) continue
        const n = pct(v[k]); if (n != null) atual[k] = n; else erro(`Percentual inválido em ${c.nome}.`)
      }
      if (v.custoUn !== undefined) { const n = reais(v.custoUn); if (n != null && n <= 500) atual.custoUn = n; else erro(`Custo por unidade inválido em ${c.nome}.`) }
      cfg.canais[c.id] = atual
    }
  }
  if (j.faturamentoEsperado === null) cfg.faturamentoEsperado = null
  else if (j.faturamentoEsperado !== undefined) { const f = reais(j.faturamentoEsperado); if (f != null && f >= 1000) cfg.faturamentoEsperado = f; else erro('Faturamento esperado inválido.') }
  if (j.revisao && typeof j.revisao === 'object') {
    const r = j.revisao as Record<string, unknown>
    const f = reais(r.fixosDre)
    if (f != null && typeof r.em === 'string') cfg.revisao = { fixosDre: f, receita: reais(r.receita), em: r.em.slice(0, 30) }
  }
  if (j.participacaoManual === null) cfg.participacaoManual = null
  else if (j.participacaoManual && typeof j.participacaoManual === 'object') {
    const p = {} as Record<CanalId, number>
    for (const c of CANAIS_CHEIO) p[c.id] = pct(Number((j.participacaoManual as Record<string, unknown>)[c.id]) / 100) != null ? Number((j.participacaoManual as Record<string, unknown>)[c.id]) : 0
    if (CANAIS_CHEIO.some(c => p[c.id] > 0)) cfg.participacaoManual = p; else erro('Informe a participação de pelo menos um canal.')
  }
  // preço de mercado: chega só o produto alterado (null apaga) e junta com os já anotados
  if (j.mercado && typeof j.mercado === 'object') {
    const m = { ...cfg.mercado }
    for (const [sku, v] of Object.entries(j.mercado as Record<string, unknown>).slice(0, 3000)) {
      if (sku.length > 40) continue
      if (v === null) { delete m[sku]; continue }
      const n = reais(v)
      if (n != null && n > 0) m[sku] = n; else erro('Preço de mercado inválido.')
    }
    cfg.mercado = m
  }
  if (Array.isArray(j.estrategicos)) cfg.estrategicos = [...new Set(j.estrategicos.filter((s): s is string => typeof s === 'string' && s.length <= 40))].slice(0, 2000)
  return cfg
}

/** O que está gravado, sobre os padrões (o anúncio padrão de cada canal é o planejado no Farol). */
async function lerSalvo(dre: FixosDoDre | null): Promise<ConfigCheio> {
  const base = await padrao(dre)
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE } })
  if (!l) return base
  try { return mesclar(base, JSON.parse(l.valor), false) } catch { return base }
}

const NOME_DRE: Record<number, string> = {
  110: 'Fixos das lojas e canais (pessoal, aluguel, sistemas)',
  120: 'Fixos compartilhados (contador, financeiro, administrativo)',
  130: 'Despesas ainda sem classificação',
}
export const SUFIXO_PLANEJADO = ' — planejado no Farol'
/**
 * Quando o Farol entrega o custo fixo planejado, as linhas do DRE valem o que ele manda (sem ajuste manual por
 * cima) e o faturamento esperado, se ninguém digitou outro, é o do Farol. As linhas criadas à mão continuam somando.
 */
export function comPlano(cfg: ConfigCheio, dre: FixosDoDre | null): ConfigCheio {
  if (!ehPlanejado(dre)) return cfg
  const doFarol: GastoFixo[] = dre!.linhas
    .filter(l => l.ordem !== DRE_PUBLICIDADE && NOME_DRE[l.ordem] && l.media_mes > 0)
    .sort((a, b) => a.ordem - b.ordem)
    .map(l => ({ nome: NOME_DRE[l.ordem] + SUFIXO_PLANEJADO, valor: Math.round(l.media_mes * 100) / 100, dre: l.ordem }))
  return { ...cfg, fixos: [...doFarol, ...cfg.fixos.filter(f => f.dre == null)], faturamentoEsperado: cfg.faturamentoEsperado ?? dre!.receita_mes ?? null }
}

export async function lerConfigCheio(): Promise<ConfigCheio> {
  const dre = await dreDoDia()
  return comPlano(await lerSalvo(dre), dre)
}

export async function salvarConfigCheio(novo: unknown): Promise<ConfigCheio> {
  // a base da conferência automática não vem da tela: é o servidor que tira o retrato do DRE
  const limpo = novo && typeof novo === 'object' ? { ...(novo as Record<string, unknown>), revisao: undefined } : novo
  const dre = (await lerDreGuardado().catch(() => null)) ?? (await atualizarDreGuardado())
  const cfg = mesclar(await lerSalvo(dre), limpo, true)
  const mexeuNaBase = !!limpo && typeof limpo === 'object' && ('fixos' in limpo || 'faturamentoEsperado' in limpo)
  if (mexeuNaBase && dre) cfg.revisao = { fixosDre: fixosSemPublicidade(dre), receita: dre.receita_mes, em: new Date().toISOString() }
  // Com o plano do Farol, só fica gravado o que a pessoa digitou diferente dele: o resto continua acompanhando o Farol.
  const guardar = JSON.parse(JSON.stringify(cfg)) as ConfigCheio
  if (ehPlanejado(dre)) {
    const ad = anuncioPadrao(dre)
    for (const c of CANAIS_CHEIO) if (Math.abs((guardar.canais[c.id].anuncio ?? 0) - ad[c.id]) < 1e-9) delete (guardar.canais[c.id] as Partial<VariaveisCanal>).anuncio
    if (guardar.faturamentoEsperado != null && dre!.receita_mes != null && Math.abs(guardar.faturamentoEsperado - dre!.receita_mes) < 0.005) guardar.faturamentoEsperado = null
    guardar.fixos = guardar.fixos.filter(f => f.dre == null)
  }
  const valor = JSON.stringify(guardar)
  await db.configuracao.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor, descricao: 'Precificação cheia: gastos fixos, variáveis por canal e margem' } })
  return comPlano(await lerSalvo(dre), dre)
}

export interface ProdutoCheio {
  sku: string; nome: string; unidade: 'kg' | 'un'
  custo: number
  /** quantidade vendida por mês: média dos últimos 90 dias, todos os canais */
  qtdMes: number
  precoAtual: number | null
}

/** Anúncio próprio num marketplace: o pacote que é vendido, com o preço praticado e o custo do pacote. */
export interface AnuncioCheio {
  canal: 'ml' | 'shopee' | 'tiktok'
  chave: string; sku: string; titulo: string
  gramas: number | null; unidades: number
  /** custo do pacote anunciado (não do kg) */
  custo: number
  /** peso do pacote em kg (o envio do Full depende dele) */
  pesoKg: number
  preco: number
  /** de onde veio o preço */
  origem: 'anuncio' | 'venda' | 'referencia_shopee'
}

/** Anúncios próprios com preço e custo do pacote. No TikTok, sem anúncios ligados ao sistema, vale o preço da Shopee como referência. */
async function anunciosProprios(): Promise<{ anuncios: AnuncioCheio[]; mlSemFull: number; semConta: number }> {
  const meus = await lerMeusAnuncios()
  const lista: { canal: AnuncioCheio['canal']; origem: AnuncioCheio['origem']; skuAnuncio: string; titulo: string; preco: number }[] = []
  let mlSemFull = 0
  for (const a of meus.ml.values()) {
    if (!a.ativo || !a.sku || !a.preco) continue
    if (!a.full) { mlSemFull++; continue }
    lista.push({ canal: 'ml', origem: 'anuncio', skuAnuncio: a.sku, titulo: a.titulo ?? a.sku, preco: a.preco })
  }
  for (const s of meus.shopeePrecos) {
    lista.push({ canal: 'shopee', origem: 'venda', skuAnuncio: s.sku, titulo: s.titulo ?? s.sku, preco: s.preco })
    lista.push({ canal: 'tiktok', origem: 'referencia_shopee', skuAnuncio: s.sku, titulo: s.titulo ?? s.sku, preco: s.preco })
  }
  const base = (sku: string) => sku.split('-')[0].trim()
  const produtos = await carregarProdutos([...new Set(lista.map(l => base(l.skuAnuncio)))])
  const vistos = new Set<string>()
  const anuncios: AnuncioCheio[] = []
  let semConta = 0
  for (const l of lista) {
    const sku = base(l.skuAnuncio)
    const p = produtos.get(sku)
    const gramas = p?.tipo === 'granel' ? (gramasDoTitulo(l.titulo) ?? gramasDoSku(l.skuAnuncio)) : null
    const unidades = p?.tipo === 'kit' ? 1 : unidadesDoTitulo(l.titulo)
    const e = entradaDoVinculo(p, { sku, gramas, unidades })
    if (!e) { semConta++; continue }
    const chave = `${l.canal}|${sku}|${gramas ?? 0}|${unidades}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    anuncios.push({ canal: l.canal, chave, sku, titulo: l.titulo, gramas, unidades, custo: Math.round(e.custo * 100) / 100, pesoKg: e.pesoKg, preco: l.preco, origem: l.origem })
  }
  return { anuncios, mlSemFull, semConta }
}

const dia = (d: Date) => d.toISOString().slice(0, 10)

/** Participação de cada canal no faturamento dos últimos 90 dias (em %). null se o Farol não respondeu. */
async function participacao90d(): Promise<Record<CanalId, number> | null> {
  try {
    const fim = new Date(), ini = new Date(Date.now() - 90 * 86400000)
    const r = await lerRentabilidade(dia(ini), dia(fim))
    const soma: Record<CanalId, number> = { fisica: 0, online: 0, ml: 0, shopee: 0, tiktok: 0 }
    for (const c of r.canais) {
      soma[canalDoFarol(c)] += c.receita
    }
    const total = Object.values(soma).reduce((s, v) => s + v, 0)
    if (total <= 0) return null
    return Object.fromEntries(CANAIS_CHEIO.map(c => [c.id, Math.round((soma[c.id] / total) * 1000) / 10])) as Record<CanalId, number>
  } catch { return null }
}

export async function dadosDoNegocio() {
  const [config, loja, sug, precos, participacaoFarol, dre, proprios] = await Promise.all([
    lerConfigCheio(), lerConfigLoja(), montarSugestoes(30), lerPrecosFarol(false).catch(() => []), participacao90d(), dreDoDia(),
    anunciosProprios().catch(() => ({ anuncios: [] as AnuncioCheio[], mlSemFull: 0, semConta: 0 })),
  ])
  const precoDe = new Map(precos.map(p => [p.sku, p.preco]))
  // os kits não entram: a venda deles já está somada nos componentes
  const produtos: ProdutoCheio[] = sug.itens.flatMap(i => {
    const custo = i.custoRef
    const qtdMes = i.venda90d / 3
    if (!custo || custo <= 0 || qtdMes <= 0) return []
    const preco = precoDe.get(i.sku)
    return [{ sku: i.sku, nome: i.nome, unidade: i.unidade, custo, qtdMes, precoAtual: preco && preco > 0 ? Number(preco) : null }]
  })
  return {
    config, simples: loja.imposto, produtos,
    participacaoFarol,
    // última leitura automática do DRE: gastos fixos sem publicidade e faturamento médio (para a conferência)
    dre: dre ? { lidoEm: dre.lidoEm, inicio: dre.inicio, fim: dre.fim, origem: dre.origem ?? null, totalFixo: dre.total_fixo ?? null, pctFixo: dre.pct_fixo ?? null, fixos: fixosSemPublicidade(dre), receita: dre.receita_mes, publicidade: dre.linhas.find(l => l.ordem === DRE_PUBLICIDADE)?.media_mes ?? null, canais: dre.canais ?? null, plano: dre.plano ?? null } : null,
    anuncios: proprios.anuncios, mlSemFull: proprios.mlSemFull, anunciosSemConta: proprios.semConta,
    // as taxas dos marketplaces são as mesmas da tela Precificar marketplaces
    configMkt: await lerConfigMkt(),
    semCusto: sug.itens.filter(i => i.venda90d > 0 && !(i.custoRef && i.custoRef > 0)).length,
  }
}
