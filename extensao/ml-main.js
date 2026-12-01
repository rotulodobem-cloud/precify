// Roda dentro das páginas do Mercado Livre só para LER o que a página já
// mostra: a lista da busca (pela ordem dos cards na tela) e os dados do anúncio
// aberto. Não rola, não clica, não navega e não chama o Mercado Livre por fora.
(function () {
  if (window.__precifyML) return
  window.__precifyML = true
  var ML = window.PrecifyML
  var ultimaAssinatura = ''
  var espera = null
  var sugestoes = {}   // termo → lista (ou 'pedindo')

  // As mesmas sugestões que a barra de busca mostra. Uma chamada por termo que você abriu, nunca em série.
  function pedirSugestoes(termo) {
    if (!termo || sugestoes[termo]) return
    sugestoes[termo] = 'pedindo'
    fetch('https://http2.mlstatic.com/resources/sites/MLB/autosuggest?showFilters=true&limit=10&api_version=2&q=' + encodeURIComponent(termo), { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (j) {
        var lista = j && Array.isArray(j.suggested_queries) ? j.suggested_queries.map(function (s) { return s && typeof s.q === 'string' ? s.q : null }).filter(Boolean) : []
        sugestoes[termo] = lista
        if (lista.length) agendar()
      })
      .catch(function () { sugestoes[termo] = [] })
  }

  function txt(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '' }

  function precoDe(caixa) {
    if (!caixa) return null
    var fr = caixa.querySelector('.andes-money-amount__fraction')
    if (!fr) return null
    var ce = caixa.querySelector('.andes-money-amount__cents')
    return ML.numeroBr(txt(fr) + ',' + (ce ? txt(ce) : '00'))
  }

  function lerCard(li, idx) {
    var a = li.querySelector('a.poly-component__title, .poly-component__title a, h2 a, h3 a, a.ui-search-link')
    var titulo = txt(li.querySelector('.poly-component__title, h2, h3'))
    if (!titulo) return null
    var href = a ? a.href : ''
    var tudo = txt(li)
    var patrocinado = /click1\.mercadolivre|\/mclics\//.test(href) || !!li.querySelector('.poly-component__ads-promotions, .ui-search-item__ad-label') || /\bpatrocinado\b/i.test(tudo)
    var loja = txt(li.querySelector('.poly-component__seller')).replace(/^por\s+/i, '') || null
    var atual = li.querySelector('.poly-price__current') || li.querySelector('.ui-search-price__second-line') || li
    var anterior = li.querySelector('s.andes-money-amount--previous, .andes-money-amount--previous')
    var preco = precoDe(atual)
    var precoAntes = precoDe(anterior)
    var nota = ML.numeroBr(txt(li.querySelector('.poly-reviews__rating')))
    var totalOp = txt(li.querySelector('.poly-reviews__total')).replace(/[^\d]/g, '')
    var codigo = ML.codigoDoLink(href)
    var limpo = href.split('#')[0].split('?')[0]
    return {
      codigo: codigo || ML.codigoReserva(titulo, loja),
      titulo: titulo, loja: loja, lojaId: null,
      url: codigo && /^https:\/\/[a-z0-9.-]*mercadolivre\.com\.br\//.test(limpo) ? limpo : null,
      preco: preco,
      precoDe: precoAntes != null && preco != null && precoAntes > preco ? precoAntes : null,
      vendidosTotal: ML.vendidosDoTexto(tudo), vendidosFaixa: true, vendidosMes: null,
      opinioes: totalOp ? parseInt(totalOp, 10) : null,
      nota: nota != null && nota <= 5 ? nota : null,
      patrocinado: patrocinado,
      full: !!li.querySelector('[aria-label*="FULL" i], [aria-label*="Full"], .poly-component__shipped-from svg, svg[aria-label="FULL"]') || /enviado pelo\s*full/i.test(tudo),
      posicao: idx + 1, posicaoOrganica: null,
    }
  }

  function lerBusca() {
    var cards = document.querySelectorAll('li.ui-search-layout__item')
    if (!cards.length) return null
    var itens = [], vistos = {}, organica = 0
    for (var i = 0; i < cards.length; i++) {
      var it = null
      try { it = lerCard(cards[i], i) } catch (e) { it = null }
      if (!it || it.preco == null) continue
      if (!it.patrocinado) { organica++; it.posicaoOrganica = organica }
      // o mesmo anúncio pode aparecer como patrocinado e de novo como orgânico: fica a primeira aparição
      if (vistos[it.codigo]) continue
      vistos[it.codigo] = true
      itens.push(it)
    }
    var campo = document.querySelector('input.nav-search-input, input[name="as_word"]')
    var termo = (campo && campo.value ? campo.value : decodeURIComponent(location.pathname.split('/')[1] || '').replace(/-/g, ' ')).trim()
    var total = ML.numeroBr((txt(document.querySelector('.ui-search-search-result__quantity-results')).match(/[\d.]+/) || [null])[0])
    pedirSugestoes(termo)
    return { tipo: 'busca', canal: 'ml', termo: termo, total: total, cards: cards.length, itens: itens, sugestoes: Array.isArray(sugestoes[termo]) && sugestoes[termo].length ? sugestoes[termo] : null }
  }

  function lerPaginaAnuncio() {
    try {
      var comp = window._n && window._n.ctx && window._n.ctx.r && window._n.ctx.r.appProps && window._n.ctx.r.appProps.pageProps
        && window._n.ctx.r.appProps.pageProps.initialState && window._n.ctx.r.appProps.pageProps.initialState.components
      if (!comp) return null
      var titulo = txt(document.querySelector('h1.ui-pdp-title')) || document.title
      var lido = ML.lerAnuncio(comp, location.href, titulo)
      if (!lido) return { tipo: 'anuncio', canal: 'ml', termo: '', total: null, cards: 1, itens: [], extra: null }
      return { tipo: 'anuncio', canal: 'ml', termo: '', total: null, cards: 1, itens: [lido.item], extra: lido.extra }
    } catch (e) { return null }
  }

  function ehPaginaDeAnuncio() {
    return /\/p\/MLB\d+|\/up\/MLBU\d+|\/MLB-?\d{6,}/i.test(location.pathname) && !!document.querySelector('.ui-pdp-title, .ui-pdp-container')
  }

  function ler() {
    var pacote = ehPaginaDeAnuncio() ? lerPaginaAnuncio() : lerBusca()
    if (!pacote) return
    var assinatura = location.pathname + '|' + pacote.tipo + '|' + pacote.cards + '|' + (pacote.sugestoes ? pacote.sugestoes.length : 0) + '|' + pacote.itens.map(function (x) { return x.codigo + ':' + x.preco }).join(',')
    if (assinatura === ultimaAssinatura) return
    ultimaAssinatura = assinatura
    pacote.__precify = 'concorrentes'
    window.postMessage(pacote, location.origin)
  }

  function agendar() { clearTimeout(espera); espera = setTimeout(ler, 900) }
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true })
  agendar()
})()
