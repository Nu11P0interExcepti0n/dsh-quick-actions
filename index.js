/**
 * Host half of the quick-actions bundle. The list of quick actions lives in one JSON file,
 * so every window and browser sees the same list and the file can also be edited by hand.
 *
 * Routes (inside Connection's authentication fence, owner only):
 *   GET  /api/local-quick-actions/actions
 *        200 {revision, actions, path} | 400 {code:'invalid', message} | 500 {code:'failed', message}
 *   POST /api/local-quick-actions/actions   body {revision, actions}, content-type application/json
 *        200 {revision, actions, path} | 400 {code:'invalid', message} | 415 {code:'unsupported'}
 *        409 {code:'conflict', revision, actions, path} when the file changed since `revision`
 *
 * `revision` is a hash of the file's text, so a hand edit also counts as a change.
 * A file that cannot be parsed is reported and never overwritten. A symlinked file is written
 * through to its target, and every save reaches the disk before it replaces the old file.
 */
import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, readlink, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const inject = ['connection']

const BASE = '/api/local-quick-actions'
const MAX_ACTIONS = 100
const MAX_NAME = 40
const MAX_TEXT = 8000
const MODES = new Set(['send', 'insert'])
const ID = /^[A-Za-z0-9_-]{1,64}$/u

/** The list a new installation starts with: a few prompts to show what an action can be. */
const DEFAULT_ACTIONS = [
  { name: '继续', text: '继续', mode: 'send' },
  { name: '检查改动', text: '检查这次的全部改动，找出 bug、遗漏的情况和可以简化的地方', mode: 'send' },
  { name: '补单测', text: '给刚才改动的代码补单元测试，覆盖边界条件和错误分支', mode: 'insert' },
  { name: '总结改动', text: '总结这次改动：改了什么、为什么改、影响范围和需要注意的风险', mode: 'send' },
]

const NO_STORE = { 'cache-control': 'no-store' }
const json = (status, body, headers = {}) => Response.json(body, { status, headers: { ...NO_STORE, ...headers } })

class InvalidActions extends Error {}

function tildify(path) {
  const home = homedir()
  return path === home ? '~' : path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path
}

/** Validate a list from the page or the file, filling in missing ids and modes. */
function normalize(input) {
  if (!Array.isArray(input)) throw new InvalidActions('actions must be a list')
  if (input.length > MAX_ACTIONS) throw new InvalidActions(`at most ${String(MAX_ACTIONS)} actions`)
  const seen = new Set()
  return input.map((item, index) => {
    const n = String(index + 1)
    if (item === null || typeof item !== 'object') throw new InvalidActions(`action ${n} is not an object`)
    const text = typeof item.text === 'string' ? item.text.replace(/\r\n?/gu, '\n').trim() : ''
    if (text === '') throw new InvalidActions(`action ${n} has no text`)
    if (text.length > MAX_TEXT) throw new InvalidActions(`action ${n} is longer than ${String(MAX_TEXT)} characters`)
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    if (name.length > MAX_NAME) throw new InvalidActions(`action ${n} has a name longer than ${String(MAX_NAME)} characters`)
    const mode = item.mode === undefined ? 'send' : item.mode
    if (!MODES.has(mode)) throw new InvalidActions(`action ${n} has mode ${JSON.stringify(mode)}; use "send" or "insert"`)
    let id = typeof item.id === 'string' && ID.test(item.id) ? item.id : randomUUID()
    if (seen.has(id)) id = randomUUID()
    seen.add(id)
    return { id, name, text, mode }
  })
}

const revisionOf = raw => createHash('sha256').update(raw).digest('hex').slice(0, 16)

function failure(error) {
  if (error instanceof InvalidActions) return json(400, { code: 'invalid', message: error.message })
  return json(500, { code: 'failed', message: error instanceof Error ? error.message : String(error) })
}

export function apply(ctx) {
  const dshHome = resolve(process.env.DSH_HOME || join(homedir(), '.dsh'))
  const dir = join(dshHome, 'storages', 'quick-actions')
  const file = join(dir, 'actions.json')
  const path = tildify(file)

  /** Reads and writes run one at a time, so a save never interleaves with another. */
  let queue = Promise.resolve()
  const serialize = (task) => {
    const run = queue.then(task, task)
    queue = run.catch(() => {})
    return run
  }

  /**
   * Where a save lands: the file itself, or the final target of the symlink chain put in its place.
   * lstat sees a link even when its target is missing, so a dangling link is resolved too: each
   * relative target is taken from the directory holding that link, and the final path is created
   * instead of the link being renamed over. Chains are bounded and loops are rejected.
   */
  async function target() {
    let current = file
    const seen = new Set()
    for (let depth = 0; depth < 40; depth++) {
      let info
      try {
        info = await lstat(current)
      } catch (error) {
        if (error?.code === 'ENOENT') return current
        throw error
      }
      if (!info.isSymbolicLink()) return current
      if (seen.has(current)) throw new Error(`too many symbolic links while resolving ${path}`)
      seen.add(current)
      const link = await readlink(current)
      if (link.includes('\0')) throw new Error(`invalid symbolic link at ${path}`)
      current = resolve(dirname(current), link)
    }
    throw new Error(`too many symbolic links while resolving ${path}`)
  }

  /**
   * Written to a new file next to the target, flushed to disk, then renamed into place, so a
   * reader never sees half a file and a power loss never leaves an empty one.
   */
  async function save(actions) {
    await mkdir(dir, { recursive: true })
    const destination = await target()
    // A dangling link may point into a directory that does not exist yet; staging lives beside
    // the final target, so create that directory instead of failing with ENOENT.
    await mkdir(dirname(destination), { recursive: true })
    const raw = `${JSON.stringify({ version: 1, actions }, null, 2)}\n`
    const staging = join(dirname(destination), `.actions.${String(process.pid)}.${randomUUID()}.tmp`)
    let handle
    try {
      handle = await open(staging, 'wx', 0o600)
      await handle.writeFile(raw, 'utf8')
      await handle.sync()
      await handle.close()
      handle = undefined
      await rename(staging, destination)
    } catch (error) {
      await handle?.close().catch(() => {})
      await rm(staging, { force: true }).catch(() => {})
      throw error
    }
    return { revision: revisionOf(raw), actions }
  }

  async function load() {
    let raw
    try {
      raw = await readFile(file, 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      return save(normalize(DEFAULT_ACTIONS))
    }
    let parsed
    try {
      // Some editors save a byte-order mark; JSON.parse refuses it.
      parsed = JSON.parse(raw.replace(/^\uFEFF/u, ''))
    } catch (error) {
      throw new InvalidActions(`${path} is not valid JSON (${error instanceof Error ? error.message : String(error)}); fix or delete the file`)
    }
    let actions
    try {
      actions = normalize(Array.isArray(parsed) ? parsed : parsed?.actions)
    } catch (error) {
      throw new InvalidActions(`${path}: ${error instanceof Error ? error.message : String(error)}`)
    }
    return { revision: revisionOf(raw), actions }
  }

  async function handle(request) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return json(405, { code: 'method', message: 'use GET or POST' }, { allow: 'GET, POST' })
    }
    if (request.method !== 'POST') {
      try {
        return json(200, { ...(await serialize(load)), path })
      } catch (error) {
        return failure(error)
      }
    }
    // Only a JSON body is taken, so a plain form or text post from another page cannot reach it.
    if (!/^application\/json\b/iu.test(request.headers.get('content-type') ?? '')) {
      return json(415, { code: 'unsupported', message: 'send the list as application/json' })
    }
    let body
    try {
      body = await request.json()
    } catch {
      return json(400, { code: 'invalid', message: 'the request body is not JSON' })
    }
    return serialize(async () => {
      try {
        const actions = normalize(body?.actions)
        const current = await load()
        if (body?.revision !== current.revision) return json(409, { code: 'conflict', ...current, path })
        return json(200, { ...(await save(actions)), path })
      } catch (error) {
        return failure(error)
      }
    })
  }

  ctx.effect(() => ctx.connection.fetch.register({
    path: `${BASE}/actions`,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: request => handle(request),
  }), 'quick-actions: route')
}
