// Funções puras de leitura do Mercado Livre: transformam textos e dados que a
// página já mostra nos campos que o Precify guarda. Não tocam na página, para
// poderem ser testadas fora do navegador. Nada de dados pessoais sai daqui.
(function (raiz) {
  function numeroBr(t) {
    if (t == null) return null
    var s = String(t).replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
    var n = parseFloat(s)
    return isFinite(n) ? n : null
  }

  /** "+5 mil vendidos", "+10mil vendidos", "+500 vendidos", "Novo | +1000 vendidos" → 5000, 10000, 500, 1000. */
  function vendidosDoTexto(texto) {
    if (!texto) return null
    var m = String(texto).toLowerCase().match(/\+?\s*(\d+(?:[.,]\d+)?)\s*(mil|mi|milh[õo]es)?\s*vendid/)
    if (!m) return null
    var n = parseFloat(m[1].replace('.', '').replace(',', '.'))
    if (!isFinite(n)) return null
    if (m[2] === 'mil') n *= 1000
    else if (m[2]) n *= 1000000
    return Math.round(n)
  }

  /**
   * Código do anúncio a partir do link do card.
   * Catálogo: /p/MLB75875659 → MLB75875659. Anúncio comum: /MLB-1234567890-titulo → MLB1234567890.
   * Produto do usuário: /up/MLBU123 → MLBU123. Link de anúncio patrocinado (rastreamento) → null.
   */
  function codigoDoLink(href) {
    if (!href) return null
    var u = String(href)
    var m = u.match(/\/p\/(MLB\d+)/i) || u.match(/\/up\/(MLBU\d+)/i)
    if (m) return m[1].toUpperCase()
    m = u.match(/\/(MLB)-?(\d{6,})/i)
    if (m) return 'MLB' + m[2]
    m = u.match(/[?&#](?:wid|item_id)=(MLB\d+)/i)
    return m ? m[1].toUpperCase() : null
  }

  /** Código de reserva para card sem código legível (patrocinado): estável para o mesmo título e loja. */
  function codigoReserva(titulo, loja) {
    var s = (titulo || '') + '|' + (loja || ''), h = 5381
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
    return 'AD' + h.toString(36).toUpperCase()
  }

  /** Página do anúncio: `c` = initialState.components da página. */
  function lerAnuncio(c, url, tituloPagina) {
    if (!c || typeof c !== 'object') return null
    var ED = c.track && c.track.melidata_event && c.track.melidata_event.event_data
    if (!ED || typeof ED !== 'object') return null
    var catalogo = /\/p\/MLB\d+/i.test(url || '')
    var codigo = (catalogo && ED.catalog_product_id) || ED.item_id || ED.catalog_product_id || ED.user_product_id
    var preco = typeof ED.price === 'number' ? ED.price : (c.price && c.price.price && typeof c.price.price.value === 'number' ? c.price.price.value : null)
    var titulo = String(tituloPagina || '').replace(/\s*\|\s*Mercado\s*Livre.*$/i, '').trim()
    if (!codigo || !titulo || preco == null) return null
    var de = typeof ED.original_price === 'number' ? ED.original_price : null
    var rev = ED.reviews || {}
    var vendedor = c.seller_summary && c.seller_summary.seller
    var destaque = ED.highlights || {}
    var outras = c.others_products && c.others_products.products && c.others_products.products[0] && c.others_products.products[0].title && c.others_products.products[0].title.text
    return {
      item: {
        codigo: String(codigo).toUpperCase(),
        titulo: titulo,
        loja: typeof ED.seller_name === 'string' ? ED.seller_name : null,
        lojaId: vendedor && vendedor.id != null ? String(vendedor.id) : null,
        url: String(url || '').split('#')[0].split('?')[0],
        preco: preco,
        precoDe: de != null && de > preco ? de : null,
        vendidosTotal: typeof ED.sold_quantity === 'number' ? ED.sold_quantity : null,
        vendidosFaixa: true, // o Mercado Livre só informa a faixa
        vendidosMes: null,
        opinioes: typeof rev.count === 'number' ? rev.count : null,
        nota: typeof rev.rate === 'number' ? rev.rate : null,
        patrocinado: null,
        full: ED.logistic_type === 'fulfillment',
        posicao: null, posicaoOrganica: null,
      },
      // só para mostrar no painel; não é guardado
      extra: {
        reputacao: typeof ED.reputation_level === 'string' ? ED.reputation_level : null,
        medalha: typeof ED.power_seller_status === 'string' ? ED.power_seller_status : null,
        tipoAnuncio: typeof ED.listing_type_id === 'string' ? ED.listing_type_id : null,
        maisVendido: typeof destaque.best_seller_position === 'number' ? destaque.best_seller_position : null,
        freteGratis: ED.free_shipping === true,
        outrasOfertas: typeof outras === 'string' ? outras : null,
      },
    }
  }

  var api = { numeroBr: numeroBr, vendidosDoTexto: vendidosDoTexto, codigoDoLink: codigoDoLink, codigoReserva: codigoReserva, lerAnuncio: lerAnuncio }
  raiz.PrecifyML = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(typeof window !== 'undefined' ? window : globalThis)
