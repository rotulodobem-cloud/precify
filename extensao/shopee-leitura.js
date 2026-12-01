// Converte o item de um card da busca da Shopee (dados que a própria página
// carregou) nos campos que o Precify guarda. Função pura: não toca na página,
// para poder ser testada fora do navegador.
//
// Só estes campos saem daqui. Nada de dados pessoais, cookies ou tokens.
(function (raiz) {
  // a Shopee guarda preços multiplicados por 100000: 1943000 = R$ 19,43
  function reais(v) {
    return typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v / 1000) / 100 : null
  }
  function inteiro(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.round(v) : null
  }
  function texto(v) {
    return typeof v === 'string' && v.trim() ? v.trim() : null
  }

  /** `I` = item do card; devolve null se não for um item reconhecível. */
  function lerItem(I) {
    if (!I || typeof I !== 'object') return null
    var D = I.item_data && typeof I.item_data === 'object' ? I.item_data : I
    var itemid = I.itemid != null ? I.itemid : D.itemid
    var shopid = I.shopid != null ? I.shopid : D.shopid
    if (itemid == null || shopid == null) return null

    var asset = I.item_card_displayed_asset || D.item_card_displayed_asset || {}
    var titulo = texto(asset.name) || texto(D.name) || texto(I.name)
    if (!titulo) return null

    var p = D.item_card_display_price || {}
    var preco = reais(p.price != null ? p.price : D.price)
    var riscado = reais(p.strikethrough_price != null ? p.strikethrough_price : (p.original_price != null ? p.original_price : D.price_before_discount))
    var s = D.item_card_display_sold_count || {}
    var nota = D.item_rating || {}
    var opinioes = Array.isArray(nota.rating_count) ? inteiro(nota.rating_count[0]) : null
    var loja = D.shop_data || {}
    var loc = typeof I.location === 'number' ? I.location : null
    var org = typeof I.nonAdsLocation === 'number' ? I.nonAdsLocation : null

    return {
      codigo: shopid + '.' + itemid,
      titulo: titulo,
      loja: texto(loja.shop_name) || texto(D.shop_name),
      lojaId: String(shopid),
      url: 'https://shopee.com.br/product/' + shopid + '/' + itemid,
      preco: preco,
      precoDe: riscado != null && preco != null && riscado > preco ? riscado : null,
      vendidosTotal: inteiro(s.historical_sold_count != null ? s.historical_sold_count : D.historical_sold),
      vendidosFaixa: false,
      vendidosMes: inteiro(s.monthly_sold_count != null ? s.monthly_sold_count : D.sold),
      opinioes: opinioes,
      nota: typeof nota.rating_star === 'number' && nota.rating_star > 0 ? Math.round(nota.rating_star * 100) / 100 : null,
      // na tela não há selo de anúncio: o sinal é o adsid preenchido
      patrocinado: I.adsid != null && I.adsid !== 0 && I.adsid !== '' ? true : false,
      criadoEm: typeof D.ctime === 'number' && D.ctime > 1e9 ? D.ctime : null,
      posicaoBruta: loc != null && loc >= 0 ? loc : null,
      posicaoOrganicaBruta: org != null && org >= 0 ? org : null,
    }
  }

  /**
   * Fecha a lista: tira repetidos e transforma as posições da Shopee (que podem
   * começar em 0) em posições que começam em 1. Sem posição da Shopee, vale a
   * ordem em que os cards aparecem na tela.
   */
  function fecharLista(itens) {
    var vistos = {}
    var lista = []
    for (var i = 0; i < itens.length; i++) {
      var it = itens[i]
      if (!it || vistos[it.codigo]) continue
      vistos[it.codigo] = true
      lista.push(it)
    }
    var temPos = lista.length > 0 && lista.every(function (x) { return x.posicaoBruta != null })
    var base = temPos && lista.some(function (x) { return x.posicaoBruta === 0 }) ? 1 : 0
    var orgs = lista.filter(function (x) { return x.posicaoOrganicaBruta != null })
    var baseOrg = orgs.some(function (x) { return x.posicaoOrganicaBruta === 0 }) ? 1 : 0
    return lista.map(function (x, idx) {
      var saida = {}
      for (var k in x) if (k !== 'posicaoBruta' && k !== 'posicaoOrganicaBruta') saida[k] = x[k]
      saida.posicao = temPos ? x.posicaoBruta + base : idx + 1
      saida.posicaoOrganica = x.patrocinado || x.posicaoOrganicaBruta == null ? null : x.posicaoOrganicaBruta + baseOrg
      return saida
    })
  }

  var api = { lerItem: lerItem, fecharLista: fecharLista }
  raiz.PrecifyShopee = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(typeof window !== 'undefined' ? window : globalThis)
