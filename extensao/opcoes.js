const campo = document.getElementById('chave')
const msg = document.getElementById('msg')

chrome.storage.local.get('chave').then(({ chave }) => { if (chave) campo.value = chave })

document.getElementById('salvar').addEventListener('click', async () => {
  const chave = campo.value.trim()
  if (!chave) { msg.className = 'erro'; msg.textContent = 'Cole a chave antes de salvar.'; return }
  await chrome.storage.local.set({ chave })
  msg.className = ''; msg.textContent = 'Testando…'
  // teste: uma busca de produto no Precify com a chave nova
  const r = await chrome.runtime.sendMessage({ tipo: 'produtos', q: 'chia' })
  if (r?.ok) { msg.className = 'ok'; msg.textContent = 'Chave salva e funcionando. Pode abrir uma busca na Shopee.' }
  else { msg.className = 'erro'; msg.textContent = r?.erro || 'Não funcionou. Confira a chave.' }
})
