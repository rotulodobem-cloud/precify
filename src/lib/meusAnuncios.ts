// Anúncios da própria loja no Mercado Livre e na Shopee, lidos do Farol (consulta
// só de leitura precify_meus_anuncios). Serve para reconhecer a loja nas buscas
// que a extensão lê. Se o Farol não responder, segue sem reconhecer ninguém.
export interface MeuAnuncio { sku: string | null; titulo: string | null }
export interface MeusAnuncios {
  mlLoja: string | null; mlLojaId: string | null
  ml: Map<string, MeuAnuncio>
  /** chave = id do item na Shopee (a parte depois do ponto no código do Precify) */
  shopee: Map<string, MeuAnuncio>
}

const VAZIO: MeusAnuncios = { mlLoja: null, mlLojaId: null, ml: new Map(), shopee: new Map() }
const CACHE_MS = 30 * 60 * 1000
let cache: { em: number; dados: MeusAnuncios } | null = null

type Linha = { codigo?: unknown; sku?: unknown; titulo?: unknown }
const mapa = (linhas: unknown): Map<string, MeuAnuncio> => {
  const m = new Map<string, MeuAnuncio>()
  if (Array.isArray(linhas)) for (const l of linhas as Linha[]) {
    if (l && l.codigo != null) m.set(String(l.codigo).toUpperCase(), { sku: typeof l.sku === 'string' ? l.sku : null, titulo: typeof l.titulo === 'string' ? l.titulo : null })
  }
  return m
}

export async function lerMeusAnuncios(): Promise<MeusAnuncios> {
  if (cache && Date.now() - cache.em < CACHE_MS) return cache.dados
  const { FAROL_URL, FAROL_ANON_KEY, FAROL_CHAVE_LEITURA } = process.env
  if (!FAROL_URL || !FAROL_ANON_KEY || !FAROL_CHAVE_LEITURA) return VAZIO
  try {
    const r = await fetch(`${FAROL_URL}/rest/v1/rpc/precify_meus_anuncios`, {
      method: 'POST', cache: 'no-store',
      headers: { apikey: FAROL_ANON_KEY, Authorization: `Bearer ${FAROL_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_chave: FAROL_CHAVE_LEITURA }),
    })
    if (!r.ok) return cache?.dados ?? VAZIO
    const j = (await r.json()) as Record<string, unknown>
    const dados: MeusAnuncios = {
      mlLoja: typeof j.ml_loja === 'string' ? j.ml_loja : null,
      mlLojaId: j.ml_loja_id != null ? String(j.ml_loja_id) : null,
      ml: mapa(j.ml), shopee: mapa(j.shopee),
    }
    cache = { em: Date.now(), dados }
    return dados
  } catch { return cache?.dados ?? VAZIO }
}

const semEspaco = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')

/** O anúncio lido é da própria loja? Devolve o anúncio (com o SKU) ou null. */
export function meuAnuncio(m: MeusAnuncios, canal: 'ml' | 'shopee', item: { codigo: string; loja: string | null; lojaId: string | null }): MeuAnuncio | null {
  if (canal === 'shopee') return m.shopee.get(item.codigo.split('.').pop() ?? '') ?? null
  const direto = m.ml.get(item.codigo.toUpperCase())
  if (direto) return direto
  // anúncio de catálogo aparece com o código do catálogo: reconhece pela loja
  if (m.mlLojaId && item.lojaId === m.mlLojaId) return { sku: null, titulo: null }
  if (m.mlLoja && item.loja && semEspaco(item.loja) === semEspaco(m.mlLoja)) return { sku: null, titulo: null }
  return null
}
