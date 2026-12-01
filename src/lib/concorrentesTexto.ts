// Leitura de gramatura e quantidade no título de um anúncio. Sem banco: pode
// ser testado sozinho.

const numero = (s: string) => parseFloat(s.replace(',', '.'))

/** Gramatura do pacote, em gramas: "500g", "500 gr", "1kg", "1,5 kg", "250 gramas". null se o título não diz. */
export function gramasDoTitulo(titulo: string): number | null {
  const t = titulo.toLowerCase()
  const kg = t.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilo|quilo)s?\b/)
  if (kg) { const v = numero(kg[1]); if (v > 0 && v <= 50) return Math.round(v * 1000) }
  const g = t.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|grs|grama|gramas)\b/)
  if (g) { const v = numero(g[1]); if (v >= 5 && v <= 50000) return Math.round(v) }
  return null
}

/** Quantas unidades o anúncio leva: "kit 2", "kit com 3", "2x", "2 unidades", "c/ 4 un". 1 se o título não diz. */
export function unidadesDoTitulo(titulo: string): number {
  const t = titulo.toLowerCase()
  const padroes = [
    /\bkit\s*(?:com|c\/|de)?\s*(\d{1,2})\b(?!\s*(?:g|gr|kg|ml|l)\b)/,
    /\b(\d{1,2})\s*x\s*\d/,                     // "2x 500g"
    /\b(\d{1,2})\s*(?:unidades|unid|und|un|pacotes|potes|pe[cç]as)\b/,
    /\bcombo\s*(?:com|c\/|de)?\s*(\d{1,2})\b(?!\s*(?:g|gr|kg|ml|l)\b)/,
  ]
  for (const p of padroes) {
    const m = t.match(p)
    if (m) { const v = parseInt(m[1], 10); if (v >= 2 && v <= 50) return v }
  }
  return 1
}
