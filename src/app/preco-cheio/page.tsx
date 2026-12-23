'use client'
// Calculadora completa: o preço paga custo, gastos variáveis do canal, a parte
// dos gastos fixos da empresa e ainda deixa a margem de lucro desejada.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Plus, Trash2, Search, Star, Lock } from 'lucide-react'
import { Spinner, Alert } from '@/components/ui'
import {
  CANAIS_CHEIO, CAMPOS_VARIAVEIS, negocio, precoCheio, markupMinimo, simular, alertaDoPreco, miniDre, variavelMedio, variavelDoCanal, somaFixos, comFaturamentoEsperado, DRE_PUBLICIDADE,
  type CanalId, type VariaveisCanal,
} from '@/lib/precoCheio'
import type { ConfigCheio, ProdutoCheio, GastoFixo, AnuncioCheio } from '@/lib/precoCheioServidor'
import { resultado, precoParaMargem, type ConfigMkt, type EntradaMkt } from '@/lib/precificacaoMkt'

interface Dados { config: ConfigCheio; simples: number; produtos: ProdutoCheio[]; participacaoFarol: Record<CanalId, number> | null; semCusto: number; dre?: { origem?: string | null; totalFixo?: number | null; pctFixo?: number | null; lidoEm: string; inicio: string; fim: string; fixos: number; receita: number | null; publicidade: number | null; canais?: Record<CanalId, { receita: number; publicidade: number }> | null; plano?: { inicio: string; fim: string; meses: number; canais: Record<CanalId, { receita: number; publicidade: number }> } | null } | null; anuncios?: AnuncioCheio[]; mlSemFull?: number; anunciosSemConta?: number; configMkt?: ConfigMkt }
/** Linha da tabela: produto da loja (preço por kg ou unidade) ou anúncio de marketplace (preço e custo do pacote). */
type LinhaItem = ProdutoCheio & { chave: string; anuncio?: AnuncioCheio }
type Aba = 'calculadora' | 'fixos' | 'variaveis' | 'simulacao'
const ABAS: { id: Aba; nome: string }[] = [
  { id: 'calculadora', nome: 'Calculadora' }, { id: 'fixos', nome: 'Gastos fixos' },
  { id: 'variaveis', nome: 'Gastos variáveis por canal' }, { id: 'simulacao', nome: 'Simulação' },
]
const brl = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const pct = (v: number | null | undefined, casas = 1) => (v == null ? '—' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%')
const dec = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const num = (t: string) => { const n = parseFloat(t.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
const AVISO_NAO_FECHA = 'Neste canal a conta cheia não fecha. Avalie pela margem de contribuição e use a aba de simulação.'
const ROTULO_ALERTA = {
  contribuicao_negativa: { txt: 'vende abaixo do custo', cls: 'bg-perigo/10 text-perigo border-perigo/30' },
  markup_baixo: { txt: 'markup abaixo de 2: revisar', cls: 'bg-perigo/10 text-perigo border-perigo/30' },
  abaixo_da_meta: { txt: 'abaixo da meta de lucro', cls: 'bg-atencao/10 text-atencao border-atencao/40' },
} as const

/** Porta da tela: pede o PIN (ou cria, no primeiro acesso) antes de mostrar qualquer número. */
function PortaPin({ onLiberar }: { onLiberar: () => void }) {
  const [estado, setEstado] = useState<'carregando' | 'criar' | 'entrar'>('carregando')
  const [pin, setPin] = useState('')
  const [repete, setRepete] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  useEffect(() => {
    fetch('/api/preco-cheio/pin').then(r => r.json()).then(d => { if (d.liberado) onLiberar(); else setEstado(d.definido ? 'entrar' : 'criar') }).catch(() => setEstado('entrar'))
  }, [onLiberar])
  const enviar = async () => {
    setErro('')
    if (!/^[0-9]{4,8}$/.test(pin)) { setErro('O PIN tem de 4 a 8 números.'); return }
    if (estado === 'criar' && pin !== repete) { setErro('Os dois PINs não são iguais.'); return }
    setEnviando(true)
    try {
      const r = await fetch('/api/preco-cheio/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, criar: estado === 'criar' }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setErro(d.error ?? 'Não foi possível entrar.'); setPin(''); setRepete(''); if (r.status === 409) setEstado('entrar'); return }
      onLiberar()
    } catch { setErro('Sem conexão com o servidor.') }
    finally { setEnviando(false) }
  }
  if (estado === 'carregando') return <div className="flex items-center gap-2 text-sm text-tinta-fraca"><Spinner size={14} /> Abrindo…</div>
  return (
    <div className="max-w-sm mx-auto mt-16 card p-6 space-y-3 text-center">
      <div className="w-12 h-12 rounded-full bg-rdb-50 text-rdb-700 flex items-center justify-center mx-auto"><Lock size={22} /></div>
      <h1 className="page-title">Calculadora completa</h1>
      <p className="text-sm text-tinta-fraca">{estado === 'criar' ? 'Primeiro acesso: crie um PIN de 4 a 8 números. Só quem souber o PIN abre esta tela.' : 'Área restrita. Digite o PIN para abrir.'}</p>
      {erro && <Alert type="error">{erro}</Alert>}
      <input className="inp text-center text-2xl tracking-[0.4em]" type="password" inputMode="numeric" autoComplete="off" maxLength={8} autoFocus value={pin} placeholder="••••"
        onChange={e => setPin(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && estado === 'entrar') enviar() }} />
      {estado === 'criar' && (
        <input className="inp text-center text-2xl tracking-[0.4em]" type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={repete} placeholder="repita"
          onChange={e => setRepete(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={e => { if (e.key === 'Enter') enviar() }} />
      )}
      <button className="btn-primary w-full justify-center" onClick={enviar} disabled={enviando}>{enviando ? <Spinner size={13} /> : <Lock size={14} />} {estado === 'criar' ? 'Criar PIN e abrir' : 'Abrir'}</button>
      <p className="text-[11px] text-tinta-fraca">Depois de aberto, vale por 8 horas neste navegador. Cinco erros seguidos travam por 10 minutos.</p>
    </div>
  )
}

/** Situação de uma linha, na ordem de gravidade: o alerta mais sério, depois estratégico, na meta ou sem preço. */
const SITUACOES: [string, string][] = [
  ['contribuicao_negativa', 'Vende abaixo do custo'], ['markup_baixo', 'Markup abaixo de 2'], ['abaixo_da_meta', 'Abaixo da meta de lucro'],
  ['ok', 'Dentro da meta'], ['estrategico', 'Estratégico'], ['sem_preco', 'Sem preço'],
]
const situacaoDe = (l: { alerta: string | null; estrategico: boolean; s: unknown }) => l.alerta ?? (l.estrategico ? 'estrategico' : l.s ? 'ok' : 'sem_preco')

export default function PrecoCheioPage() {
  const [aberta, setAberta] = useState(false)
  const liberar = useCallback(() => setAberta(true), [])
  if (!aberta) return <PortaPin onLiberar={liberar} />
  return <Calculadora onTrancar={() => setAberta(false)} />
}

function Calculadora({ onTrancar }: { onTrancar: () => void }) {
  const [d, setD] = useState<Dados | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [aba, setAba] = useState<Aba>('calculadora')
  const [canal, setCanal] = useState<CanalId>('online')
  const [busca, setBusca] = useState('')
  const [situacao, setSituacao] = useState('todas')
  // rascunhos de edição
  const [fixos, setFixos] = useState<{ nome: string; valor: string; dre?: number }[]>([])
  const [puxando, setPuxando] = useState(false)
  const [fatTxt, setFatTxt] = useState('')
  const [vars, setVars] = useState<Record<string, string>>({})
  const [margemTxt, setMargemTxt] = useState('20')
  // simulação
  const [simSku, setSimSku] = useState('')
  const [simPreco, setSimPreco] = useState('')
  const [simBusca, setSimBusca] = useState('')

  const aplicar = (dados: Dados) => {
    setD(dados)
    setFixos(dados.config.fixos.map(f => ({ nome: f.nome, valor: f.valor.toFixed(2).replace('.', ','), dre: f.dre })))
    setMargemTxt(String(+(dados.config.margem * 100).toFixed(2)).replace('.', ','))
    setFatTxt(dados.config.faturamentoEsperado ? dados.config.faturamentoEsperado.toFixed(2).replace('.', ',') : '')
    setVars(Object.fromEntries(CANAIS_CHEIO.flatMap(c => CAMPOS_VARIAVEIS.map(f => {
      const v = dados.config.canais[c.id][f.chave]
      return [`${c.id}.${f.chave}`, String(f.tipo === 'pct' ? +(v * 100).toFixed(4) : v).replace('.', ',')]
    }))))
  }
  const carregar = useCallback(async () => {
    setLoading(true); setErro('')
    try {
      const r = await fetch('/api/preco-cheio')
      const j = await r.json().catch(() => ({}))
      if (r.status === 401) { onTrancar(); return }   // o PIN venceu: volta para a porta
      if (!r.ok) throw new Error(j.error)
      aplicar(j)
    } catch (e) { setErro((e as Error).message || 'Não foi possível carregar a calculadora.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const salvar = async (corpo: Record<string, unknown>, msg: string) => {
    setErro(''); setOk('')
    const r = await fetch('/api/preco-cheio', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    const j = await r.json().catch(() => ({}))
    if (r.status === 401) { onTrancar(); return }
    if (!r.ok) { setErro(j.error ?? 'Não foi possível salvar.'); return }
    if (d) aplicar({ ...d, config: j.config })
    setOk(msg); setTimeout(() => setOk(''), 5000)
  }

  // ── contas ──
  const c = useMemo(() => {
    if (!d) return null
    const cfg = d.config
    const varCanal = Object.fromEntries(CANAIS_CHEIO.map(x => [x.id, variavelDoCanal(cfg.canais[x.id], d.simples)])) as Record<CanalId, number>
    const part = cfg.participacaoManual ?? d.participacaoFarol ?? { fisica: 50, online: 15, ml: 20, shopee: 14, tiktok: 1 }
    const vMedio = variavelMedio(varCanal, part)
    // a publicidade não entra nos fixos: o anúncio é um % por canal, dentro dos variáveis
    const totalFixos = somaFixos(cfg.fixos)
    const n = comFaturamentoEsperado(negocio(d.produtos, totalFixos, vMedio, cfg.margem), cfg.faturamentoEsperado)
    return { cfg, varCanal, part, vMedio, totalFixos, n, dre: miniDre(n) }
  }, [d])

  const linhas = useMemo(() => {
    if (!d || !c || c.n.pctFixos == null) return []
    const v = c.varCanal[canal], cu = c.cfg.canais[canal].custoUn, pf = c.n.pctFixos
    const min = markupMinimo(v, pf, c.cfg.margem)
    const estr = new Set(c.cfg.estrategicos)
    // loja física e online: os produtos, com o preço do Bling. Marketplaces: os anúncios, com o preço praticado.
    const marketplace = canal === 'ml' || canal === 'shopee' || canal === 'tiktok'
    const itens: LinhaItem[] = marketplace
      ? (d.anuncios ?? []).filter(a => a.canal === canal).map(a => ({ sku: a.sku, nome: a.titulo, unidade: 'un' as const, custo: a.custo, qtdMes: 0, precoAtual: a.preco, chave: a.chave, anuncio: a }))
      : d.produtos.map(p => ({ ...p, chave: p.sku }))
    return itens.map(p => {
      // Anúncio de marketplace: mesmas taxas da tela Precificar marketplaces (envio do Full por peso e
      // preço, taxa fixa da Shopee por faixa). O anúncio é o % do canal; o lucro é a sobra menos a parte dos fixos.
      if (p.anuncio && d.configMkt) {
        const e: EntradaMkt = { custo: p.custo, pesoKg: p.anuncio.pesoKg, adsML: 0, adsShopee: 0, adsTiktok: 0, entregaShopee: 'media' }
        const r = resultado(p.anuncio.canal, p.anuncio.preco, e, d.configMkt)
        const ad = c.cfg.canais[canal].anuncio || 0
        const sA = { mcValor: r.margem - p.anuncio.preco * ad, mcPct: r.margemPct - ad, lucroPct: r.margemPct - ad - pf, markup: p.custo > 0 ? p.anuncio.preco / p.custo : null }
        const calcA = pf + c.cfg.margem + ad < 0.95 ? precoParaMargem(p.anuncio.canal, pf + c.cfg.margem + ad, e, d.configMkt).preco : null
        const alertaA = sA.mcValor < 0 ? 'contribuicao_negativa' as const : sA.markup != null && sA.markup < 2 ? 'markup_baixo' as const : sA.lucroPct < c.cfg.margem - 1e-9 ? 'abaixo_da_meta' as const : null
        return { p, calc: calcA, s: sA, mercado: null, sMercado: null, estrategico: false, alerta: alertaA }
      }
      const calc = precoCheio(p.custo, cu, v, pf, c.cfg.margem)
      const s = p.precoAtual ? simular(p.precoAtual, p.custo, cu, v, pf) : null
      const mercado = p.anuncio ? null : c.cfg.mercado?.[p.sku] ?? null
      return { p, calc, s, mercado, sMercado: mercado ? simular(mercado, p.custo, cu, v, pf) : null, estrategico: estr.has(p.sku), alerta: alertaDoPreco(s, min, estr.has(p.sku)) }
    })
  }, [d, c, canal])

  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return linhas.filter(l => (!b || l.p.nome.toLowerCase().includes(b) || l.p.sku.toLowerCase().includes(b))
      && (situacao === 'todas' || (situacao === 'com_alerta' ? !!l.alerta : situacaoDe(l) === situacao)))
      .sort((a, b2) => (b2.p.custo * b2.p.qtdMes - a.p.custo * a.p.qtdMes) || a.p.nome.localeCompare(b2.p.nome))
  }, [linhas, busca, situacao])

  // Traz do DRE do Farol a média dos últimos 3 meses fechados. Só preenche a lista: grava quem clicar em Salvar.
  const NOME_DRE: Record<number, [string, RegExp]> = {
    110: ['Fixos das lojas e canais (pessoal, aluguel, sistemas)', /fixos das lojas|atribu/i],
    120: ['Fixos compartilhados (contador, financeiro, administrativo)', /compartilhad/i],
    100: ['Publicidade (Google, Meta e ads dos marketplaces)', /publicidade/i],
    130: ['Despesas ainda sem classificação no DRE', /classifica/i],
  }
  const atualizarPeloDre = async () => {
    setPuxando(true); setErro(''); setOk('')
    try {
      const r = await fetch('/api/preco-cheio/dre')
      const j = await r.json().catch(() => ({}))
      if (r.status === 401) { onTrancar(); return }
      if (!r.ok) { setErro(j.error ?? 'Não foi possível ler o DRE.'); return }
      const mes = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('. de ', '/').replace('.', '')
      const periodo = `média DRE ${mes(j.inicio)} a ${mes(j.fim)}`
      setFixos(lista => {
        const nova = [...lista]
        for (const l of j.linhas as { ordem: number; media_mes: number }[]) {
          const [nome, padrao] = NOME_DRE[l.ordem] ?? [null, null]
          if (!nome) continue
          const valor = Number(l.media_mes).toFixed(2).replace('.', ',')
          const i = nova.findIndex(f => f.dre === l.ordem || (f.dre == null && padrao!.test(f.nome) && /dre/i.test(f.nome)))
          const item = { nome: `${nome} — ${periodo}`, valor, dre: l.ordem }
          if (i >= 0) nova[i] = item; else nova.unshift(item)
        }
        return nova
      })
      setOk('Valores do DRE trazidos para a lista. Confira e clique em "Salvar gastos fixos" para valer.')
    } catch { setErro('Sem conexão com o servidor.') }
    finally { setPuxando(false) }
  }

  const contagem = useMemo(() => {
    const n: Record<string, number> = {}
    for (const l of linhas) { const k = situacaoDe(l); n[k] = (n[k] ?? 0) + 1 }
    return n
  }, [linhas])

  const alternarEstrategico = (sku: string) => {
    if (!c) return
    const atual = new Set(c.cfg.estrategicos)
    if (atual.has(sku)) atual.delete(sku); else atual.add(sku)
    salvar({ estrategicos: [...atual] }, 'Produto estratégico atualizado.')
  }

  if (loading && !d) return <div className="flex items-center gap-2 text-sm text-tinta-fraca"><Spinner size={14} /> Montando a calculadora…</div>
  if (!d || !c) return <Alert type="error">{erro || 'Não foi possível carregar.'}</Alert>
  const { n, cfg } = c
  // Conferência automática: compara a leitura diária do DRE com o retrato tirado quando os fixos foram salvos.
  // Só avisa se os fixos mudaram mais de 8% ou se o faturamento real ficou mais de 15% longe do esperado.
  const plano = d.dre?.plano ?? null
  // o Farol já entrega o custo fixo planejado: as linhas dele chegam prontas e não se editam aqui
  const planejado = d.dre?.origem === 'planejado'
  const mesAno = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('. de ', '/').replace('.', '')
  const anuncioReal = CANAIS_CHEIO.flatMap(x => {
    const r = (plano?.canais ?? d.dre?.canais)?.[x.id]
    if (!r || !(r.receita > 0)) return []
    const salvo = cfg.canais[x.id].anuncio || 0
    return [{ id: x.id, nome: x.nome, real: r.publicidade / r.receita, salvo, gasto: r.publicidade, coberto: r.receita * salvo }]
  })
  const totalAds = anuncioReal.reduce((s, a) => ({ gasto: s.gasto + a.gasto, coberto: s.coberto + a.coberto }), { gasto: 0, coberto: 0 })
  const desvio = (() => {
    if (!d.dre) return null
    const rev = cfg.revisao
    const fx = !planejado && rev && rev.fixosDre > 0 && Math.abs(d.dre.fixos - rev.fixosDre) / rev.fixosDre > 0.08 ? { antes: rev.fixosDre, agora: d.dre.fixos } : null
    // faturamento e anúncio são o plano de 2027: só comparam com meses fechados do plano
    const fatPlano = plano ? CANAIS_CHEIO.reduce((s, x) => s + (plano.canais[x.id]?.receita ?? 0), 0) : 0
    const rc = cfg.faturamentoEsperado && fatPlano > 0 && Math.abs(fatPlano - cfg.faturamentoEsperado) / cfg.faturamentoEsperado > 0.15 ? { real: fatPlano, esperado: cfg.faturamentoEsperado } : null
    // anúncio: o gasto real de cada canal dividido pela venda do próprio canal, contra o % salvo.
    // Avisa quando o real passa do salvo em mais de 1,5 ponto: é mídia sem cobertura no preço.
    const ads = plano ? anuncioReal.filter(a => a.real - a.salvo > 0.015) : []
    return fx || rc || ads.length ? { fixos: fx, receita: rc, ads, em: rev ? new Date(rev.em).toLocaleDateString('pt-BR') : '' } : null
  })()
  const naoFecha = n.pctFixos != null && markupMinimo(c.varCanal[canal], n.pctFixos, cfg.margem) == null
  const nAlertas = linhas.filter(l => l.alerta).length
  const totalRascunho = fixos.reduce((s, f) => s + (f.dre === DRE_PUBLICIDADE ? 0 : num(f.valor) ?? 0), 0)
  const prodSim = d.produtos.find(p => p.sku === simSku) ?? null
  const simRes = prodSim && n.pctFixos != null && num(simPreco) ? simular(num(simPreco)!, prodSim.custo, cfg.canais[canal].custoUn, c.varCanal[canal], n.pctFixos) : null
  const simCalc = prodSim && n.pctFixos != null ? precoCheio(prodSim.custo, cfg.canais[canal].custoUn, c.varCanal[canal], n.pctFixos, cfg.margem) : null

  const seletorCanal = (
    <div className="flex gap-1 flex-wrap">
      {CANAIS_CHEIO.map(x => (
        <button key={x.id} onClick={() => setCanal(x.id)}
          className={`text-xs px-3 py-1.5 rounded-lg border ${canal === x.id ? 'bg-rdb-700 text-white border-rdb-700' : 'bg-white text-tinta border-rdb-200 hover:bg-rdb-50'}`}>{x.nome}</button>
      ))}
    </div>
  )

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Calculadora completa (com gastos fixos)</h1>
          <p className="text-sm text-tinta-fraca mt-0.5">O preço paga o custo, os gastos variáveis do canal, a parte dos gastos fixos da empresa e ainda deixa a margem de lucro desejada. É a conta do negócio inteiro.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={carregar} className="btn-ghost text-xs" disabled={loading}>{loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Atualizar</button>
          <button className="btn-ghost text-xs" title="Trocar o PIN desta tela" onClick={async () => {
            const atual = window.prompt('PIN atual:'); if (!atual) return
            const novo = window.prompt('PIN novo (4 a 8 números):'); if (!novo) return
            const r = await fetch('/api/preco-cheio/pin', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ atual, novo }) })
            const j = await r.json().catch(() => ({}))
            if (r.ok) { setOk('PIN trocado.'); setTimeout(() => setOk(''), 5000) } else setErro(j.error ?? 'Não foi possível trocar o PIN.')
          }}>Trocar PIN</button>
          <button className="btn-ghost text-xs" title="Fecha a calculadora neste navegador" onClick={async () => { await fetch('/api/preco-cheio/pin', { method: 'DELETE' }); onTrancar() }}><Lock size={13} /> Trancar</button>
        </div>
      </div>

      {erro && <Alert type="error">{erro}</Alert>}
      {ok && <Alert type="success">{ok}</Alert>}
      {!cfg.participacaoManual && !d.participacaoFarol && <Alert type="warning">O Farol não respondeu agora com a participação de cada canal no faturamento. A conta está usando uma divisão aproximada (loja física 50%, online 15%, Mercado Livre 20%, Shopee 14%, TikTok 1%), então o percentual de fixos pode variar um pouco. Clique em Atualizar daqui a alguns minutos.</Alert>}
      {desvio && <Alert type="warning">
        <strong>Vale revisar os gastos fixos.</strong>{' '}
        {desvio.fixos && <>No DRE, a média dos gastos fixos (sem publicidade) passou de {brl(desvio.fixos.antes)} para {brl(desvio.fixos.agora)} por mês desde a sua última revisão, em {desvio.em}. </>}
        {desvio.receita && <>O faturamento real desde o início do plano foi de {brl(desvio.receita.real)} por mês, e a calculadora usa {brl(desvio.receita.esperado)}. </>}
        {desvio.ads.length > 0 && <>O anúncio real passou do percentual salvo em {desvio.ads.map(a => `${a.nome} (real ${pct(a.real)}, salvo ${pct(a.salvo)})`).join(', ')}: a diferença é mídia que o preço não está cobrindo. Acerte o percentual na aba Gastos variáveis por canal ou reduza a verba. </>}
        {(desvio.fixos || desvio.receita) && <>A calculadora continua com o que você salvou. Para acertar, abra a aba Gastos fixos.</>}
      </Alert>}
      {n.faturamentoNecessario == null && <Alert type="error">Os gastos variáveis médios ({pct(c.vMedio)}) mais a margem desejada ({pct(cfg.margem, 0)}) passam de 100%: não existe faturamento que feche a conta. Revise os percentuais.</Alert>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4 border-2 border-rdb-300 bg-rdb-50">
          <div className="text-xs text-tinta-fraca">Markup global</div>
          <div className="text-3xl font-bold font-titulo text-rdb-800 tabular-nums">{dec(n.markupGlobal)}</div>
          <div className="text-[11px] text-tinta-fraca mt-0.5">Preço rápido de um produto novo: custo × {dec(n.markupGlobal)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-tinta-fraca">Gastos fixos por mês</div>
          <div className="text-2xl font-bold font-titulo tabular-nums">{brl(c.totalFixos)}</div>
          <div className="text-[11px] text-tinta-fraca mt-0.5">{pct(n.pctFixos)} {cfg.faturamentoEsperado ? `do faturamento esperado (${brl(cfg.faturamentoEsperado)})` : 'do faturamento necessário'}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-tinta-fraca">Faturamento necessário por mês</div>
          <div className="text-2xl font-bold font-titulo tabular-nums">{brl(n.faturamentoNecessario)}</div>
          <div className="text-[11px] text-tinta-fraca mt-0.5">para pagar tudo e sobrar {pct(cfg.margem, 0)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-tinta-fraca">Margem de lucro desejada</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <input className="inp w-20 text-right text-lg font-bold" inputMode="decimal" value={margemTxt} onChange={e => setMargemTxt(e.target.value)}
              onBlur={() => { const m = num(margemTxt); if (m != null && Math.abs(m / 100 - cfg.margem) > 1e-9) salvar({ margem: m / 100 }, 'Margem desejada salva. Todos os preços foram recalculados.') }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
            <span className="text-lg font-bold">%</span>
          </div>
          <div className="text-[11px] text-tinta-fraca mt-0.5">Variáveis médios do negócio: {pct(c.vMedio)}</div>
        </div>
      </div>

      <div className="card p-2 flex gap-1 flex-wrap">
        {ABAS.map(a => (
          <button key={a.id} onClick={() => setAba(a.id)}
            className={`text-sm px-3 py-1.5 rounded-lg ${aba === a.id ? 'bg-limao text-rdb-800 font-semibold' : 'text-tinta hover:bg-rdb-50'}`}>{a.nome}</button>
        ))}
      </div>

      {/* ── CALCULADORA ── */}
      {aba === 'calculadora' && (<>
        <div className="card p-3 flex items-center gap-2 flex-wrap">
          {seletorCanal}
          <div className="flex items-center gap-1.5 flex-1 min-w-48 bg-rdb-50 border border-rdb-100 rounded-lg px-2.5 py-1.5">
            <Search size={13} className="text-tinta-fraca" />
            <input className="flex-1 text-sm outline-none bg-transparent" placeholder="Filtrar por nome ou SKU…" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <label className="text-xs flex items-center gap-1.5 text-tinta">Situação
            <select className="inp-sm w-auto" value={situacao} onChange={e => setSituacao(e.target.value)}>
              <option value="todas">Todas ({linhas.length})</option>
              <option value="com_alerta">Qualquer alerta ({nAlertas})</option>
              {SITUACOES.map(([k, rot]) => <option key={k} value={k}>{rot} ({contagem[k] ?? 0})</option>)}
            </select>
          </label>
        </div>
        {naoFecha && (canal === 'fisica' || canal === 'online')
          ? <Alert type="warning">{AVISO_NAO_FECHA} Variáveis do canal: {pct(c.varCanal[canal])} + fixos {pct(n.pctFixos)} + margem {pct(cfg.margem, 0)} passam de 100%.</Alert>
          : <p className="text-xs text-tinta-fraca">Neste canal: variáveis {pct(c.varCanal[canal])} + fixos {pct(n.pctFixos)} + margem {pct(cfg.margem, 0)}. <strong className="text-tinta">Markup mínimo da empresa: {dec(markupMinimo(c.varCanal[canal], n.pctFixos ?? 0, cfg.margem))}</strong>. {canal === 'fisica' || canal === 'online' ? 'O preço atual é o cadastrado no Bling (por kg no granel).' : canal === 'ml' ? 'Cada linha é um anúncio seu no Full, com o preço do anúncio e o custo do pacote.' : canal === 'shopee' ? 'Cada linha é um anúncio seu, com o preço da venda mais recente (60 dias) e o custo do pacote.' : 'O TikTok ainda não tem os anúncios ligados ao sistema: cada linha usa o preço da Shopee como referência.'} <strong className="text-tinta">Lucro hoje</strong> é o que sobra com o preço atual depois de tudo; <strong className="text-tinta">Preço para a meta</strong> é quanto precisaria custar para o lucro chegar a {pct(cfg.margem, 0)}.</p>}
        <div className="card-tight overflow-x-auto">
          <table className="w-full">
            <thead className="tbl-head"><tr>
              <th className="th w-8" title="Produto estratégico (de entrada): fica abaixo da meta de propósito e não gera alerta" /><th className="th">Produto</th>
              <th className="th-r">Preço atual</th><th className="th-r" title="Preço que paga tudo e deixa a margem de lucro desejada. É uma referência, não uma ordem: confira o mercado antes">Preço para a meta</th><th className="th-r" title="Preço do concorrente na loja online; vale também para a loja física">Mercado</th>
              <th className="th-r" title="Margem de lucro com o preço de hoje, depois de pagar custo, variáveis e a parte dos gastos fixos">Lucro hoje</th><th className="th-r" title="O que sobra da venda para pagar os gastos fixos: preço menos custo e gastos variáveis">Contribuição</th><th className="th">Situação</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {visiveis.slice(0, 400).map(({ p, calc, s, mercado, sMercado, estrategico, alerta }) => (
                <tr key={p.chave} className="tr-row">
                  <td className="td">{p.anuncio ? null : <button onClick={() => alternarEstrategico(p.sku)} title={estrategico ? 'Produto estratégico: clique para desmarcar' : 'Marcar como produto estratégico'}>
                    <Star size={14} className={estrategico ? 'text-atencao fill-current' : 'text-gray-300 hover:text-atencao'} /></button>}</td>
                  <td className="td max-w-[17rem]"><div className="text-sm font-medium text-tinta truncate" title={p.nome}>{p.nome}</div>
                    {p.anuncio
                      ? <div className="text-[11px] text-tinta-fraca"><span className="font-mono">{p.sku}</span>{p.anuncio.gramas ? ` · ${p.anuncio.gramas >= 1000 ? p.anuncio.gramas / 1000 + ' kg' : p.anuncio.gramas + ' g'}` : ''}{p.anuncio.unidades > 1 ? ` × ${p.anuncio.unidades}` : ''} · custo do pacote {brl(p.custo)}</div>
                      : <div className="text-[11px] text-tinta-fraca"><span className="font-mono">{p.sku}</span> · custo {brl(p.custo)}/{p.unidade} · vende {p.qtdMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} {p.unidade}/mês</div>}</td>
                  <td className="td-r tabular-nums">{brl(p.precoAtual)}</td>
                  <td className="td-r tabular-nums"><div className="font-bold text-rdb-800">{calc != null ? brl(calc) : <span className="text-xs font-normal text-atencao">não fecha</span>}</div>
                    {calc != null && p.precoAtual ? <div className={`text-[11px] ${p.precoAtual < calc ? 'text-perigo' : 'text-ok'}`} title="Quanto o seu preço de hoje está abaixo ou acima do preço calculado">hoje está {pct(Math.abs(p.precoAtual / calc - 1))} {p.precoAtual < calc ? 'abaixo' : 'acima'}</div> : null}</td>
                  <td className="td-r">{p.anuncio ? <span className="text-[11px] text-tinta-fraca">veja na extensão</span> : <>
                    <input key={p.sku + (mercado ?? '')} className="inp-sm w-[4.5rem] text-right" inputMode="decimal" placeholder="—" defaultValue={mercado != null ? mercado.toFixed(2).replace('.', ',') : ''}
                      onBlur={e => { const t = e.target.value.trim(); const v = t === '' ? null : num(t); if (t !== '' && (v == null || v <= 0)) { e.target.value = ''; return } if ((v ?? null) !== (mercado ?? null)) salvar({ mercado: { [p.sku]: v } }, 'Preço de mercado anotado.') }}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                    {sMercado && <div className={`text-[11px] tabular-nums ${sMercado.lucroPct < 0 ? 'text-perigo' : sMercado.lucroPct < c.cfg.margem ? 'text-atencao' : 'text-ok'}`} title="Margem de lucro se você vendesse pelo preço do mercado">lucro {pct(sMercado.lucroPct)}</div>}
                  </>}</td>
                  <td className="td-r tabular-nums">{s ? <><div className={`font-bold ${s.lucroPct < 0 ? 'text-perigo' : s.lucroPct < c.cfg.margem ? 'text-atencao' : 'text-ok'}`}>{pct(s.lucroPct)}</div><div className="text-[11px] text-tinta-fraca">markup {dec(s.markup)}</div></> : '—'}</td>
                  <td className={`td-r tabular-nums text-xs ${s && s.mcValor < 0 ? 'text-perigo font-bold' : ''}`}>{s ? <>{brl(s.mcValor)}<div className="text-[11px] text-tinta-fraca">{pct(s.mcPct)}</div></> : '—'}</td>
                  <td className="td">{alerta ? <span className={`text-[11px] font-semibold rounded-full border px-2 py-0.5 whitespace-nowrap ${ROTULO_ALERTA[alerta].cls}`}>{ROTULO_ALERTA[alerta].txt}</span>
                    : estrategico ? <span className="text-[11px] text-atencao">estratégico</span> : s ? <span className="text-[11px] text-ok">dentro da meta</span> : <span className="text-[11px] text-tinta-fraca">sem preço</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-tinta-fraca">
          {canal === 'fisica' || canal === 'online'
            ? <>{d.produtos.length} produtos com venda nos últimos 90 dias e custo cadastrado{d.semCusto > 0 ? ` (${d.semCusto} com venda ficaram de fora por falta de custo)` : ''}. Os kits não aparecem: a venda deles já conta nos componentes.</>
            : <>{linhas.length} anúncios. As taxas são as da tela Precificar marketplaces, mais o anúncio de {pct(cfg.canais[canal].anuncio || 0)} deste canal; o lucro é a sobra menos a parte dos gastos fixos.{canal === 'ml' && (d.mlSemFull ?? 0) > 0 ? ` ${d.mlSemFull} anúncios sem Full ficaram de fora desta aba.` : ''}{(d.anunciosSemConta ?? 0) > 0 ? ` ${d.anunciosSemConta} anúncios não entraram por falta de cadastro, custo ou gramatura.` : ''} Quando o preço para a meta aparece como "não fecha", nenhum preço paga os fixos e ainda dá a margem nesse canal: decida pela contribuição.</>}{' '}
          Produto com margem de contribuição positiva ajuda a pagar a estrutura, mesmo abaixo da meta: não corte só por isso.
        </p>

        {c.dre && (
          <div className="card p-4 max-w-xl">
            <h2 className="section-title mb-2">Prova: o mês com todos os produtos no preço calculado</h2>
            <table className="w-full text-sm">
              <tbody>
                {[
                  ['Faturamento', c.dre.faturamento, null, false],
                  ['(−) Custo dos produtos (CMV)', -c.dre.cmv, c.dre.cmv / c.dre.faturamento, false],
                  ['(−) Gastos variáveis', -c.dre.variaveis, c.vMedio, false],
                  ['= Margem de contribuição', c.dre.contribuicao, c.dre.contribuicaoPct, true],
                  ['(−) Gastos fixos', -c.dre.fixos, c.dre.fixos / c.dre.faturamento, false],
                  ['= Lucro', c.dre.lucro, c.dre.lucroPct, true],
                ].map(([rot, val, p, forte]) => (
                  <tr key={String(rot)} className={forte ? 'border-t border-rdb-200 font-bold' : ''}>
                    <td className="py-1">{rot}</td><td className="py-1 text-right tabular-nums">{brl(val as number)}</td>
                    <td className="py-1 text-right tabular-nums text-tinta-fraca w-20">{p != null ? pct(p as number) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-tinta-fraca mt-2">O lucro tem que bater com a margem desejada ({pct(cfg.margem, 0)}). A conta usa o gasto variável médio do negócio.</p>
          </div>
        )}
      </>)}

      {/* ── GASTOS FIXOS ── */}
      {aba === 'fixos' && (
        <div className="card p-4 space-y-3 max-w-3xl">
          {planejado && <p className="text-sm"><strong>Custo fixo planejado no Farol.</strong> <span className="text-tinta-fraca">As linhas marcadas &quot;do Farol&quot; chegam prontas e acompanham o Farol sozinhas, todo dia. Para mudar, altere o planejamento lá. Não crie linha de ajuste aqui: ela contaria em dobro.</span></p>}
          <p className="text-sm text-tinta-fraca">Valor por mês de cada gasto fixo{planejado ? '' : ' (use a média dos últimos 3 meses do DRE)'}. Entram pró-labore, salários e encargos, provisões de 13º e férias, aluguel, contador, sistemas, internet, energia e água. A publicidade aparece só como informação e fica fora da soma: o anúncio entra como percentual de cada canal, na aba Gastos variáveis. Investimentos (computador, móveis, veículo) não entram. Um valor negativo funciona como ajuste, para descontar algo que o DRE ainda não mostra.</p>
          {fixos.map((f, i) => (
            <div key={i} className={`flex items-center gap-2 ${f.dre === DRE_PUBLICIDADE ? 'opacity-60' : ''}`}>
              {f.dre === DRE_PUBLICIDADE && <span className="text-[10px] font-bold bg-rdb-100 text-tinta-fraca rounded px-1.5 py-0.5 whitespace-nowrap">fora da soma</span>}
              {planejado && f.dre != null && f.dre !== DRE_PUBLICIDADE && <span className="text-[10px] font-bold bg-rdb-100 text-tinta-fraca rounded px-1.5 py-0.5 whitespace-nowrap">do Farol</span>}
              <input className="inp flex-1" value={f.nome} placeholder="Nome do gasto" disabled={planejado && f.dre != null} onChange={e => setFixos(l => l.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))} />
              <span className="text-sm text-tinta-fraca">R$</span>
              <input className="inp w-32 text-right" inputMode="decimal" value={f.valor} disabled={planejado && f.dre != null} onChange={e => setFixos(l => l.map((x, k) => (k === i ? { ...x, valor: e.target.value } : x)))} />
              {planejado && f.dre != null ? <span className="w-[15px]" /> : <button onClick={() => setFixos(l => l.filter((_, k) => k !== i))} className="text-tinta-fraca hover:text-perigo" title="Remover"><Trash2 size={15} /></button>}
            </div>
          ))}
          <div className="flex items-center gap-2 pt-3 border-t border-rdb-100">
            <label className="text-sm flex-1"><strong>Faturamento esperado por mês</strong><span className="block text-xs text-tinta-fraca">O percentual de custo fixo é o total acima dividido por este valor. {planejado ? 'Vem do Farol; se você digitar outro valor aqui, o digitado vale. Deixe em branco para voltar ao do Farol.' : 'Deixe em branco para a calculadora usar o faturamento necessário.'}</span></label>
            <span className="text-sm text-tinta-fraca">R$</span>
            <input className="inp w-32 text-right" inputMode="decimal" value={fatTxt} onChange={e => setFatTxt(e.target.value)} />
            <span className="w-[15px]" />
          </div>
          {d.dre && planejado && <p className="text-xs text-tinta-fraca">Custo fixo planejado no Farol (lido em {new Date(d.dre.lidoEm).toLocaleDateString('pt-BR')}): {brl(d.dre.totalFixo ?? d.dre.fixos)} por mês{d.dre.receita ? <> sobre faturamento de {brl(d.dre.receita)}</> : null}{d.dre.pctFixo != null ? <>, {String(d.dre.pctFixo).replace('.', ',')}% de custo fixo</> : null}. A calculadora relê o Farol todo dia. O anúncio de cada canal também vem do Farol, na aba Gastos variáveis.</p>}
          {d.dre && !planejado && <p className="text-xs text-tinta-fraca">Conferência automática com o DRE (lida em {new Date(d.dre.lidoEm).toLocaleDateString('pt-BR')}): gastos fixos sem publicidade {brl(d.dre.fixos)} por mês{d.dre.receita ? <>, faturamento {brl(d.dre.receita)} por mês</> : null}{d.dre.publicidade != null ? <>, publicidade {brl(d.dre.publicidade)} por mês</> : null}, na média dos últimos 3 meses fechados. A calculadora relê o DRE todo dia. O faturamento esperado e o anúncio são o plano de 2027 e só passam a ser comparados com o real quando janeiro de 2027 fechar; os gastos fixos avisam antes, se mudarem mais de 8%.</p>}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-rdb-100">
            <div className="flex gap-2">
              <button className="btn-ghost text-xs" onClick={() => setFixos(l => [...l, { nome: '', valor: '0,00' }])}><Plus size={13} /> Adicionar gasto</button>
              {!planejado && <button className="btn-ghost text-xs" onClick={atualizarPeloDre} disabled={puxando} title="Traz do DRE do Farol a média dos últimos 3 meses fechados">{puxando ? <Spinner size={13} /> : <RefreshCw size={13} />} Atualizar pelo DRE</button>}
            </div>
            <div className="text-sm">Total: <strong className="text-lg">{brl(totalRascunho)}</strong> por mês{num(fatTxt) ? <> · <strong>{pct(totalRascunho / num(fatTxt)!)}</strong> de custo fixo</> : null}</div>
            <button className="btn-primary" onClick={() => {
              const lista: GastoFixo[] = []
              for (const f of fixos) { if (!f.nome.trim()) continue; const v = num(f.valor); if (v == null) { setErro(`Valor inválido em "${f.nome}".`); return } lista.push(f.dre ? { nome: f.nome.trim(), valor: v, dre: f.dre } : { nome: f.nome.trim(), valor: v }) }
              const fat = fatTxt.trim() ? num(fatTxt) : null
              if (fatTxt.trim() && (fat == null || fat < 1000)) { setErro('Faturamento esperado inválido.'); return }
              salvar({ fixos: lista, faturamentoEsperado: fat }, 'Gastos fixos salvos. Todos os preços foram recalculados.')
            }}>Salvar gastos fixos</button>
          </div>
          {!planejado && <p className="text-xs text-tinta-fraca">&quot;Atualizar pelo DRE&quot; troca só as quatro linhas que vêm do DRE do Farol (lojas e canais, compartilhados, publicidade e sem classificação) pela média dos últimos 3 meses fechados. As linhas que você criou, como as provisões e os ajustes, ficam como estão. Nada muda nos preços até você salvar.</p>}
        </div>
      )}

      {/* ── VARIÁVEIS POR CANAL ── */}
      {aba === 'variaveis' && (
        <div className="card p-4 space-y-3">
          <p className="text-sm text-tinta-fraca">Só percentuais do preço, nunca valores do mês. O Simples é um só para a empresa ({pct(d.simples)}) e muda em Configurações.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="tbl-head"><tr><th className="th">Item</th>{CANAIS_CHEIO.map(x => <th key={x.id} className="th-r">{x.nome}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                <tr><td className="td">Simples (alíquota efetiva)</td>{CANAIS_CHEIO.map(x => <td key={x.id} className="td-r text-tinta-fraca">{pct(d.simples)}</td>)}</tr>
                {CAMPOS_VARIAVEIS.map(f => (
                  <tr key={f.chave}>
                    <td className="td">{f.rotulo}{f.tipo === 'pct' ? ' (%)' : ''}</td>
                    {CANAIS_CHEIO.map(x => (
                      <td key={x.id} className="td-r"><input className="inp-sm w-20 text-right" inputMode="decimal" value={vars[`${x.id}.${f.chave}`] ?? ''}
                        onChange={e => setVars(v => ({ ...v, [`${x.id}.${f.chave}`]: e.target.value }))} /></td>
                    ))}
                  </tr>
                ))}
                {anuncioReal.length > 0 && (
                  <tr className="bg-rdb-50/60">
                    <td className="td text-xs text-tinta-fraca">{plano ? `Anúncio real (gasto ÷ venda do próprio canal, ${mesAno(plano.inicio)} a ${mesAno(plano.fim)})` : 'Só referência, antes do plano de 2027: anúncio dos últimos 3 meses fechados'}</td>
                    {CANAIS_CHEIO.map(x => {
                      const a = anuncioReal.find(r => r.id === x.id)
                      return <td key={x.id} className={`td-r text-xs ${plano && a && a.real - a.salvo > 0.015 ? 'text-perigo font-semibold' : 'text-tinta-fraca'}`}>{a ? pct(a.real) : '—'}</td>
                    })}
                  </tr>
                )}
                <tr className="font-bold border-t border-rdb-200"><td className="td">Total de variáveis (%)</td>{CANAIS_CHEIO.map(x => <td key={x.id} className="td-r">{pct(c.varCanal[x.id])}</td>)}</tr>
                <tr><td className="td">Participação no faturamento (90 dias)</td>{CANAIS_CHEIO.map(x => <td key={x.id} className="td-r text-tinta-fraca">{pct((c.part[x.id] || 0) / 100)}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <button className="btn-primary" onClick={() => {
              const canais = {} as Record<CanalId, VariaveisCanal>
              for (const x of CANAIS_CHEIO) {
                const o = {} as VariaveisCanal
                for (const f of CAMPOS_VARIAVEIS) { const v = num(vars[`${x.id}.${f.chave}`] ?? ''); if (v == null || v < 0) { setErro(`Valor inválido em ${x.nome}: ${f.rotulo}.`); return } o[f.chave] = f.tipo === 'pct' ? v / 100 : v }
                canais[x.id] = o
              }
              salvar({ canais }, 'Gastos variáveis salvos. Todos os preços foram recalculados.')
            }}>Salvar variáveis</button>
          </div>
          {!plano && <p className="text-xs text-tinta-fraca">Os percentuais de anúncio são o plano de 2027. A conferência com o gasto real começa sozinha quando janeiro de 2027 fechar; até lá, o histórico aparece só como referência e não gera aviso.</p>}
          {plano && anuncioReal.length > 0 && (
            <p className={`text-xs ${totalAds.gasto > totalAds.coberto * 1.05 ? 'text-perigo font-semibold' : 'text-tinta-fraca'}`}>
              Conferência do anúncio: com os percentuais salvos, o preço cobre {brl(totalAds.coberto)} de publicidade por mês; o gasto real no DRE foi de {brl(totalAds.gasto)} por mês.
              {totalAds.gasto > totalAds.coberto * 1.05 ? ` Faltam ${brl(totalAds.gasto - totalAds.coberto)} por mês sem cobertura no preço.` : ' Está coberto.'}
              {' '}A conferência é refeita sozinha todo dia; se o real passar do salvo, aparece um aviso no topo da tela.
            </p>
          )}
          <p className="text-xs text-tinta-fraca">A perda no fracionamento entra só aqui, como percentual, para não contar duas vezes. O custo variável por unidade (tarifa fixa do canal, embalagem do pedido) soma ao custo do produto na fórmula.</p>
        </div>
      )}

      {/* ── SIMULAÇÃO ── */}
      {aba === 'simulacao' && (
        <div className="card p-4 space-y-3 max-w-3xl">
          <p className="text-sm text-tinta-fraca">Modo inverso: escolha o produto, o canal e o preço que você quer (ou que o mercado aceita) e veja a margem que fica.</p>
          {seletorCanal}
          <div className="relative">
            <input className="inp w-full" placeholder="Digite o nome ou o SKU do produto…" value={prodSim ? `${prodSim.nome} (${prodSim.sku})` : simBusca}
              onChange={e => { setSimSku(''); setSimBusca(e.target.value) }} />
            {!prodSim && simBusca.trim().length >= 2 && (
              <div className="absolute z-10 left-0 right-0 bg-white border border-rdb-200 rounded-lg shadow mt-1 max-h-60 overflow-auto">
                {d.produtos.filter(p => p.nome.toLowerCase().includes(simBusca.toLowerCase()) || p.sku.toLowerCase().includes(simBusca.toLowerCase())).slice(0, 12).map(p => (
                  <button key={p.sku} className="block w-full text-left text-sm px-3 py-1.5 hover:bg-rdb-50"
                    onClick={() => { setSimSku(p.sku); setSimPreco(p.precoAtual ? p.precoAtual.toFixed(2).replace('.', ',') : '') }}>{p.nome} <span className="text-tinta-fraca font-mono text-xs">{p.sku}</span></button>
                ))}
              </div>
            )}
          </div>
          {prodSim && (<>
            <div className="flex items-center gap-2 flex-wrap text-sm">
              Preço que eu quero: R$ <input className="inp w-28 text-right text-lg font-bold" inputMode="decimal" value={simPreco} onChange={e => setSimPreco(e.target.value)} autoFocus />
              <span className="text-tinta-fraca">por {prodSim.unidade} · custo {brl(prodSim.custo)}</span>
              {cfg.mercado?.[prodSim.sku] != null && <button className="btn-ghost text-xs" onClick={() => setSimPreco(cfg.mercado[prodSim.sku].toFixed(2).replace('.', ','))}>usar o preço do mercado ({brl(cfg.mercado[prodSim.sku])})</button>}
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-rdb-50 p-3"><div className="text-xs text-tinta-fraca">Preço atual</div><div className="text-lg font-bold tabular-nums">{brl(prodSim.precoAtual)}</div></div>
              <div className="rounded-lg bg-rdb-50 p-3"><div className="text-xs text-tinta-fraca">Preço calculado</div><div className="text-lg font-bold tabular-nums text-rdb-800">{simCalc != null ? brl(simCalc) : 'não fecha'}</div></div>
              <div className="rounded-lg bg-rdb-50 p-3"><div className="text-xs text-tinta-fraca">Seu preço x calculado</div><div className="text-lg font-bold tabular-nums">{simCalc != null && num(simPreco) ? pct(num(simPreco)! / simCalc - 1) : '—'}</div></div>
            </div>
            {simCalc == null && <Alert type="warning">{AVISO_NAO_FECHA}</Alert>}
            {simRes && (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className={`rounded-lg border-2 p-3 ${simRes.mcValor < 0 ? 'border-perigo/40 bg-perigo/5' : 'border-ok/40 bg-ok/5'}`}><div className="text-xs text-tinta-fraca">Margem de contribuição</div><div className="text-xl font-bold tabular-nums">{brl(simRes.mcValor)}</div><div className="text-sm tabular-nums">{pct(simRes.mcPct)}</div></div>
                <div className={`rounded-lg border-2 p-3 ${simRes.lucroPct < 0 ? 'border-perigo/40 bg-perigo/5' : simRes.lucroPct < cfg.margem ? 'border-atencao/40 bg-atencao/5' : 'border-ok/40 bg-ok/5'}`}><div className="text-xs text-tinta-fraca">Margem de lucro (depois dos fixos)</div><div className="text-xl font-bold tabular-nums">{pct(simRes.lucroPct)}</div><div className="text-xs text-tinta-fraca">meta {pct(cfg.margem, 0)}</div></div>
                <div className="rounded-lg border-2 border-rdb-100 p-3"><div className="text-xs text-tinta-fraca">Markup</div><div className="text-xl font-bold tabular-nums">{dec(simRes.markup)}</div><div className="text-xs text-tinta-fraca">mínimo {dec(markupMinimo(c.varCanal[canal], n.pctFixos ?? 0, cfg.margem))}</div></div>
              </div>
            )}
            {simRes && simRes.mcValor > 0 && simRes.lucroPct < cfg.margem && <p className="text-xs text-tinta-fraca">A margem de contribuição é positiva: nesse preço o produto ajuda a pagar a estrutura, mas fica abaixo da meta de lucro.</p>}
            <p className="text-xs text-tinta-fraca">Antes de aplicar um preço, confira os três lados: o mercado (anote o preço do concorrente na coluna &quot;Preço do mercado&quot; da calculadora), o valor percebido da marca e o financeiro, que é o número daqui.</p>
          </>)}
        </div>
      )}
    </div>
  )
}
