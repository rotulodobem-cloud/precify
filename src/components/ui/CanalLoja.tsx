'use client'
// Escolha entre loja física e site nas telas de precificação. O site carrega o
// anúncio (% do preço) que a loja física não tem, então a margem dos dois é diferente.

export type CanalLoja = 'fisica' | 'online'

export function SeletorCanalLoja({ canal, onChange, anuncio }: { canal: CanalLoja; onChange: (c: CanalLoja) => void; anuncio?: number }) {
  const botao = (c: CanalLoja, nome: string) => (
    <button onClick={() => onChange(c)}
      className={`text-sm font-semibold px-4 py-1.5 rounded-lg border ${canal === c ? 'bg-rdb-700 text-white border-rdb-700' : 'bg-white text-tinta border-rdb-200 hover:bg-rdb-50'}`}>{nome}</button>
  )
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-tinta-fraca">Ver a conta de:</span>
      {botao('fisica', 'Loja física')}
      {botao('online', 'Site')}
      <span className="text-xs text-tinta-fraca">
        {canal === 'online'
          ? `No site entra o anúncio${anuncio ? ` de ${(anuncio * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do preço` : ''}, então a margem é menor que na loja.`
          : 'Na loja física não entra anúncio.'}
      </span>
    </div>
  )
}
