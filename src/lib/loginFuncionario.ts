// Login do funcionário: usuário e senha definidos pela dona da loja na tela de
// Configurações. A senha nunca é guardada: fica só o resumo (scrypt com sal)
// num JSON da tabela Configuracao. Só roda no servidor.
import crypto from 'crypto'
import db from '@/lib/db'

const CHAVE = 'login_funcionario'
interface Guardado { usuario: string; sal: string; hash: string }

const resumo = (senha: string, sal: string) => crypto.scryptSync(senha, sal, 64).toString('hex')

async function ler(): Promise<Guardado | null> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE } })
  if (!l) return null
  try {
    const j = JSON.parse(l.valor) as Guardado
    return j.usuario && j.sal && j.hash ? j : null
  } catch { return null }
}

export const usuarioFuncionario = async () => (await ler())?.usuario ?? null

export async function definirFuncionario(usuario: unknown, senha: unknown) {
  const u = typeof usuario === 'string' ? usuario.trim() : ''
  const s = typeof senha === 'string' ? senha : ''
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(u)) throw new Error('Usuário: de 3 a 30 letras ou números, sem espaço.')
  if (u === process.env.ADMIN_USER) throw new Error('Esse usuário já é o seu. Escolha outro para o funcionário.')
  if (s.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.')
  const sal = crypto.randomBytes(16).toString('hex')
  const valor = JSON.stringify({ usuario: u, sal, hash: resumo(s, sal) } satisfies Guardado)
  await db.configuracao.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor, descricao: 'Login do funcionário (resumo da senha, não a senha)' } })
  // login trocado: quem estava dentro com o login antigo sai
  await db.configuracao.deleteMany({ where: { chave: CHAVE_SESSOES } })
  return u
}

export async function removerFuncionario() {
  await db.configuracao.deleteMany({ where: { chave: { in: [CHAVE, CHAVE_SESSOES] } } })
}

// ── Sessões ──────────────────────────────────────────────────
// Cada login do funcionário gera um token aleatório. No banco fica só o resumo
// do token e a validade. Trocar ou remover o login apaga todas as sessões.
const CHAVE_SESSOES = 'sessoes_funcionario'
export const VALIDADE_SESSAO_S = 12 * 3600
interface Sessao { hash: string; exp: number }
const resumoToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex')

async function lerSessoes(): Promise<Sessao[]> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE_SESSOES } })
  if (!l) return []
  try {
    const j = JSON.parse(l.valor) as Sessao[]
    return Array.isArray(j) ? j.filter(s => s && typeof s.hash === 'string' && s.exp * 1000 > Date.now()) : []
  } catch { return [] }
}
async function gravarSessoes(lista: Sessao[]) {
  const valor = JSON.stringify(lista.slice(-20))
  await db.configuracao.upsert({ where: { chave: CHAVE_SESSOES }, update: { valor }, create: { chave: CHAVE_SESSOES, valor, descricao: 'Sessões abertas do funcionário (resumos, não os tokens)' } })
}

/** Abre uma sessão e devolve o valor do cookie. */
export async function abrirSessaoFuncionario(): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex')
  await gravarSessoes([...(await lerSessoes()), { hash: resumoToken(token), exp: Math.floor(Date.now() / 1000) + VALIDADE_SESSAO_S }])
  return 'f.' + token
}

/** O cookie é de uma sessão de funcionário que ainda vale? */
export async function sessaoFuncionarioValida(cookie: string | undefined): Promise<boolean> {
  if (!cookie || !/^f\.[0-9a-f]{64}$/.test(cookie)) return false
  const h = Buffer.from(resumoToken(cookie.slice(2)))
  return (await lerSessoes()).some(s => { const b = Buffer.from(s.hash); return b.length === h.length && crypto.timingSafeEqual(b, h) })
}

export async function fecharSessaoFuncionario(cookie: string | undefined) {
  if (!cookie || !cookie.startsWith('f.')) return
  const h = resumoToken(cookie.slice(2))
  const atuais = await lerSessoes()
  if (atuais.some(s => s.hash === h)) await gravarSessoes(atuais.filter(s => s.hash !== h))
}

export async function conferirFuncionario(usuario: string, senha: string): Promise<boolean> {
  const g = await ler()
  if (!g || !usuario || !senha) return false
  const a = Buffer.from(resumo(senha, g.sal)), b = Buffer.from(g.hash)
  return usuario === g.usuario && a.length === b.length && crypto.timingSafeEqual(a, b)
}
