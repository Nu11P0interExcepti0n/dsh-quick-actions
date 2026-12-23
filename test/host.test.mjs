// The Host route: first-run defaults, saving, conflicts, validation, and hand-edited files.
// Run: node --test test/
import assert from 'node:assert/strict'
import { lstat, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

let home
let route
let file

before(async () => {
  home = await mkdtemp(join(tmpdir(), 'quick-actions-test-'))
  process.env.DSH_HOME = home
  const { apply } = await import('../index.js')
  apply({ effect(fn) { fn() }, connection: { fetch: { register(r) { route = r; return async () => {} } } } })
  file = join(home, 'storages', 'quick-actions', 'actions.json')
})
after(async () => { await rm(home, { recursive: true, force: true }) })

const url = () => `http://host${route.path}`
async function get() {
  const response = await route.fetch(new Request(url()))
  return [response.status, await response.json()]
}
async function post(body) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  const response = await route.fetch(new Request(url(), { method: 'POST', body: raw, headers: { 'content-type': 'application/json' } }))
  return [response.status, await response.json()]
}

test('the route is owner-only GET and POST under /api', () => {
  assert.equal(route.path, '/api/local-quick-actions/actions')
  assert.deepEqual(route.methods, ['GET', 'POST'])
})

test('other methods are refused without reading the list', async () => {
  const response = await route.fetch(new Request(url(), { method: 'PUT' }))
  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'GET, POST')
  assert.equal((await response.json()).code, 'method')
})

test('the first read writes the default list', async () => {
  const [status, body] = await get()
  assert.equal(status, 200)
  assert.deepEqual(body.actions.map(a => a.name), ['继续', '检查改动', '补单测', '总结改动'])
  assert.deepEqual(body.actions.map(a => a.mode), ['send', 'send', 'insert', 'send'])
  assert.ok(body.actions.every(a => typeof a.id === 'string' && a.text !== ''))
  assert.match(body.revision, /^[0-9a-f]{16}$/)
  const saved = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(saved.version, 1)
  assert.equal(saved.actions.length, 4)
})

test('saving needs the current revision and trims input', async () => {
  const [, before] = await get()
  const [status, body] = await post({
    revision: before.revision,
    actions: [...before.actions, { name: '  写单测 ', text: ' 补单测\r\n覆盖边界 ', mode: 'insert' }],
  })
  assert.equal(status, 200)
  assert.notEqual(body.revision, before.revision)
  assert.deepEqual(body.actions.at(-1), { id: body.actions.at(-1).id, name: '写单测', text: '补单测\n覆盖边界', mode: 'insert' })
  assert.deepEqual(body.actions.slice(0, 4).map(a => a.id), before.actions.map(a => a.id), 'existing ids are kept')

  const [stale, conflict] = await post({ revision: before.revision, actions: [] })
  assert.equal(stale, 409)
  assert.equal(conflict.code, 'conflict')
  assert.equal(conflict.actions.length, 5, 'a conflict answers with the current list')
})

test('invalid lists are refused and nothing is written', async () => {
  const [, current] = await get()
  const before = await readFile(file, 'utf8')
  const cases = [
    'not json',
    { revision: current.revision, actions: 'x' },
    { revision: current.revision, actions: [{ name: 'x', text: '   ' }] },
    { revision: current.revision, actions: [{ text: 'a', mode: 'later' }] },
    { revision: current.revision, actions: [{ text: 'a'.repeat(8001) }] },
    { revision: current.revision, actions: [{ text: 'a', name: 'n'.repeat(41) }] },
    { revision: current.revision, actions: Array.from({ length: 101 }, () => ({ text: 'a' })) },
  ]
  for (const body of cases) {
    const [status, answer] = await post(body)
    assert.equal(status, 400, JSON.stringify(body).slice(0, 60))
    assert.equal(answer.code, 'invalid')
  }
  assert.equal(await readFile(file, 'utf8'), before)
})

test('duplicate or malformed ids are replaced', async () => {
  const [, current] = await get()
  const [status, body] = await post({ revision: current.revision, actions: [{ id: 'same', text: 'a' }, { id: 'same', text: 'b' }, { id: '../x', text: 'c' }] })
  assert.equal(status, 200)
  const ids = body.actions.map(a => a.id)
  assert.equal(ids[0], 'same')
  assert.equal(new Set(ids).size, 3)
  assert.ok(ids.every(id => /^[A-Za-z0-9_-]{1,64}$/.test(id)))
})

test('a hand-edited file is read, and a broken one is reported but never overwritten', async () => {
  await writeFile(file, JSON.stringify([{ text: '/cl-mp' }, { name: '填入', text: 'x', mode: 'insert' }]))
  const [status, body] = await get()
  assert.equal(status, 200)
  assert.deepEqual(body.actions.map(a => [a.text, a.mode]), [['/cl-mp', 'send'], ['x', 'insert']])

  await writeFile(file, '{ broken')
  const [bad, answer] = await get()
  assert.equal(bad, 400)
  assert.match(answer.message, /not valid JSON/)
  const [refused] = await post({ revision: 'whatever', actions: [{ text: 'a' }] })
  assert.equal(refused, 400)
  assert.equal(await readFile(file, 'utf8'), '{ broken')
})

test('a POST that is not JSON is refused before it is read', async () => {
  const response = await route.fetch(new Request(url(), { method: 'POST', body: JSON.stringify({ revision: 'x', actions: [] }), headers: { 'content-type': 'text/plain' } }))
  assert.equal(response.status, 415)
  assert.equal((await response.json()).code, 'unsupported')
})

test('a file saved with a byte-order mark is read', async () => {
  await writeFile(file, `\uFEFF${JSON.stringify({ version: 1, actions: [{ text: 'bom' }] })}`)
  const [status, body] = await get()
  assert.equal(status, 200)
  assert.equal(body.actions[0].text, 'bom')
})

test('a symlinked list is written through to its target and stays a link', async () => {
  const elsewhere = join(home, 'dotfiles-actions.json')
  await writeFile(elsewhere, JSON.stringify([{ text: 'linked' }]))
  await rm(file, { force: true })
  await symlink(elsewhere, file)
  const [, current] = await get()
  assert.equal(current.actions[0].text, 'linked')
  const [status] = await post({ revision: current.revision, actions: [{ text: 'saved through the link' }] })
  assert.equal(status, 200)
  assert.ok((await lstat(file)).isSymbolicLink(), 'the link is kept')
  assert.match(await readFile(elsewhere, 'utf8'), /saved through the link/)
  await rm(file, { force: true })
  await rm(elsewhere, { force: true })
})

test('saves leave no temporary files behind', async () => {
  await writeFile(file, '[]')
  const [, current] = await get()
  await Promise.all([1, 2, 3].map(n => post({ revision: current.revision, actions: [{ text: String(n) }] })))
  const names = await readdir(join(home, 'storages', 'quick-actions'))
  assert.deepEqual(names, ['actions.json'])
  const [, body] = await get()
  assert.equal(body.actions.length, 1, 'one save wins; the others see a conflict')
})
