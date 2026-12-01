// Roda dentro da página da Shopee (mundo principal) só para LER os dados que a
// própria página já carregou nos cards da busca. Não rola, não clica, não
// navega e não chama a Shopee por fora: lê o que você abriu e avisa o painel.
(function () {
  if (window.__precifyShopee) return
  window.__precifyShopee = true

  var SELETOR_CARD = 'li.shopee-search-item-result__item'
  var ultimaAssinatura = ''
  var espera = null

  function chaveReact(el, prefixo) {
    for (var k in el) if (k.indexOf(prefixo) === 0) return el[k]
    return null
  }
  function ehItem(o) {
    return o && typeof o === 'object' && o.itemid != null && o.shopid != null
  }

  /** O item do card fica nas props do React; o caminho muda de vez em quando, então há mais de uma tentativa. */
  function itemDoCard(li) {
    try {
      var p = chaveReact(li, '__reactProps$')
      var direto = p && p.children && p.children.props && p.children.props.item
      if (ehItem(direto)) return direto
      var f = chaveReact(li, '__reactFiber$')
      for (var n = 0; f && n < 8; n++, f = f.child) {
        var mp = f.memoizedProps
        if (mp && ehItem(mp.item)) return mp.item
        if (mp && mp.children && mp.children.props && ehItem(mp.children.props.item)) return mp.children.props.item
      }
    } catch (e) { /* estrutura mudou: tratado como "não consegui ler" */ }
    return null
  }

  function totalDaBusca(primeiroCard) {
    try {
      var f = chaveReact(primeiroCard.parentElement || primeiroCard, '__reactFiber$')
      for (var n = 0; f && n < 25; n++, f = f.return) {
        var mp = f.memoizedProps
        if (mp && typeof mp.totalCount === 'number' && mp.totalCount >= 0) return mp.totalCount
      }
    } catch (e) { /* sem total */ }
    return null
  }

  /** Sugestões da barra de busca. Ficam de fora as buscas recentes da própria pessoa (tipo 4). */
  function sugestoesDaBarra() {
    try {
      var barra = document.querySelector('.shopee-searchbar, .shopee-searchbar-input')
      var f = barra && chaveReact(barra, '__reactFiber$')
      for (var n = 0; f && n < 20; n++, f = f.return) {
        var h = f.memoizedProps && f.memoizedProps.hints
        if (Array.isArray(h) && h.length) {
          return h.filter(function (x) { return x && typeof x.keyword === 'string' && x.keyword_source_type !== 4 })
            .map(function (x) { return x.keyword.trim() }).filter(Boolean).slice(0, 12)
        }
      }
    } catch (e) { /* sem sugestões */ }
    return null
  }

  function ler() {
    var cards = document.querySelectorAll(SELETOR_CARD)
    if (!cards.length) return
    var lidos = []
    for (var i = 0; i < cards.length; i++) {
      var it = window.PrecifyShopee.lerItem(itemDoCard(cards[i]))
      if (it) lidos.push(it)
    }
    var itens = window.PrecifyShopee.fecharLista(lidos)
    var params = new URLSearchParams(location.search)
    var termo = (params.get('keyword') || '').trim()
    var sug = sugestoesDaBarra()
    var assinatura = location.pathname + '|' + termo + '|' + params.get('page') + '|' + cards.length + '|' + (sug ? sug.length : 0) + '|' + itens.map(function (x) { return x.codigo + ':' + x.preco }).join(',')
    if (assinatura === ultimaAssinatura) return
    ultimaAssinatura = assinatura
    window.postMessage({
      __precify: 'concorrentes', tipo: 'busca', canal: 'shopee',
      termo: termo, total: totalDaBusca(cards[0]), cards: cards.length, itens: itens, sugestoes: sug && sug.length ? sug : null,
    }, location.origin)
  }

  function agendar() {
    clearTimeout(espera)
    espera = setTimeout(ler, 900)
  }

  // os cards só são preenchidos conforme você rola: observa a página e relê quando ela muda
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true })
  agendar()
})()
