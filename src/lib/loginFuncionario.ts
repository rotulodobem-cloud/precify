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
  return u
}

export async function removerFuncionario() {
  await db.configuracao.deleteMany({ where: { chave: CHAVE } })
}

export async function conferirFuncionario(usuario: string, senha: string): Promise<boolean> {
  const g = await ler()
  if (!g || !usuario || !senha) return false
  const a = Buffer.from(resumo(senha, g.sal)), b = Buffer.from(g.hash)
  return usuario === g.usuario && a.length === b.length && crypto.timingSafeEqual(a, b)
}
