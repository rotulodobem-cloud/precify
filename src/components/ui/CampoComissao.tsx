'use client'
// Campo "comissão que vou oferecer (%)": salva ao sair do campo ou no Enter.
import { useEffect, useState } from 'react'

const txt = (v: number | null) => (v == null ? '' : String(+(v * 100).toFixed(2)).replace('.', ','))

export default function CampoComissao({ valor, padrao, onSalvar, alerta }: {
  /** comissão cadastrada (fração) ou null */
  valor: number | null
  /** texto de exemplo quando vazio, ex. "0" no Mercado Livre */
  padrao?: string
  onSalvar: (v: number | null) => Promise<void> | void
  alerta?: boolean
}) {
  const [t, setT] = useState(txt(valor))
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { setT(txt(valor)) }, [valor])

  const salvar = async () => {
    const limpo = t.trim().replace('%', '').replace(',', '.')
    const novo = limpo === '' ? null : parseFloat(limpo) / 100
    if (novo != null && (!Number.isFinite(novo) || novo < 0 || novo > 0.9)) { setT(txt(valor)); return }
    if ((novo ?? -1) === (valor ?? -1)) return
    setSalvando(true)
    try { await onSalvar(novo) } finally { setSalvando(false) }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <input className={`inp-sm w-16 text-right ${alerta ? 'border-perigo text-perigo font-bold' : ''}`} inputMode="decimal" value={t} placeholder={padrao ?? '—'} disabled={salvando}
        onChange={e => setT(e.target.value)} onBlur={salvar} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      <span className="text-xs text-tinta-fraca">%</span>
    </span>
  )
}
