'use client'
// Afiliados: lista de todos os anúncios com a comissão máxima e as duas sugestões
// (aberta e direcionada), por canal, para copiar para a Shopee e o TikTok Shop.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Search, Copy, Check, AlertTriangle } from 'lucide-react'
import { Spinner, Alert } from '@/components/ui'
import CampoComissao from '@/components/ui/CampoComissao'
import type { LinhaAfiliado } from '@/lib/afiliadosServidor'

type CanalAba = 'shopee' | 'tiktok' | 'ml'
const ABAS: { id: CanalAba; nome: string }[] = [{ id: 'shopee', nome: 'Shopee' }, { id: 'tiktok', nome: 'TikTok Shop' }, { id: 'ml', nome: 'Mercado Livre' }]
const pct = (v: number) => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pacote = (l: LinhaAfiliado) => [l.gramas ? (l.gramas >= 1000 ? `${l.gramas / 1000} kg` : `${l.gramas} g`) : null, l.unidades > 1 ? `${l.unidades} un` : null].filter(Boolean).join(' × ')

export default function AfiliadosPage() {
  const [linhas, setLinhas] = useState<LinhaAfiliado[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<CanalAba>('shopee')
  const [busca, setBusca] = useState('')
  const [soAlerta, setSoAlerta] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true); setErro('')
    try {
      const r = await fetch('/api/afiliados')
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error)
      setLinhas(d.linhas)
    } catch (e) { setErro((e as Error).message || 'Não foi possível carregar a lista.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const doCanal = useMemo(() => linhas.filter(l => (aba === 'ml' ? l.canal === 'ml' || l.canal === 'mlComum' : l.canal === aba)), [linhas, aba])
  const alertas = doCanal.filter(l => l.plano?.acimaDoTeto).length
  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return doCanal.filter(l => (!b || l.titulo.toLowerCase().includes(b) || l.sku.toLowerCase().includes(b)) && (!soAlerta || l.plano?.acimaDoTeto))
  }, [doCanal, busca, soAlerta])
  const liberados = doCanal.filter(l => l.plano?.liberar).length

  const salvar = async (l: LinhaAfiliado, comissao: number | null) => {
    const r = await fetch('/api/afiliados', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canal: l.canal, sku: l.sku, gramas: l.gramas, unidades: l.unidades, comissao }) })
    if (!r.ok) { setErro((await r.json().catch(() => ({}))).error ?? 'Não foi possível salvar a comissão.'); return }
    await carregar()
  }

  const copiar = async () => {
    const cab = ['Anúncio', 'SKU', 'Pacote', 'Preço', 'Sobra antes de anúncio', 'Comissão máxima', 'Aberta', 'Direcionada', 'Minha comissão']
    const corpo = visiveis.filter(l => l.plano).map(l => [
      l.titulo, l.sku, pacote(l), l.preco.toFixed(2).replace('.', ','), pct(l.plano!.sobra),
      l.plano!.liberar ? pct(l.plano!.teto) : 'não liberar', l.plano!.liberar ? l.plano!.aberta + '%' : '', l.plano!.liberar ? l.plano!.direcionada + '%' : '',
      l.plano!.comissao != null ? pct(l.plano!.comissao) : '',
    ].map(c => String(c).replace(/[\t\n]/g, ' ')).join('\t'))
    try { await navigator.clipboard.writeText([cab.join('\t'), ...corpo].join('\n')); setCopiado(true); setTimeout(() => setCopiado(false), 2500) }
    catch { setErro('Não consegui copiar. Selecione a tabela e copie com Ctrl+C.') }
  }

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Afiliados</h1>
          <p className="text-sm text-tinta-fraca mt-0.5">Quanto de comissão cada anúncio aguenta, no preço em que está hoje. A comissão só é paga nas vendas que vieram por afiliado, então não entra no preço.</p>
        </div>
        <button onClick={carregar} className="btn-ghost text-xs" disabled={loading}>{loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Atualizar</button>
      </div>

      <div className="card p-4 text-sm grid gap-2 md:grid-cols-3">
        <div><span className="font-semibold text-tinta">Comissão máxima</span><br /><span className="text-tinta-fraca">sobra antes de anúncio menos 8 pontos.</span></div>
        <div><span className="font-semibold text-tinta">Aberta</span> (qualquer afiliado): metade do máximo.<br /><span className="font-semibold text-tinta">Direcionada</span> (criador escolhido): o máximo.</div>
        <div><span className="font-semibold text-perigo">Não liberar</span><br /><span className="text-tinta-fraca">quando a sobra antes de anúncio é menor que 12%.</span></div>
      </div>

      {erro && <Alert type="error">{erro}</Alert>}
      {alertas > 0 && (
        <Alert type="error">
          <AlertTriangle size={14} className="inline mr-1" />
          {alertas} {alertas === 1 ? 'anúncio está' : 'anúncios estão'} com a sua comissão acima do máximo de hoje. Baixe a comissão do afiliado {alertas === 1 ? 'desse produto' : 'desses produtos'}.{' '}
          <button className="underline font-semibold" onClick={() => setSoAlerta(true)}>Ver só esses</button>
        </Alert>
      )}
      {aba === 'tiktok' && <Alert type="info">O TikTok Shop ainda não tem os anúncios ligados ao sistema. A conta usa o <strong>preço da Shopee</strong> de cada produto como referência, com as taxas do TikTok dos Parâmetros. Se o seu preço no TikTok for outro, confira o produto em Precificar marketplaces.</Alert>}
      {aba === 'ml' && <Alert type="info">No Mercado Livre a sua comissão começa em <strong>0%</strong>: pelo que se sabe, no programa de afiliados de lá quem paga o afiliado é o próprio Mercado Livre. Confirme nas regras do programa; se você pagar alguma coisa, digite na coluna &quot;Minha comissão&quot;.</Alert>}

      <div className="card p-3 flex items-center gap-2 flex-wrap">
        {ABAS.map(a => (
          <button key={a.id} onClick={() => { setAba(a.id); setSoAlerta(false) }}
            className={`text-xs px-3 py-1.5 rounded-lg border ${aba === a.id ? 'bg-rdb-700 text-white border-rdb-700' : 'bg-white text-tinta border-rdb-200 hover:bg-rdb-50'}`}>{a.nome}</button>
        ))}
        <div className="flex items-center gap-1.5 flex-1 min-w-48 bg-rdb-50 border border-rdb-100 rounded-lg px-2.5 py-1.5">
          <Search size={13} className="text-tinta-fraca" />
          <input className="flex-1 text-sm outline-none bg-transparent" placeholder="Filtrar por nome ou SKU…" value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        {soAlerta && <button className="text-xs underline text-rdb-700" onClick={() => setSoAlerta(false)}>ver todos</button>}
        <button onClick={copiar} className="btn-primary text-xs" disabled={!visiveis.length}>{copiado ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar lista</>}</button>
      </div>
      {!loading && <p className="text-xs text-tinta-fraca">{doCanal.length} anúncios · {liberados} podem ir para afiliado · {doCanal.length - liberados} não liberar. &quot;Copiar lista&quot; leva a tabela para colar numa planilha.</p>}

      <div className="card-tight overflow-x-auto">
        <table className="w-full">
          <thead className="tbl-head"><tr>
            <th className="th">Anúncio</th><th className="th-r">Preço</th><th className="th-r">Sobra antes de anúncio</th>
            <th className="th-r">Comissão máxima</th><th className="th-r">Aberta</th><th className="th-r">Direcionada</th>
            <th className="th-r">Minha comissão</th><th className="th-r">Sobra via afiliado</th>
          </tr></thead>
          <tbody className="divide-y divide-gray-50">
            {!loading && visiveis.length === 0 && <tr><td colSpan={8} className="td text-center text-sm text-tinta-fraca py-8">Nenhum anúncio encontrado.</td></tr>}
            {visiveis.map(l => {
              const p = l.plano
              return (
                <tr key={`${l.canal}|${l.sku}|${l.gramas}|${l.unidades}`} className={`tr-row ${p?.acimaDoTeto ? 'bg-red-50' : ''}`}>
                  <td className="td">
                    <div className="text-sm font-medium text-tinta">{l.titulo}</div>
                    <div className="text-[11px] text-tinta-fraca">SKU {l.sku}{pacote(l) ? ` · ${pacote(l)}` : ''}{l.canal === 'ml' ? ' · Full' : l.canal === 'mlComum' ? ' · sem Full' : ''}</div>
                  </td>
                  <td className="td-r tabular-nums">{brl(l.preco)}</td>
                  {!p ? <td colSpan={6} className="td text-xs text-atencao">{l.aviso}</td> : <>
                    <td className={`td-r tabular-nums ${p.sobra < 0 ? 'text-perigo' : ''}`}>{pct(p.sobra)}</td>
                    {p.liberar ? <>
                      <td className="td-r font-bold tabular-nums">{pct(p.teto)}</td>
                      <td className="td-r tabular-nums"><span className="bg-ok/10 text-ok font-bold rounded-full px-2 py-0.5">{p.aberta}%</span></td>
                      <td className="td-r tabular-nums"><span className="bg-rdb-100 text-rdb-800 font-bold rounded-full px-2 py-0.5">{p.direcionada}%</span></td>
                    </> : <td colSpan={3} className="td text-right text-xs font-semibold text-perigo">não liberar para afiliado</td>}
                    <td className="td-r">
                      <CampoComissao valor={p.comissao} alerta={p.acimaDoTeto} onSalvar={v => salvar(l, v)} />
                      {p.acimaDoTeto && <div className="text-[11px] font-semibold text-perigo mt-0.5">acima do máximo: baixe</div>}
                    </td>
                    <td className={`td-r tabular-nums ${p.sobraBaixa ? 'text-perigo font-bold' : ''}`}>{p.sobraViaAfiliado != null ? pct(p.sobraViaAfiliado) : '—'}</td>
                  </>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-tinta-fraca">
        Os preços são os dos seus anúncios hoje: no Mercado Livre, o preço do anúncio; na Shopee, o da venda mais recente dos últimos 60 dias. A conta se refaz sozinha quando muda o custo, o preço ou uma taxa do canal.
      </p>
    </div>
  )
}
