import { msg as tx } from './i18n'
import type { Project } from './archive'
import type { TaskRow } from './batch'
import { seal, unseal, validateProject } from './backup'
const encode = (s: string) => new TextEncoder().encode(s)
const oldHead = encode('RRCBH001'),
  oldPart = encode('RRCBP001')
const head = encode('RRCBH002'),
  part = encode('RRCBP002')
export type Vault = { manifest: Blob; items: Blob[]; salt?: Blob }
type RecordPart = { token: string; body: Blob }
type Root = { key: CryptoKey; salt: Blob }
export type BatchSession = {
  password?: string
  root?: Promise<Root>
  cache: WeakMap<TaskRow, RecordPart>
}
export function batchSession(password: string): BatchSession {
  return { password, cache: new WeakMap() }
}
async function derive(password: string, salt: Blob): Promise<Root> {
  if (password.length < 10 || salt.size !== 32)
    throw Error(tx('批次口令至少 10 个字符。'))
  const base = await crypto.subtle.importKey(
    'raw',
    encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: await salt.arrayBuffer(),
      iterations: 600000,
    },
    base,
    256,
  )
  try {
    const key = await crypto.subtle.importKey('raw', bits, 'HKDF', false, [
      'deriveKey',
    ])
    return { key, salt }
  } finally {
    new Uint8Array(bits).fill(0)
  }
}
function root(session: BatchSession, salt?: Blob) {
  if (!session.root) {
    const value = salt ?? new Blob([crypto.getRandomValues(new Uint8Array(32))])
    session.root = derive(session.password ?? '', value)
    delete session.password
  }
  return session.root
}
export async function lockBatch(
  { rows, ...config }: Project,
  secret: string | BatchSession,
): Promise<Vault> {
  const session = typeof secret === 'string' ? batchSession(secret) : secret
  const { key, salt } = await root(session)
  const tokens: string[] = [],
    items: Blob[] = []
  for (const row of rows) {
    let entry = session.cache.get(row)
    if (!entry) {
      const token = crypto.randomUUID()
      entry = { token, body: await seal({ token, row }, key, part) }
      session.cache.set(row, entry)
    }
    tokens.push(entry.token)
    items.push(entry.body)
  }
  return { salt, manifest: await seal({ tokens, config }, key, head), items }
}
export async function unlockBatch(
  vault: Vault,
  secret: string | BatchSession,
): Promise<Project> {
  try {
    const session = typeof secret === 'string' ? batchSession(secret) : secret
    const modern = vault.salt !== undefined
    if (modern && (!(vault.salt instanceof Blob) || vault.salt.size !== 32))
      throw Error()
    const key = modern
      ? (await root(session, vault.salt)).key
      : session.password
    if (!key) throw Error()
    const { tokens, config } = (await unseal(
      vault.manifest,
      key,
      modern ? head : oldHead,
    )) as { tokens: string[]; config: Omit<Project, 'rows'> }
    if (
      !Array.isArray(tokens) ||
      !Array.isArray(vault.items) ||
      tokens.length !== vault.items.length ||
      tokens.length > 100 ||
      new Set(tokens).size !== tokens.length
    )
      throw Error()
    const rows: TaskRow[] = []
    for (const [i, body] of vault.items.entries()) {
      const { token, row } = (await unseal(
        body,
        key,
        modern ? part : oldPart,
      )) as { token: string; row: TaskRow }
      if (typeof token !== 'string' || token !== tokens[i]) throw Error()
      if (modern) session.cache.set(row, { token, body })
      rows.push(row)
    }
    const project = { ...config, rows }
    validateProject(project)
    // RC1 can be read without modifying it. Only a successful checkpoint writes RC2.
    if (!modern) await root(session)
    return project
  } catch {
    throw Error(tx('批次口令不正确或批次数据已损坏。'))
  }
}
