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
  await apagarSessoes()
  return u
}

export async function removerFuncionario() {
  await db.configuracao.deleteMany({ where: { chave: CHAVE } })
  await apagarSessoes()
}

// ── Sessões ──────────────────────────────────────────────────
// Cada login do funcionário gera um token aleatório. Cada sessão é uma linha
// própria no banco (chave "sessao_func:<resumo do token>"), com a validade e o
// sal do login em que nasceu. Uma sessão só vale enquanto esse sal for o do
// login atual: trocar ou remover o login invalida todas, mesmo que alguma linha
// antiga sobreviva. Não há lista para regravar, então dois logins ao mesmo
// tempo não se atrapalham.
const PREFIXO_SESSAO = 'sessao_func:'
export const VALIDADE_SESSAO_S = 12 * 3600
const resumoToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex')

/** Abre uma sessão para o login atual e devolve o valor do cookie. */
export async function abrirSessaoFuncionario(): Promise<string> {
  const g = await ler()
  if (!g) throw new Error('Não existe login de funcionário.')
  const token = crypto.randomBytes(32).toString('hex')
  const exp = Math.floor(Date.now() / 1000) + VALIDADE_SESSAO_S
  await db.configuracao.create({ data: { chave: PREFIXO_SESSAO + resumoToken(token), valor: JSON.stringify({ exp, sal: g.sal }), descricao: 'Sessão do funcionário (resumo do token)' } })
  // faxina das vencidas (linhas com mais de 12 horas)
  await db.configuracao.deleteMany({ where: { chave: { startsWith: PREFIXO_SESSAO }, updatedAt: { lt: new Date(Date.now() - VALIDADE_SESSAO_S * 1000) } } }).catch(() => {})
  return 'f.' + token
}

/** O cookie é de uma sessão de funcionário que ainda vale para o login atual? */
export async function sessaoFuncionarioValida(cookie: string | undefined): Promise<boolean> {
  if (!cookie || !/^f\.[0-9a-f]{64}$/.test(cookie)) return false
  const [linha, g] = await Promise.all([db.configuracao.findUnique({ where: { chave: PREFIXO_SESSAO + resumoToken(cookie.slice(2)) } }), ler()])
  if (!linha || !g) return false
  try {
    const j = JSON.parse(linha.valor) as { exp?: number; sal?: string }
    return typeof j.exp === 'number' && j.exp * 1000 > Date.now() && j.sal === g.sal
  } catch { return false }
}

export async function fecharSessaoFuncionario(cookie: string | undefined) {
  if (!cookie || !/^f\.[0-9a-f]{64}$/.test(cookie)) return
  await db.configuracao.deleteMany({ where: { chave: PREFIXO_SESSAO + resumoToken(cookie.slice(2)) } })
}

/** Derruba todas as sessões abertas. */
const apagarSessoes = () => db.configuracao.deleteMany({ where: { chave: { startsWith: PREFIXO_SESSAO } } })

export async function conferirFuncionario(usuario: string, senha: string): Promise<boolean> {
  const g = await ler()
  if (!g || !usuario || !senha) return false
  const a = Buffer.from(resumo(senha, g.sal)), b = Buffer.from(g.hash)
  return usuario === g.usuario && a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** Nome do login que está fazendo o pedido: o da dona da loja ou o do funcionário. null se não deu para saber. */
export async function quemEstaLogado(cookie: string | undefined): Promise<string | null> {
  const segredo = process.env.NEXTAUTH_SECRET
  if (cookie && segredo && cookie === `${segredo}|admin`) return process.env.ADMIN_USER || 'admin'
  if (await sessaoFuncionarioValida(cookie).catch(() => false)) return (await ler())?.usuario ?? null
  return null
}
