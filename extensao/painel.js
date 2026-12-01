// Painel do Precify sobre a busca da Shopee. Recebe o que o leitor da página
// encontrou, pede a sobra ao Precify (pela parte de fundo da extensão) e mostra
// a tabela. Tudo dentro de um Shadow DOM, para não mexer no layout do site.
(function () {
  if (window.__precifyPainel) return
  window.__precifyPainel = true

  const estado = {
    leitura: null,        // último pacote lido da página
    resposta: null,       // resposta do Precify para esse pacote
    erro: '', semChave: false, carregando: false,
    aberto: true, ordem: 'posicao',
    escolhendo: false, busca: '', opcoes: [], ajuste: null, msg: '',
  }

  // ── utilidades ──
  const brl = v => (v == null ? '—' : 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'))
  const inteiro = v => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'))
  const pct = v => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%'
  function idade(seg) {
    if (!seg) return '—'
    const meses = Math.floor((Date.now() / 1000 - seg) / (30.44 * 86400))
    if (meses < 1) return 'novo'
    return meses < 12 ? meses + ' m' : Math.floor(meses / 12) + 'a ' + (meses % 12) + 'm'
  }
  function el(tag, attrs, ...filhos) {
    const n = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') n.className = v
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v)
      else if (v != null && v !== false) n.setAttribute(k, v)
    }
    for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : document.createTextNode(String(f)))
    return n
  }
  const pedir = msg => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false, erro: 'A extensão foi atualizada. Recarregue a página (F5).' }))

  // ── casca ──
  const hospedeiro = document.createElement('div')
  hospedeiro.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483000;'
  const raiz = hospedeiro.attachShadow({ mode: 'closed' })
  raiz.append(el('style', {}, `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, sans-serif; }
    .caixa { width: min(860px, calc(100vw - 24px)); max-height: 70vh; display: flex; flex-direction: column; background: #fff; color: #1f2a22;
      border: 1px solid #b9cdb9; border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.25); overflow: hidden; font-size: 12.5px; }
    .topo { background: #055E2B; color: #fff; padding: 8px 12px; display: flex; align-items: center; gap: 10px; cursor: pointer; }
    .topo b { font-size: 13.5px; } .topo .resumo { flex: 1; opacity: .92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .topo button { background: transparent; border: 0; color: #fff; font-size: 16px; cursor: pointer; padding: 0 4px; }
    .faixa { padding: 8px 12px; background: #F4F8EC; border-bottom: 1px solid #dfe8d6; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .faixa .forte { font-weight: 700; color: #055E2B; }
    .aviso { padding: 10px 12px; background: #FFF8E6; border-bottom: 1px solid #f0dca0; }
    .erro { padding: 10px 12px; background: #FDECEA; color: #8a1c13; border-bottom: 1px solid #f3c2bd; font-weight: 600; }
    input { border: 1px solid #b9cdb9; border-radius: 6px; padding: 5px 8px; font-size: 12.5px; }
    button.b { background: #055E2B; color: #fff; border: 0; border-radius: 6px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    button.l { background: transparent; border: 0; color: #055E2B; text-decoration: underline; cursor: pointer; font-size: 12px; padding: 0; }
    .opcoes { display: flex; flex-wrap: wrap; gap: 6px; width: 100%; }
    .opcoes button { background: #fff; border: 1px solid #b9cdb9; border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px; text-align: left; }
    .opcoes button:hover { border-color: #055E2B; }
    .rolo { overflow: auto; }
    table { width: 100%; border-collapse: collapse; }
    th { position: sticky; top: 0; background: #eef3e6; text-align: right; padding: 6px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .03em; color: #4b5a50; white-space: nowrap; cursor: pointer; }
    th.e, td.e { text-align: left; } th.ativo { color: #055E2B; text-decoration: underline; }
    td { padding: 5px 8px; border-bottom: 1px solid #edf2e8; text-align: right; white-space: nowrap; vertical-align: middle; }
    td.tit { white-space: normal; max-width: 290px; } td.tit a { color: #1f2a22; text-decoration: none; font-weight: 600; } td.tit a:hover { text-decoration: underline; }
    .loja { color: #7a867e; font-size: 11px; } .ad { background: #e0a800; color: #fff; border-radius: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; }
    .sobra { font-weight: 700; border-radius: 6px; padding: 2px 6px; cursor: pointer; display: inline-block; }
    tr.meu td { background: #fffbe0; } .voce { background: #055E2B; color: #fff; border-radius: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; }
    .sug a { color: #055E2B; margin-right: 8px; white-space: nowrap; }
    .VERDE { background: #e3f3e6; color: #0b6b2f; } .AMARELO { background: #fff3cd; color: #7a5b00; } .VERMELHO { background: #fde2df; color: #a1261b; }
    .mini { color: #7a867e; font-size: 11px; cursor: pointer; text-decoration: underline; }
    .rodape { padding: 6px 12px; color: #7a867e; font-size: 11px; border-top: 1px solid #edf2e8; }
  `))
  const corpo = el('div', {})
  raiz.append(corpo)

  // ── ações ──
  async function enviar() {
    const L = estado.leitura
    if (!L || !L.itens.length) return
    estado.carregando = true; desenhar()
    const r = await pedir({ tipo: 'leituras', corpo: { canal: L.canal, origem: L.tipo, termo: L.termo, total: L.total, itens: L.itens, sugestoes: L.sugestoes } })
    estado.carregando = false
    if (r?.ok) { estado.resposta = new Map(r.dados.itens.map(i => [i.codigo, i])); estado.erro = ''; estado.semChave = false }
    else { estado.erro = r?.erro || 'Não consegui falar com o Precify.'; estado.semChave = !!r?.semChave }
    desenhar()
  }

  let esperaBusca = null
  function buscarProduto(q) {
    estado.busca = q
    clearTimeout(esperaBusca)
    esperaBusca = setTimeout(async () => {
      if (q.trim().length < 2) { estado.opcoes = []; desenharOpcoes(); return }
      const r = await pedir({ tipo: 'produtos', q })
      estado.opcoes = r?.ok ? r.dados.produtos : []
      desenharOpcoes()
    }, 350)
  }

  async function vincularBusca(p) {
    const codigos = estado.leitura.itens.map(i => i.codigo)
    estado.msg = 'Vinculando…'; desenhar()
    // troca de produto: limpa o vínculo anterior desses anúncios antes de gravar o novo
    await pedir({ tipo: 'vinculo', corpo: { canal: estado.leitura.canal, codigos, sku: null } })
    const r = await pedir({ tipo: 'vinculo', corpo: { canal: estado.leitura.canal, codigos, sku: p.sku, todos: true } })
    estado.msg = r?.ok ? '' : (r?.erro || 'Não consegui vincular.')
    estado.escolhendo = false; estado.opcoes = []; estado.busca = ''
    await enviar()
  }

  async function salvarAjuste() {
    const a = estado.ajuste
    const gramas = parseFloat(String(a.gramas).replace(',', '.'))
    const unidades = parseFloat(String(a.unidades).replace(',', '.'))
    const r = await pedir({ tipo: 'vinculo', corpo: { canal: estado.leitura.canal, codigos: [a.codigo], sku: a.sku, gramas: isFinite(gramas) ? gramas : null, unidades: isFinite(unidades) && unidades > 0 ? unidades : 1 } })
    if (!r?.ok) { estado.msg = r?.erro || 'Não consegui salvar.'; desenhar(); return }
    estado.ajuste = null; estado.msg = ''
    await enviar()
  }

  // ── desenho ──
  let caixaOpcoes = null
  function desenharOpcoes() {
    if (!caixaOpcoes) return
    caixaOpcoes.replaceChildren(...estado.opcoes.map(p =>
      el('button', { onclick: () => vincularBusca(p) }, p.nome, ' ', el('span', { class: 'loja' }, p.sku + (p.tipo === 'kit' ? ' · kit' : p.tipo === 'granel' ? ' · granel' : ''))),
    ))
    if (estado.busca.trim().length >= 2 && !estado.opcoes.length) caixaOpcoes.append(el('span', { class: 'loja' }, 'Nenhum produto encontrado.'))
  }

  function linhas() {
    const L = estado.leitura
    const lista = L.itens.map(i => ({ i, r: estado.resposta?.get(i.codigo) || null }))
    const chave = {
      posicao: x => x.i.posicao ?? 9999,
      mes: x => -(x.i.vendidosMes ?? -1),
      preco: x => x.i.preco ?? 9e9,
      sobra: x => -(x.r?.sobra?.pct ?? -9),
      total: x => -(x.i.vendidosTotal ?? -1),
    }[estado.ordem]
    return lista.sort((a, b) => chave(a) - chave(b))
  }

  function desenhar() {
    const L = estado.leitura
    if (!L) { hospedeiro.remove(); return }
    if (!hospedeiro.isConnected) document.documentElement.append(hospedeiro)

    const organicos = L.itens.filter(i => !i.patrocinado).sort((a, b) => (a.posicaoOrganica ?? a.posicao) - (b.posicaoOrganica ?? b.posicao)).slice(0, 10)
    const forca = organicos.reduce((s, i) => s + (i.vendidosMes || 0), 0)
    const ads = L.itens.filter(i => i.patrocinado).length
    const ml = L.canal === 'ml'
    const umSo = L.tipo === 'anuncio'
    const resumo = !L.itens.length ? 'não consegui ler esta página'
      : umSo ? 'anúncio do Mercado Livre'
      : ml ? `${L.termo ? '“' + L.termo + '” · ' : ''}${L.total != null ? inteiro(L.total) + ' resultados · ' : ''}${L.itens.length} lidos · ${ads} patrocinados`
      : `${L.termo ? '“' + L.termo + '” · ' : ''}${L.itens.length} anúncios lidos · topo vende ${inteiro(forca)}/mês · ${ads} patrocinados`

    const topo = el('div', { class: 'topo', onclick: () => { estado.aberto = !estado.aberto; desenhar() } },
      el('b', {}, 'Precify'), el('span', { class: 'resumo' }, resumo),
      el('button', { title: estado.aberto ? 'Recolher' : 'Abrir' }, estado.aberto ? '▾' : '▴'))
    const caixa = el('div', { class: 'caixa' }, topo)
    corpo.replaceChildren(caixa)
    if (!estado.aberto) return

    if (!L.itens.length) {
      caixa.append(el('div', { class: 'erro' }, `Não consegui ler esta página (${L.cards} anúncios na tela, nenhum lido). ${ml ? 'O Mercado Livre' : 'A Shopee'} pode ter mudado a página. Nenhum número é mostrado para não te passar dado errado.`))
      return
    }
    if (estado.erro) {
      caixa.append(el('div', { class: 'erro' }, estado.erro, ' ',
        estado.semChave ? el('button', { class: 'b', onclick: () => pedir({ tipo: 'opcoes' }) }, 'Abrir opções') : el('button', { class: 'b', onclick: enviar }, 'Tentar de novo')))
    }

    // produto comparado
    const vinculos = [...(estado.resposta?.values() || [])].filter(r => r.vinculo)
    const nomes = [...new Set(vinculos.map(r => r.vinculo.nome))]
    const faixa = el('div', { class: 'faixa' })
    if (estado.escolhendo || (!nomes.length && estado.resposta)) {
      caixaOpcoes = el('div', { class: 'opcoes' })
      const campo = el('input', { placeholder: 'Digite o nome ou o SKU do seu produto…', value: estado.busca, style: 'flex:1;min-width:220px', oninput: e => buscarProduto(e.target.value) })
      faixa.append(el('span', { class: 'forte' }, umSo ? 'Qual produto seu comparar com este anúncio?' : 'Qual produto seu comparar com esta busca?'), campo,
        nomes.length ? el('button', { class: 'l', onclick: () => { estado.escolhendo = false; desenhar() } }, 'cancelar') : null, caixaOpcoes)
      desenharOpcoes()
      setTimeout(() => campo.focus(), 0)
    } else if (nomes.length) {
      faixa.append('Sua sobra calculada com: ', el('span', { class: 'forte' }, nomes.slice(0, 2).join(' / ') + (nomes.length > 2 ? ' …' : '')),
        el('button', { class: 'l', onclick: () => { estado.escolhendo = true; desenhar() } }, 'trocar produto'),
        el('span', { class: 'loja' }, '· gramatura lida do título de cada anúncio; clique na sobra para corrigir'))
    } else {
      faixa.append(estado.carregando ? 'Consultando o Precify…' : '')
    }
    caixa.append(faixa)
    if (estado.msg) caixa.append(el('div', { class: 'aviso' }, estado.msg))

    // onde a loja aparece nesta busca e o que mais as pessoas buscam
    if (!umSo) {
      const meus = L.itens.filter(i => estado.resposta?.get(i.codigo)?.meu)
      if (meus.length) {
        const m = meus.sort((a, b) => (a.posicao ?? 9999) - (b.posicao ?? 9999))[0]
        caixa.append(el('div', { class: 'faixa' }, el('span', { class: 'voce' }, 'VOCÊ'), ' aparece na ', el('span', { class: 'forte' }, m.posicao + 'ª posição'),
          m.posicaoOrganica ? ` (${m.posicaoOrganica}ª sem contar patrocinados)` : m.patrocinado ? ' (como patrocinado)' : '', meus.length > 1 ? ` · ${meus.length} anúncios seus nesta página` : ''))
      } else if (estado.resposta) {
        caixa.append(el('div', { class: 'faixa' }, el('span', { class: 'loja' }, 'Nenhum anúncio seu entre os lidos nesta página.')))
      }
      if (L.sugestoes && L.sugestoes.length) {
        const link = t => (ml ? 'https://lista.mercadolivre.com.br/' + encodeURIComponent(t.trim().replace(/\s+/g, '-')) : 'https://shopee.com.br/search?keyword=' + encodeURIComponent(t))
        caixa.append(el('div', { class: 'faixa sug' }, el('span', { class: 'forte' }, 'Também buscam: '), L.sugestoes.slice(0, 10).map(t => el('a', { href: link(t) }, t))))
      }
    }

    // página de anúncio do Mercado Livre: o que a busca não mostra
    if (umSo && L.extra) {
      const x = L.extra
      const partes = [
        x.maisVendido ? x.maisVendido + 'º mais vendido da categoria' : null,
        x.medalha ? 'MercadoLíder ' + x.medalha : null,
        x.reputacao ? 'reputação ' + x.reputacao.replace(/^\d_/, '') : null,
        x.tipoAnuncio === 'gold_pro' ? 'anúncio Premium' : x.tipoAnuncio === 'gold_special' ? 'anúncio Clássico' : null,
        x.freteGratis ? 'frete grátis' : null,
        x.outrasOfertas,
      ].filter(Boolean)
      if (partes.length) caixa.append(el('div', { class: 'faixa' }, partes.join(' · ')))
    }

    // ajuste de um anúncio
    if (estado.ajuste) {
      const a = estado.ajuste
      caixa.append(el('div', { class: 'aviso' },
        el('b', {}, 'Corrigir: '), a.titulo.slice(0, 60), ' — ',
        a.tipo === 'granel' ? ['gramas do pacote ', el('input', { value: a.gramas ?? '', style: 'width:70px', oninput: e => { a.gramas = e.target.value } }), ' '] : null,
        'unidades no anúncio ', el('input', { value: a.unidades ?? 1, style: 'width:50px', oninput: e => { a.unidades = e.target.value } }), ' ',
        el('button', { class: 'b', onclick: salvarAjuste }, 'Salvar'), ' ',
        el('button', { class: 'l', onclick: () => { estado.ajuste = null; desenhar() } }, 'cancelar')))
    }

    // tabela
    const col = (id, rotulo, extra) => el('th', { class: (extra || '') + (estado.ordem === id ? ' ativo' : ''), onclick: () => { estado.ordem = id; desenhar() }, title: 'Ordenar' }, rotulo)
    const tabela = el('table', {},
      el('thead', {}, el('tr', {},
        col('posicao', '#'), el('th', { class: 'e' }, 'Anúncio'), col('preco', 'Preço'),
        ml ? [col('total', 'Vendidos (faixa)'), el('th', {}, 'Opiniões'), el('th', {}, 'Envio')]
           : [col('mes', 'Vend./mês'), el('th', {}, 'Por dia'), col('total', 'Total'), el('th', {}, 'Idade')],
        col('sobra', 'Sua sobra'))),
      el('tbody', {}, linhas().map(({ i, r }) => {
        const v = r?.vinculo
        let celula
        if (r?.sobra) {
          celula = el('span', { class: 'sobra ' + r.sobra.semaforo, title: `Custo ${brl(r.sobra.custo)} · ${v.gramas ? v.gramas + ' g' : ''}${v.unidades > 1 ? ' × ' + v.unidades : ''} · clique para corrigir`,
            onclick: () => { estado.ajuste = { codigo: i.codigo, titulo: i.titulo, sku: v.sku, tipo: v.tipo, gramas: v.gramas, unidades: v.unidades }; desenhar() } },
            `${brl(r.sobra.valor)} · ${pct(r.sobra.pct)}`)
        } else if (v) {
          celula = el('span', { class: 'mini', onclick: () => { estado.ajuste = { codigo: i.codigo, titulo: i.titulo, sku: v.sku, tipo: v.tipo, gramas: v.gramas, unidades: v.unidades }; desenhar() } }, r.aviso || 'corrigir')
        } else celula = '—'
        return el('tr', { class: r?.meu ? 'meu' : null },
          el('td', {}, i.posicao ?? '—', r?.meu ? [' ', el('span', { class: 'voce' }, 'VOCÊ')] : null),
          el('td', { class: 'e tit' }, el('a', { href: i.url, target: '_blank', rel: 'noopener' }, i.titulo.slice(0, 80)), ' ', i.patrocinado ? el('span', { class: 'ad', title: 'Anúncio patrocinado' }, 'AD') : null,
            el('div', { class: 'loja' }, i.loja || '')),
          el('td', {}, brl(i.preco), i.precoDe ? el('div', { class: 'loja' }, el('s', {}, brl(i.precoDe))) : null),
          ml ? [
            el('td', {}, el('b', {}, i.vendidosTotal != null ? '+' + inteiro(i.vendidosTotal) : '—')),
            el('td', {}, i.opinioes != null ? inteiro(i.opinioes) + (i.nota ? ' · ' + String(i.nota).replace('.', ',') : '') : '—'),
            el('td', {}, i.full ? el('span', { class: 'ad', style: 'background:#00a650' }, 'FULL') : 'comum'),
          ] : [
            el('td', {}, el('b', {}, inteiro(i.vendidosMes))),
            el('td', {}, i.vendidosMes != null ? (i.vendidosMes / 30).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—'),
            el('td', {}, inteiro(i.vendidosTotal)),
            el('td', {}, idade(i.criadoEm)),
          ],
          el('td', {}, celula))
      })))
    caixa.append(el('div', { class: 'rolo' }, tabela),
      el('div', { class: 'rodape' }, ml
        ? 'Sobra = o que fica vendendo pelo preço do concorrente, sem Ads. Anúncio FULL usa a conta do Full Super; os demais, a do Mercado Livre comum. No Mercado Livre os vendidos são uma faixa ("+5 mil"), não o número exato.'
        : `Sobra = o que fica vendendo pelo preço do concorrente, sem Ads, com o custo e as taxas da Shopee do Precify. ${L.cards > L.itens.length ? `Lidos ${L.itens.length} de ${L.cards} anúncios: role a página para carregar o resto.` : ''}`))
  }

  // ── recebe a leitura da página ──
  window.addEventListener('message', ev => {
    if (ev.source !== window || ev.origin !== location.origin) return
    const d = ev.data
    if (!d || d.__precify !== 'concorrentes' || (d.tipo !== 'busca' && d.tipo !== 'anuncio') || !Array.isArray(d.itens)) return
    const mudouBusca = !estado.leitura || estado.leitura.termo !== d.termo || estado.leitura.tipo !== d.tipo
    estado.leitura = { canal: d.canal === 'ml' ? 'ml' : 'shopee', tipo: d.tipo, termo: String(d.termo || ''), total: typeof d.total === 'number' ? d.total : null, cards: Number(d.cards) || 0, itens: d.itens, extra: d.extra || null,
      sugestoes: Array.isArray(d.sugestoes) ? d.sugestoes.filter(s => typeof s === 'string').slice(0, 20) : null }
    if (mudouBusca) { estado.resposta = null; estado.escolhendo = false; estado.ajuste = null; estado.msg = '' }
    desenhar()
    enviar()
  })
})()
