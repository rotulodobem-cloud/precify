'use client'
// Reúne num lugar só os ajustes do sistema. Cada ajuste continua sendo editado
// na tela onde é usado; aqui ficam os valores de hoje e o caminho até lá.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Store, Leaf, CreditCard, KeyRound, ShoppingBag, ArrowRight, Landmark, Check } from 'lucide-react'
import { Spinner } from '@/components/ui'
import type { ConfigLoja } from '@/lib/precificacaoLoja'
import type { ConfigMkt } from '@/lib/precificacaoMkt'

const pct = (v: number | undefined) => (v == null ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`)

function Valor({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-tinta-fraca">{rotulo}</span>
      <span className={`text-sm tabular-nums ${destaque ? 'font-bold text-tinta' : 'font-medium text-tinta'}`}>{valor}</span>
    </div>
  )
}

function Bloco({ icone: Icone, titulo, texto, href, botao, children }: {
  icone: React.ElementType; titulo: string; texto: string; href: string; botao: string; children?: React.ReactNode
}) {
  return (
    <section className="card p-5 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-rdb-50 text-rdb-700 flex items-center justify-center shrink-0"><Icone size={17} /></div>
        <div>
          <h2 className="font-semibold text-tinta">{titulo}</h2>
          <p className="text-sm text-tinta-fraca mt-0.5">{texto}</p>
        </div>
      </div>
      {children && <div>{children}</div>}
      <div className="mt-auto pt-1">
        <Link href={href} className="btn-primary text-sm inline-flex items-center gap-1.5">{botao} <ArrowRight size={14} /></Link>
      </div>
    </section>
  )
}

export default function ConfiguracoesPage() {
  const [loja, setLoja] = useState<ConfigLoja | null>(null)
  const [mkt, setMkt] = useState<ConfigMkt | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [impostoTxt, setImpostoTxt] = useState('')
  const [salvandoImp, setSalvandoImp] = useState(false)
  const [msgImp, setMsgImp] = useState<{ ok: boolean; texto: string } | null>(null)

  const salvarImposto = async () => {
    const v = parseFloat(impostoTxt.replace(',', '.'))
    if (!Number.isFinite(v) || v <= 0 || v > 50) { setMsgImp({ ok: false, texto: 'Digite a porcentagem, por exemplo 8,5.' }); return }
    setSalvandoImp(true); setMsgImp(null)
    try {
      const r = await fetch('/api/configuracao/imposto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imposto: v / 100 }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMsgImp({ ok: false, texto: d.error ?? 'Não foi possível salvar.' }); return }
      setLoja(l => (l ? { ...l, imposto: d.imposto } : l))
      setMkt(m => (m ? { ...m, imposto: d.imposto } : m))
      setMsgImp({ ok: true, texto: `Salvo: ${pct(d.imposto)} em loja, site, marketplaces e plataformas.` })
    } catch { setMsgImp({ ok: false, texto: 'Sem conexão com o servidor. Tente de novo.' }) }
    finally { setSalvandoImp(false) }
  }

  useEffect(() => {
    Promise.all([
      fetch('/api/precificar/config').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/precificar-mkt/config').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([l, m]) => {
      setLoja(l); setMkt(m)
      if (l?.imposto != null) setImpostoTxt(String(+(l.imposto * 100).toFixed(4)).replace('.', ','))
    }).finally(() => setCarregando(false))
  }, [])

  return (
    <div className="space-y-4 max-w-5xl">
      <div>
        <h1 className="page-title">Configurações</h1>
        <p className="text-sm text-tinta-fraca mt-0.5">Os números que o sistema usa em todas as contas. Para mudar, clique no botão de cada bloco.</p>
      </div>

      {carregando && <div className="flex items-center gap-2 text-sm text-tinta-fraca"><Spinner size={14} /> Carregando os valores de hoje…</div>}

      <section className="card p-5 border-2 border-rdb-300">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-rdb-50 text-rdb-700 flex items-center justify-center shrink-0"><Landmark size={17} /></div>
          <div className="flex-1">
            <h2 className="font-semibold text-tinta">Imposto (Simples Nacional)</h2>
            <p className="text-sm text-tinta-fraca mt-0.5">Um valor só para a empresa. Vale para loja física, site, marketplaces e plataformas.</p>
            <div className="flex items-center gap-2 mt-3 flex-wrap">
              <div className="flex items-center gap-1">
                <input className="inp w-24 text-right text-lg font-semibold" inputMode="decimal" value={impostoTxt}
                  onChange={e => { setImpostoTxt(e.target.value); setMsgImp(null) }}
                  onKeyDown={e => { if (e.key === 'Enter') salvarImposto() }} />
                <span className="text-lg font-semibold text-tinta">%</span>
              </div>
              <button className="btn-primary" onClick={salvarImposto} disabled={salvandoImp || carregando}>
                {salvandoImp ? <Spinner size={13} /> : <Check size={14} />} Salvar imposto
              </button>
            </div>
            {msgImp && <p className={`text-sm mt-2 font-medium ${msgImp.ok ? 'text-ok' : 'text-perigo'}`}>{msgImp.texto}</p>}
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Bloco icone={Store} titulo="Margens da loja física e do site"
          texto="Meta, mínimo, imposto, taxas e embalagens usados em Precificar, Análise de preços e Promoções."
          href="/precificar?parametros=1" botao="Ajustar margens da loja e site">
          {loja && <>
            <Valor rotulo="Margem ideal (meta)" valor={pct(loja.meta)} destaque />
            <Valor rotulo="Margem mínima" valor={pct(loja.minimo)} destaque />
            <Valor rotulo="Imposto" valor={pct(loja.imposto)} />
            <Valor rotulo="Taxa de pagamento e caixa" valor={pct(loja.taxaVariavel)} />
          </>}
        </Bloco>

        <Bloco icone={Leaf} titulo="Margens e taxas dos marketplaces"
          texto="Mercado Livre, Shopee e TikTok: meta, mínimo, desconto da promoção, comissões e fretes."
          href="/precificar-marketplaces?parametros=1" botao="Ajustar marketplaces">
          {mkt && <>
            <Valor rotulo="Margem ideal (meta)" valor={pct(mkt.meta)} destaque />
            <Valor rotulo="Margem mínima" valor={pct(mkt.piso)} destaque />
            <Valor rotulo="Desconto da promoção (cadastro → venda)" valor={pct(mkt.descontoPromocao)} />
            <Valor rotulo="Comissão Mercado Livre" valor={pct(mkt.ml?.comissao)} />
            <Valor rotulo="Comissão Shopee" valor={pct(mkt.shopee?.comissao)} />
          </>}
        </Bloco>

        <Bloco icone={CreditCard} titulo="Plataformas de venda"
          texto="Cadastro dos canais com comissão, taxa fixa, frete e embalagem de cada um."
          href="/plataformas" botao="Abrir plataformas" />

        <Bloco icone={ShoppingBag} titulo="Ligação com a Shopee"
          texto="Autorizar a loja na Shopee e ver se a ligação está ativa."
          href="/painel-marketplaces" botao="Ver ligação da Shopee" />

        <Bloco icone={KeyRound} titulo="Chaves de acesso"
          texto="Chaves que deixam outros sistemas (como o Farol) consultarem dados do Precify."
          href="/chaves-api" botao="Gerenciar chaves" />
      </div>
    </div>
  )
}
