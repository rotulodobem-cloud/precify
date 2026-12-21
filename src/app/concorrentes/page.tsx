'use client'
// Concorrentes: os anúncios que a extensão leu no Mercado Livre e na Shopee,
// agrupados pelo produto da loja a que foram ligados, com o preço de agora,
// se subiu ou baixou, quanto vendem e a sobra que a loja teria naquele preço.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Search, RefreshCw, ChevronDown, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react'
import { Spinner, Alert } from '@/components/ui'

interface Anuncio {
  id: string; canal: 'ml' | 'shopee'; titulo: string; loja: string | null; url: string | null; full: boolean | null; meu: boolean
  sku: string | null; produto: string | null; gramas: number | null; unidades: number
  preco: number | null; precoKg: number | null; precoAnterior: number | null; diaAnterior: string | null
  vendidosMes: number | null; vendidosTotal: number | null; vendidosFaixa: boolean; vendasDia: number | null
  opinioes: number | null; nota: number | null
  dia: string; dias: number
  sobra: { valor: number; pct: number; semaforo: 'VERDE' | 'AMARELO' | 'VERMELHO' } | null
}
interface Leitura { dia: string; preco: number | null; precoDe: number | null; vendidosTotal: number | null; vendidosFaixa: boolean; vendidosMes: number | null; opinioes: number | null; nota: number | null; patrocinado: boolean | null }

const NOME = { ml: 'Mercado Livre', shopee: 'Shopee' } as const
const COR = { ml: 'bg-yellow-100 text-yellow-900', shopee: 'bg-orange-100 text-orange-800' } as const
const COR_SOBRA = { VERDE: 'text-ok', AMARELO: 'text-atencao', VERMELHO: 'text-perigo' } as const
const int = (v: number | null) => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'))
const brl = (v: number | null) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`
const data = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const mudou = (a: Anuncio) => a.preco != null && a.precoAnterior != null && Math.abs(a.preco - a.precoAnterior) >= 0.01
const vendas = (a: { canal?: string; vendidosMes: number | null; vendidosTotal: number | null; vendidosFaixa: boolean }) =>
  a.vendidosMes != null ? `${int(a.vendidosMes)}/mês` : a.vendidosTotal != null ? `${a.vendidosFaixa ? '+' : ''}${int(a.vendidosTotal)} no total` : '—'

function Historico({ id }: { id: string }) {
  const [h, setH] = useState<Leitura[] | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    fetch(`/api/concorrentes/anuncios?id=${encodeURIComponent(id)}`)
      .then(async r => (r.ok ? setH((await r.json()).historico) : setErro('Não foi possível carregar o histórico.')))
      .catch(() => setErro('Falha de conexão.'))
  }, [id])
  if (erro) return <div className="p-3"><Alert type="error">{erro}</Alert></div>
  if (!h) return <div className="flex items-center gap-2 text-sm text-tinta-fraca p-3"><Spinner size={14} /> Carregando…</div>
  return (
    <div className="p-3 bg-rdb-50/60">
      {h.length < 2 && <p className="text-xs text-tinta-fraca mb-2">Só há uma leitura deste anúncio. O histórico se forma cada vez que você abre a busca ou o anúncio com a extensão, em dias diferentes.</p>}
      <table className="w-full max-w-xl text-sm bg-white rounded-lg overflow-hidden border border-rdb-100">
        <thead className="tbl-head"><tr><th className="th">Dia</th><th className="th-r">Preço</th><th className="th-r">Vendas</th><th className="th-r">Opiniões</th></tr></thead>
        <tbody className="divide-y divide-gray-50">
          {[...h].reverse().map((l, i, arr) => {
            const antes = arr[i + 1]
            const dif = l.preco != null && antes?.preco != null ? l.preco - antes.preco : 0
            return (
              <tr key={l.dia}>
                <td className="td text-xs">{data(l.dia)}{l.patrocinado ? <span className="ml-1.5 text-[10px] font-bold bg-amber-500 text-white rounded px-1">AD</span> : null}</td>
                <td className="td-r tabular-nums">
                  {brl(l.preco)}
                  {Math.abs(dif) >= 0.01 && <span className={`ml-1 text-xs ${dif > 0 ? 'text-ok' : 'text-perigo'}`}>{dif > 0 ? '▲' : '▼'} {brl(Math.abs(dif))}</span>}
                </td>
                <td className="td-r text-xs tabular-nums">{vendas(l)}</td>
                <td className="td-r text-xs tabular-nums">{int(l.opinioes)}{l.nota != null ? ` · ${l.nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}★` : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Tabela({ itens }: { itens: Anuncio[] }) {
  const [aberto, setAberto] = useState<string | null>(null)
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="tbl-head"><tr>
          <th className="th w-8" /><th className="th">Anúncio</th><th className="th-r">Preço</th><th className="th-r">Por kg</th>
          <th className="th-r">Vendas</th><th className="th-r">Sua sobra nesse preço</th><th className="th-r">Visto em</th>
        </tr></thead>
        <tbody className="divide-y divide-gray-50">
          {itens.map(a => {
            const dif = mudou(a) ? a.preco! - a.precoAnterior! : 0
            return (
              <Fragment key={a.id}>
                <tr className={`tr-row cursor-pointer ${a.meu ? 'bg-amber-50' : ''}`} onClick={() => setAberto(aberto === a.id ? null : a.id)}>
                  <td className="td text-tinta-fraca">{aberto === a.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                  <td className="td max-w-md">
                    <div className="text-xs font-medium text-tinta">
                      {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer" className="hover:underline" onClick={e => e.stopPropagation()}>{a.titulo}</a> : a.titulo}
                      {a.meu && <span className="ml-1.5 text-[10px] font-bold bg-rdb-700 text-white rounded px-1">VOCÊ</span>}
                      {a.full && <span className="ml-1.5 text-[10px] font-bold bg-emerald-600 text-white rounded px-1">FULL</span>}
                    </div>
                    <div className="text-[11px] text-tinta-fraca mt-0.5">
                      <span className={`font-semibold rounded-full px-1.5 py-px mr-1.5 ${COR[a.canal]}`}>{NOME[a.canal]}</span>
                      {a.loja}
                    </div>
                  </td>
                  <td className="td-r tabular-nums whitespace-nowrap">
                    <div className="font-bold">{brl(a.preco)}</div>
                    {dif !== 0 && (
                      <div className={`text-[11px] font-semibold ${dif > 0 ? 'text-ok' : 'text-perigo'}`}>
                        {dif > 0 ? <ArrowUp size={10} className="inline" /> : <ArrowDown size={10} className="inline" />} era {brl(a.precoAnterior)} em {data(a.diaAnterior!)}
                      </div>
                    )}
                  </td>
                  <td className="td-r text-xs tabular-nums whitespace-nowrap">{brl(a.precoKg)}</td>
                  <td className="td-r text-xs tabular-nums whitespace-nowrap">
                    <div className="font-semibold">{vendas(a)}</div>
                    {a.vendasDia != null && a.vendasDia > 0 && <div className="text-[11px] text-tinta-fraca">≈ {a.vendasDia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por dia</div>}
                  </td>
                  <td className="td-r tabular-nums whitespace-nowrap">
                    {a.meu ? <span className="text-xs text-tinta-fraca">é o seu</span> : a.sobra ? (
                      <span className={`font-bold ${COR_SOBRA[a.sobra.semaforo]}`}>{brl(a.sobra.valor)} <span className="text-xs font-semibold">({pct(a.sobra.pct)})</span></span>
                    ) : <span className="text-xs text-tinta-fraca">{a.sku ? 'falta custo ou gramatura' : '—'}</span>}
                  </td>
                  <td className="td-r text-xs text-tinta-fraca whitespace-nowrap">{data(a.dia)}{a.dias > 1 ? ` · ${a.dias} dias` : ''}</td>
                </tr>
                {aberto === a.id && <tr><td colSpan={7} className="p-0"><Historico id={a.id} /></td></tr>}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

type Ordem = 'preco' | 'vendas'
type Filtro = 'todos' | 'mudou' | 'vence'

export default function ConcorrentesPage() {
  const [lista, setLista] = useState<Anuncio[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [canal, setCanal] = useState<'todos' | 'ml' | 'shopee'>('todos')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [ordem, setOrdem] = useState<Ordem>('preco')
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  const carregar = useCallback(async () => {
    setLoading(true); setErro('')
    try {
      const r = await fetch('/api/concorrentes/anuncios')
      if (!r.ok) throw new Error()
      setLista((await r.json()).anuncios)
    } catch { setErro('Não foi possível carregar os concorrentes.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const { grupos, semVinculo } = useMemo(() => {
    const termos = busca.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const passa = (a: Anuncio) => {
      if (canal !== 'todos' && a.canal !== canal) return false
      if (filtro === 'mudou' && !mudou(a)) return false
      // "vence": o concorrente está num preço em que a loja ficaria no vermelho
      if (filtro === 'vence' && !(a.sobra && a.sobra.semaforo === 'VERMELHO' && !a.meu)) return false
      const texto = `${a.titulo} ${a.loja ?? ''} ${a.produto ?? ''} ${a.sku ?? ''}`.toLowerCase()
      return termos.every(t => texto.includes(t))
    }
    const ordenar = (xs: Anuncio[]) => [...xs].sort((a, b) => ordem === 'vendas'
      ? (b.vendasDia ?? -1) - (a.vendasDia ?? -1)
      : (a.precoKg ?? a.preco ?? 1e9) - (b.precoKg ?? b.preco ?? 1e9))
    const mapa = new Map<string, Anuncio[]>()
    const soltos: Anuncio[] = []
    for (const a of lista) {
      if (!passa(a)) continue
      if (!a.sku) { soltos.push(a); continue }
      const g = mapa.get(a.sku); if (g) g.push(a); else mapa.set(a.sku, [a])
    }
    const grupos = [...mapa.entries()].map(([sku, itens]) => {
      const outros = itens.filter(i => !i.meu)
      const porKg = outros.map(i => i.precoKg).filter((v): v is number => v != null)
      return {
        sku, nome: itens[0].produto ?? sku, itens: ordenar(itens),
        concorrentes: outros.length, mudaram: itens.filter(mudou).length,
        menorKg: porKg.length ? Math.min(...porKg) : null,
        vendasDia: outros.reduce((s, i) => s + (i.vendasDia ?? 0), 0),
      }
    }).sort((a, b) => b.vendasDia - a.vendasDia || a.nome.localeCompare(b.nome))
    return { grupos, semVinculo: ordenar(soltos) }
  }, [lista, canal, busca, filtro, ordem])

  const alternar = (k: string) => setAbertos(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const botao = (ativo: boolean) => `text-xs px-3 py-1.5 rounded-lg border ${ativo ? 'bg-rdb-700 text-white border-rdb-700' : 'bg-white text-tinta border-rdb-200 hover:bg-rdb-50'}`
  const totalMudou = lista.filter(mudou).length

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Concorrentes</h1>
          <p className="text-sm text-tinta-fraca mt-0.5">Os anúncios que a extensão leu no Mercado Livre e na Shopee, juntos pelo produto a que você ligou cada um.</p>
        </div>
        <button onClick={carregar} className="btn-ghost text-xs" disabled={loading}>{loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Atualizar</button>
      </div>

      <Alert type="info">
        <strong>Sua sobra nesse preço</strong> é quanto ficaria para você por venda se vendesse pelo preço do concorrente, já tirando custo, taxas, frete e imposto, sem contar anúncio.
        Verde dá para acompanhar o preço; <strong>vermelho</strong> quer dizer que naquele preço você perde dinheiro.
        O histórico só anda quando a mesma busca ou anúncio é aberto de novo com a extensão.
      </Alert>
      {erro && <Alert type="error">{erro}</Alert>}

      <div className="card p-3 flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-1 min-w-48 bg-rdb-50 border border-rdb-100 rounded-lg px-2.5 py-1.5">
          <Search size={13} className="text-tinta-fraca" />
          <input className="flex-1 text-sm outline-none bg-transparent" placeholder="Buscar produto, anúncio ou loja…" value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        {(['todos', 'shopee', 'ml'] as const).map(c => (
          <button key={c} onClick={() => setCanal(c)} className={botao(canal === c)}>{c === 'todos' ? 'Todos os canais' : NOME[c]}</button>
        ))}
        <select className="text-xs border border-rdb-200 rounded-lg px-2 py-1.5 bg-white" value={filtro} onChange={e => setFiltro(e.target.value as Filtro)}>
          <option value="todos">Mostrar tudo</option>
          <option value="mudou">Só quem mudou o preço ({totalMudou})</option>
          <option value="vence">Só preço que eu não alcanço</option>
        </select>
        <select className="text-xs border border-rdb-200 rounded-lg px-2 py-1.5 bg-white" value={ordem} onChange={e => setOrdem(e.target.value as Ordem)}>
          <option value="preco">Ordem: mais barato primeiro</option>
          <option value="vendas">Ordem: quem mais vende</option>
        </select>
      </div>

      {loading && <div className="flex items-center gap-2 text-sm text-tinta-fraca"><Spinner size={14} /> Carregando…</div>}
      {!loading && grupos.length === 0 && semVinculo.length === 0 && (
        <div className="card p-8 text-center text-sm text-tinta-fraca">
          Nada para mostrar. Com a extensão instalada, abra uma busca na Shopee ou no Mercado Livre e ligue os anúncios ao seu produto no painel da extensão.
        </div>
      )}

      {grupos.map(g => {
        const aberto = abertos.has(g.sku) || !!busca.trim() || filtro !== 'todos'
        return (
          <div key={g.sku} className="card-tight overflow-hidden">
            <button onClick={() => alternar(g.sku)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-rdb-50">
              {aberto ? <ChevronDown size={16} className="text-tinta-fraca shrink-0" /> : <ChevronRight size={16} className="text-tinta-fraca shrink-0" />}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-tinta truncate">{g.nome}</div>
                <div className="text-xs text-tinta-fraca">{g.sku} · {g.concorrentes} {g.concorrentes === 1 ? 'concorrente' : 'concorrentes'}</div>
              </div>
              {g.mudaram > 0 && <span className="text-[11px] font-semibold bg-atencao/10 text-atencao border border-atencao/30 rounded-full px-2 py-0.5 whitespace-nowrap">{g.mudaram} mudou preço</span>}
              <div className="text-right whitespace-nowrap">
                <div className="text-[11px] text-tinta-fraca">Mais barato</div>
                <div className="text-sm font-bold tabular-nums">{g.menorKg != null ? `${brl(g.menorKg)}/kg` : '—'}</div>
              </div>
              <div className="text-right whitespace-nowrap hidden sm:block">
                <div className="text-[11px] text-tinta-fraca">Vendem juntos</div>
                <div className="text-sm font-bold tabular-nums">{g.vendasDia > 0 ? `≈ ${int(g.vendasDia)}/dia` : '—'}</div>
              </div>
            </button>
            {aberto && <div className="border-t border-rdb-100"><Tabela itens={g.itens} /></div>}
          </div>
        )
      })}

      {semVinculo.length > 0 && (
        <div className="card-tight overflow-hidden">
          <button onClick={() => alternar('__sem')} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-rdb-50">
            {abertos.has('__sem') ? <ChevronDown size={16} className="text-tinta-fraca" /> : <ChevronRight size={16} className="text-tinta-fraca" />}
            <div className="flex-1">
              <div className="font-semibold text-tinta">Ainda sem produto ligado</div>
              <div className="text-xs text-tinta-fraca">{semVinculo.length} anúncios lidos. Sem a ligação não dá para calcular a sua sobra; ligue pelo painel da extensão.</div>
            </div>
          </button>
          {abertos.has('__sem') && <div className="border-t border-rdb-100"><Tabela itens={semVinculo.slice(0, 200)} /></div>}
        </div>
      )}
    </div>
  )
}
