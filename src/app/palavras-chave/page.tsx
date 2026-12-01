'use client'
// Palavras-chave: cada busca aberta no Mercado Livre ou na Shopee com a extensão
// vira uma linha aqui, com a procura, a concorrência e a posição da loja.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Search, RefreshCw, TrendingUp, TrendingDown, ChevronDown, ChevronRight } from 'lucide-react'
import { Spinner, Alert } from '@/components/ui'

interface Palavra {
  canal: 'ml' | 'shopee'; termo: string; dia: string; dias: number
  total: number | null; patrocinadosTopo: number | null
  forca: number | null; forcaAnterior: number | null
  posicao: number | null; organica: number | null; posicaoAnterior: number | null
}
interface Detalhe {
  meuTitulo: string | null
  historico: { dia: string; forca: number | null; total: number | null; patrocinadosTopo: number | null; posicao: number | null; organica: number | null }[]
  topo: { codigo: string; posicao: number | null; patrocinado: boolean; meu: boolean; titulo: string; loja: string | null; url: string | null; full: boolean | null
    preco: number | null; vendidosTotal: number | null; vendidosMes: number | null; vendidosFaixa: boolean }[]
  palavras: { palavra: string; vezes: number; noMeu: boolean }[]
  sugestoes: string[]
}

const NOME = { ml: 'Mercado Livre', shopee: 'Shopee' } as const
const COR = { ml: 'bg-yellow-100 text-yellow-900', shopee: 'bg-orange-100 text-orange-800' } as const
const int = (v: number | null) => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'))
const brl = (v: number | null) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const data = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

function DetalhePalavra({ p }: { p: Palavra }) {
  const [d, setD] = useState<Detalhe | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    fetch(`/api/concorrentes/palavras?canal=${p.canal}&termo=${encodeURIComponent(p.termo)}`)
      .then(async r => (r.ok ? setD(await r.json()) : setErro('Não foi possível carregar os detalhes.')))
      .catch(() => setErro('Falha de conexão.'))
  }, [p.canal, p.termo])
  if (erro) return <Alert type="error">{erro}</Alert>
  if (!d) return <div className="flex items-center gap-2 text-sm text-tinta-fraca p-3"><Spinner size={14} /> Carregando…</div>
  const faltam = d.palavras.filter(x => !x.noMeu)

  return (
    <div className="grid gap-4 lg:grid-cols-2 p-4 bg-rdb-50/60">
      <div className="space-y-4">
        <div>
          <h3 className="section-title mb-1.5">Palavras nos títulos dos 10 primeiros</h3>
          {d.palavras.length === 0 ? <p className="text-sm text-tinta-fraca">Ainda sem títulos suficientes.</p> : (
            <div className="flex flex-wrap gap-1.5">
              {d.palavras.map(x => (
                <span key={x.palavra} title={`${x.vezes} dos líderes usam`}
                  className={`text-xs rounded-full border px-2 py-0.5 ${d.meuTitulo ? (x.noMeu ? 'bg-ok/10 border-ok/30 text-ok' : 'bg-atencao/10 border-atencao/40 text-atencao font-semibold') : 'bg-white border-rdb-200 text-tinta'}`}>
                  {x.palavra} <span className="opacity-60">{x.vezes}</span>
                </span>
              ))}
            </div>
          )}
          {d.meuTitulo ? (
            <p className="text-xs text-tinta-fraca mt-2">
              Seu título: <span className="text-tinta">{d.meuTitulo}</span>.{' '}
              {faltam.length ? <>Em amarelo, o que os líderes usam e o seu título não: <strong className="text-tinta">{faltam.slice(0, 6).map(x => x.palavra).join(', ')}</strong>.</> : 'Seu título já usa as palavras dos líderes.'}
            </p>
          ) : <p className="text-xs text-tinta-fraca mt-2">Seu anúncio não apareceu nessa busca, então não há título seu para comparar. O número é em quantos dos 10 primeiros a palavra aparece.</p>}
        </div>

        {d.sugestoes.length > 0 && (
          <div>
            <h3 className="section-title mb-1.5">As pessoas também buscam</h3>
            <div className="flex flex-wrap gap-1.5">
              {d.sugestoes.map(s => <span key={s} className="text-xs bg-white border border-rdb-200 rounded-full px-2 py-0.5">{s}</span>)}
            </div>
            <p className="text-xs text-tinta-fraca mt-1.5">São as sugestões da barra de busca, na ordem em que aparecem. Abra cada uma no site para ela entrar aqui com a procura.</p>
          </div>
        )}

        <div>
          <h3 className="section-title mb-1.5">Histórico ({d.historico.length} {d.historico.length === 1 ? 'dia' : 'dias'})</h3>
          <table className="w-full text-sm bg-white rounded-lg overflow-hidden border border-rdb-100">
            <thead className="tbl-head"><tr><th className="th">Dia</th><th className="th-r">{p.canal === 'shopee' ? 'Topo vende/mês' : 'Vendidos do topo'}</th><th className="th-r">Patrocinados</th><th className="th-r">Sua posição</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {[...d.historico].reverse().slice(0, 14).map(h => (
                <tr key={h.dia}><td className="td text-xs">{data(h.dia)}</td><td className="td-r">{int(h.forca)}</td><td className="td-r">{int(h.patrocinadosTopo)}</td>
                  <td className="td-r font-semibold">{h.posicao != null ? `${h.posicao}ª` : '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 className="section-title mb-1.5">Quem está no topo ({data(p.dia)})</h3>
        <div className="bg-white rounded-lg border border-rdb-100 overflow-auto max-h-[28rem]">
          <table className="w-full text-sm">
            <thead className="tbl-head"><tr><th className="th">#</th><th className="th">Anúncio</th><th className="th-r">Preço</th><th className="th-r">{p.canal === 'shopee' ? 'Vend./mês' : 'Vendidos'}</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {d.topo.map(t => (
                <tr key={t.codigo} className={t.meu ? 'bg-amber-50' : ''}>
                  <td className="td text-xs text-tinta-fraca">{t.posicao ?? '—'}</td>
                  <td className="td">
                    <div className="text-xs font-medium text-tinta">
                      {t.url ? <a href={t.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{t.titulo}</a> : t.titulo}
                      {t.meu && <span className="ml-1.5 text-[10px] font-bold bg-rdb-700 text-white rounded px-1">VOCÊ</span>}
                      {t.patrocinado && <span className="ml-1.5 text-[10px] font-bold bg-amber-500 text-white rounded px-1">AD</span>}
                      {t.full && <span className="ml-1.5 text-[10px] font-bold bg-emerald-600 text-white rounded px-1">FULL</span>}
                    </div>
                    {t.loja && <div className="text-[11px] text-tinta-fraca">{t.loja}</div>}
                  </td>
                  <td className="td-r text-xs">{brl(t.preco)}</td>
                  <td className="td-r text-xs font-semibold">{p.canal === 'shopee' ? int(t.vendidosMes) : t.vendidosTotal != null ? `+${int(t.vendidosTotal)}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default function PalavrasChavePage() {
  const [lista, setLista] = useState<Palavra[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [canal, setCanal] = useState<'todos' | 'ml' | 'shopee'>('todos')
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true); setErro('')
    try {
      const r = await fetch('/api/concorrentes/palavras')
      if (!r.ok) throw new Error()
      setLista((await r.json()).palavras)
    } catch { setErro('Não foi possível carregar as palavras-chave.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return lista.filter(p => (canal === 'todos' || p.canal === canal) && (!b || p.termo.includes(b)))
      .sort((a, c) => (c.forca ?? -1) - (a.forca ?? -1))
  }, [lista, canal, busca])

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Palavras-chave</h1>
          <p className="text-sm text-tinta-fraca mt-0.5">Cada busca que você abre no Mercado Livre ou na Shopee com a extensão entra aqui, com a procura, a concorrência e a sua posição.</p>
        </div>
        <button onClick={carregar} className="btn-ghost text-xs" disabled={loading}>{loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Atualizar</button>
      </div>

      <Alert type="info">
        Nem o Mercado Livre nem a Shopee informam quantas pessoas buscam cada palavra. O melhor sinal de procura é quanto vende quem está no topo:
        na <strong>Shopee</strong>, a soma exata das vendas do mês dos 10 primeiros; no <strong>Mercado Livre</strong>, a soma das faixas de vendidos (&quot;+5 mil&quot;), que é só indicativa.
      </Alert>
      {erro && <Alert type="error">{erro}</Alert>}

      <div className="card p-3 flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-1 min-w-48 bg-rdb-50 border border-rdb-100 rounded-lg px-2.5 py-1.5">
          <Search size={13} className="text-tinta-fraca" />
          <input className="flex-1 text-sm outline-none bg-transparent" placeholder="Filtrar palavra…" value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        {(['todos', 'shopee', 'ml'] as const).map(c => (
          <button key={c} onClick={() => setCanal(c)}
            className={`text-xs px-3 py-1.5 rounded-lg border ${canal === c ? 'bg-rdb-700 text-white border-rdb-700' : 'bg-white text-tinta border-rdb-200 hover:bg-rdb-50'}`}>
            {c === 'todos' ? 'Todos' : NOME[c]}
          </button>
        ))}
      </div>

      <div className="card-tight overflow-x-auto">
        <table className="w-full">
          <thead className="tbl-head"><tr>
            <th className="th w-8" /><th className="th">Palavra</th><th className="th">Canal</th>
            <th className="th-r">Procura (vendas do topo)</th><th className="th-r">Resultados</th><th className="th-r">Patrocinados no topo</th>
            <th className="th-r">Sua posição</th><th className="th-r">Vista em</th>
          </tr></thead>
          <tbody className="divide-y divide-gray-50">
            {!loading && visiveis.length === 0 && (
              <tr><td colSpan={8} className="td text-center text-sm text-tinta-fraca py-8">
                Nenhuma palavra ainda. Com a extensão instalada, faça uma busca na Shopee ou no Mercado Livre e ela aparece aqui.
              </td></tr>
            )}
            {visiveis.map(p => {
              const k = `${p.canal}|${p.termo}`
              const sobe = p.forca != null && p.forcaAnterior != null ? p.forca - p.forcaAnterior : 0
              // posição menor é melhor
              const mov = p.posicao != null && p.posicaoAnterior != null ? p.posicaoAnterior - p.posicao : 0
              return (
                <Fragment key={k}>
                  <tr className="tr-row cursor-pointer" onClick={() => setAberta(aberta === k ? null : k)}>
                    <td className="td text-tinta-fraca">{aberta === k ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                    <td className="td font-semibold text-tinta">{p.termo}</td>
                    <td className="td"><span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${COR[p.canal]}`}>{NOME[p.canal]}</span></td>
                    <td className="td-r font-bold tabular-nums">
                      {int(p.forca)}{p.canal === 'shopee' ? <span className="text-xs font-normal text-tinta-fraca">/mês</span> : <span className="text-xs font-normal text-tinta-fraca"> (faixa)</span>}
                      {sobe !== 0 && (sobe > 0 ? <TrendingUp size={12} className="inline ml-1 text-ok" /> : <TrendingDown size={12} className="inline ml-1 text-perigo" />)}
                    </td>
                    <td className="td-r tabular-nums">{int(p.total)}</td>
                    <td className="td-r tabular-nums">{p.patrocinadosTopo != null ? `${p.patrocinadosTopo} de 20` : '—'}</td>
                    <td className="td-r font-semibold tabular-nums">
                      {p.posicao != null ? `${p.posicao}ª` : <span className="font-normal text-tinta-fraca">não apareceu</span>}
                      {mov !== 0 && <span className={`ml-1 text-xs ${mov > 0 ? 'text-ok' : 'text-perigo'}`}>{mov > 0 ? `▲${mov}` : `▼${-mov}`}</span>}
                    </td>
                    <td className="td-r text-xs text-tinta-fraca">{data(p.dia)}{p.dias > 1 ? ` · ${p.dias} dias` : ''}</td>
                  </tr>
                  {aberta === k && <tr><td colSpan={8} className="p-0"><DetalhePalavra p={p} /></td></tr>}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-tinta-fraca">
        A posição vale para a página que você abriu naquele dia; a ordem das buscas muda de uma carga para outra. Para acompanhar uma palavra, abra a mesma busca de tempos em tempos.
      </p>
    </div>
  )
}
