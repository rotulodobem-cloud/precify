// Palavras mais usadas nos títulos dos primeiros colocados de uma busca,
// comparadas com o título da loja. Sem banco: pode ser testado sozinho.

const PARAR = new Set(('a o as os de da do das dos e em para por com sem no na nos nas um uma ao aos ou que mais kit un und unid unidade unidades ' +
  'g gr grs grama gramas kg kilo quilo ml l lt litro litros x cx pct pacote pacotes c p').split(' '))

export const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Palavras úteis de um título: sem acento, sem números e medidas, sem palavras de ligação. */
export function palavrasDe(titulo: string): string[] {
  const vistas = new Set<string>()
  for (const p of semAcento(titulo).split(/[^a-z0-9]+/)) {
    if (p.length < 3 || PARAR.has(p) || /\d/.test(p)) continue
    vistas.add(p)
  }
  return [...vistas]
}

export interface PalavraTitulo { palavra: string; vezes: number; noMeu: boolean }

/**
 * Em quantos títulos dos líderes cada palavra aparece (uma vez por título).
 * Só entram palavras usadas por pelo menos 2 líderes; `noMeu` diz se o título da loja já a usa.
 */
export function palavrasDosLideres(titulos: string[], meuTitulo?: string | null): PalavraTitulo[] {
  const conta = new Map<string, number>()
  for (const t of titulos) for (const p of palavrasDe(t)) conta.set(p, (conta.get(p) ?? 0) + 1)
  const minhas = new Set(meuTitulo ? palavrasDe(meuTitulo) : [])
  return [...conta.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 25)
    .map(([palavra, vezes]) => ({ palavra, vezes, noMeu: minhas.has(palavra) }))
}
