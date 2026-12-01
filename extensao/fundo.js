// Parte da extensão que conversa com o Precify. As páginas da Shopee e do
// Mercado Livre nunca falam com o Precify: só esta parte, com a chave de acesso
// guardada nas opções da extensão.
const PRECIFY = 'https://precify-production.up.railway.app'

async function chamar(caminho, opcoes) {
  const { chave } = await chrome.storage.local.get('chave')
  if (!chave) return { ok: false, semChave: true, erro: 'Falta a chave de acesso. Abra as opções da extensão e cole a chave.' }
  try {
    const r = await fetch(PRECIFY + caminho, {
      ...opcoes,
      headers: { 'Content-Type': 'application/json', 'x-api-key': chave },
      credentials: 'omit',
    })
    const dados = await r.json().catch(() => ({}))
    if (!r.ok) return { ok: false, semChave: r.status === 401, erro: dados.error || `O Precify respondeu com erro ${r.status}.` }
    return { ok: true, dados }
  } catch (e) {
    return { ok: false, erro: 'Não consegui falar com o Precify. Confira a internet.' }
  }
}

chrome.runtime.onMessage.addListener((msg, remetente, responder) => {
  // só aceita pedidos das próprias páginas da extensão ou dos scripts dela
  if (remetente.id !== chrome.runtime.id) return
  const feito = r => responder(r)
  if (msg?.tipo === 'leituras') chamar('/api/concorrentes/ext/leituras', { method: 'POST', body: JSON.stringify(msg.corpo) }).then(feito)
  else if (msg?.tipo === 'produtos') chamar('/api/concorrentes/ext/produtos?q=' + encodeURIComponent(msg.q || ''), { method: 'GET' }).then(feito)
  else if (msg?.tipo === 'vinculo') chamar('/api/concorrentes/ext/vinculo', { method: 'POST', body: JSON.stringify(msg.corpo) }).then(feito)
  else if (msg?.tipo === 'opcoes') { chrome.runtime.openOptionsPage(); responder({ ok: true }) }
  else return
  return true // resposta assíncrona
})

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage())
