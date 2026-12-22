import { NextRequest, NextResponse } from 'next/server'
import { lerConfigMkt, salvarConfigMkt } from '@/lib/configMkt'
import { roleFromCookie } from '@/lib/auth'
import { lerEstruturaMkt } from '@/lib/reguaCheia'
import type { ConfigMkt } from '@/lib/precificacaoMkt'

/**
 * O teto de anúncio de cada canal vai para todos os logins (é o que limita o Ads). A parte dos gastos fixos só vai
 * para a dona da loja; o funcionário recebe a config sem ela.
 */
async function comEstrutura(req: NextRequest, cfg: ConfigMkt): Promise<ConfigMkt> {
  const estrutura = await lerEstruturaMkt()
  if (!estrutura) return cfg
  const comTeto = { ...cfg, tetoAnuncio: estrutura.anuncio }
  return roleFromCookie(req.cookies.get('precify_auth')?.value) === 'admin' ? { ...comTeto, estrutura } : comTeto
}

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return NextResponse.json(await comEstrutura(req, await lerConfigMkt()))
}

export async function PUT(req: NextRequest) {
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'Envie os parâmetros.' }, { status: 400 })
  try {
    return NextResponse.json(await comEstrutura(req, await salvarConfigMkt(corpo)))
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
