// PIN da Calculadora completa: além do login do sistema, quem abre essa tela
// precisa digitar um PIN. O PIN nunca é guardado em texto: fica só o resumo
// (hash) na tabela Configuracao. Depois de digitado, vale por 8 horas neste
// navegador, num cookie assinado. Só roda no servidor.
import crypto from 'crypto'
import db from '@/lib/db'

const CHAVE = 'preco_cheio_pin'
export const COOKIE_PIN = 'precify_pin_cheio'
export const VALIDADE_S = 8 * 3600
const MAX_ERROS = 5
const BLOQUEIO_MS = 10 * 60 * 1000

const segredo = () => {
  const s = process.env.NEXTAUTH_SECRET
  if (!s) throw new Error('Servidor sem segredo configurado.')
  return s
}
const resumo = (pin: string) => crypto.createHmac('sha256', segredo()).update('pin-calculadora|' + pin).digest('hex')
const assinatura = (exp: number, hash: string) => crypto.createHmac('sha256', segredo()).update(`cookie-pin|${exp}|${hash}`).digest('hex')
const iguais = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

export const pinValido = (pin: unknown): pin is string => typeof pin === 'string' && /^[0-9]{4,8}$/.test(pin)

async function hashGuardado(): Promise<string | null> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE } })
  return l?.valor || null
}
export const pinDefinido = async () => !!(await hashGuardado())

async function gravar(pin: string) {
  const valor = resumo(pin)
  await db.configuracao.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor, descricao: 'PIN da Calculadora completa (resumo, não o PIN)' } })
  return valor
}

// tentativas erradas: depois de 5, trava por 10 minutos (vale para o servidor inteiro)
let erros = 0, travadoAte = 0
export const travado = () => Date.now() < travadoAte
function errou() { erros++; if (erros >= MAX_ERROS) { travadoAte = Date.now() + BLOQUEIO_MS; erros = 0 } }

/** Valor do cookie que libera a tela por 8 horas. */
function cookiePara(hash: string) {
  const exp = Math.floor(Date.now() / 1000) + VALIDADE_S
  return `${exp}.${assinatura(exp, hash)}`
}

/** O cookie recebido ainda libera a tela? Trocar o PIN invalida os cookies antigos. */
export async function liberado(cookie: string | undefined): Promise<boolean> {
  if (!cookie) return false
  const [expTxt, sig] = cookie.split('.')
  const exp = Number(expTxt)
  if (!sig || !Number.isFinite(exp) || exp * 1000 < Date.now()) return false
  const hash = await hashGuardado()
  return !!hash && iguais(sig, assinatura(exp, hash))
}

export type Resultado = { ok: true; cookie: string } | { ok: false; erro: string; status: number }

/** Primeiro acesso: cria o PIN. */
export async function criarPin(pin: unknown): Promise<Resultado> {
  if (await pinDefinido()) return { ok: false, erro: 'O PIN já foi criado. Digite o PIN para entrar.', status: 409 }
  if (!pinValido(pin)) return { ok: false, erro: 'O PIN precisa ter de 4 a 8 números.', status: 400 }
  return { ok: true, cookie: cookiePara(await gravar(pin)) }
}

export async function entrar(pin: unknown): Promise<Resultado> {
  if (travado()) return { ok: false, erro: 'Muitas tentativas erradas. Aguarde 10 minutos.', status: 429 }
  const hash = await hashGuardado()
  if (!hash) return { ok: false, erro: 'O PIN ainda não foi criado.', status: 409 }
  if (!pinValido(pin) || !iguais(resumo(pin), hash)) { errou(); return { ok: false, erro: 'PIN incorreto.', status: 401 } }
  erros = 0
  return { ok: true, cookie: cookiePara(hash) }
}

export async function trocarPin(atual: unknown, novo: unknown): Promise<Resultado> {
  const r = await entrar(atual)
  if (!r.ok) return r
  if (!pinValido(novo)) return { ok: false, erro: 'O PIN novo precisa ter de 4 a 8 números.', status: 400 }
  return { ok: true, cookie: cookiePara(await gravar(novo)) }
}
