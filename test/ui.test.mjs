// The real client.js in headless Chrome, driven with real key presses and clicks over the
// DevTools protocol: the menu, its keys, the manage dialog, closing, saving and discarding.
// Needs Google Chrome and test/shots/work/ (run test/shots/capture.sh once to fill it).
// Run: node --test test/ui.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFile, mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const work = join(here, 'shots', 'work')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

let chrome
let profile
let socket
let seq = 0
const pending = new Map()

async function available() {
  try {
    await stat(CHROME)
    await stat(join(work, 'react', 'umd', 'react.production.min.js'))
    return true
  } catch {
    return false
  }
}
const skip = !(await available()) && 'needs Google Chrome and test/shots/work (run test/shots/capture.sh once)'

function send(method, params = {}) {
  const id = ++seq
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    setTimeout(() => { if (pending.delete(id)) reject(new Error(`${method} timed out`)) }, 10_000)
  })
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function evaluate(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

/** Wait until `expression` is truthy in the page. */
async function until(expression, label = expression) {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return
    await sleep(30)
  }
  throw new Error(`timed out waiting for ${label}`)
}

const KEYS = {
  Escape: { code: 'Escape', keyCode: 27 },
  Enter: { code: 'Enter', keyCode: 13 },
  Tab: { code: 'Tab', keyCode: 9 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  End: { code: 'End', keyCode: 35 },
}
async function press(key, modifiers = 0) {
  const known = KEYS[key] ?? { code: /^\d$/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0) }
  const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined
  const base = { key, code: known.code, windowsVirtualKeyCode: known.keyCode, modifiers }
  await send('Input.dispatchKeyEvent', { type: text && !modifiers ? 'keyDown' : 'rawKeyDown', ...base, ...(text && !modifiers ? { text } : {}) })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  await sleep(60)
}

/** A real mouse click at the centre of the first element matching `selector`, scrolled into view as a user would. */
async function click(selector) {
  const box = await evaluate(`(() => {
    const n = document.querySelector(${JSON.stringify(selector)})
    if (!n) return null
    n.scrollIntoView({ block: 'nearest' })
    const r = n.getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    const hit = document.elementFromPoint(x, y)
    return { x, y, reachable: hit !== null && (hit === n || n.contains(hit)) }
  })()`)
  assert.ok(box, `nothing matches ${selector}`)
  assert.ok(box.reachable, `${selector} is covered or outside the window`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1 })
  }
  await sleep(80)
}
async function typeText(text) {
  await send('Input.insertText', { text })
  await sleep(60)
}

const exists = selector => `!!document.querySelector(${JSON.stringify(selector)})`
const calls = () => evaluate('JSON.stringify(window.__calls)').then(JSON.parse)
const activeRow = () => evaluate(`document.querySelector('.dsh-qa-item[data-active]')?.textContent ?? null`)
const focused = () => evaluate(`(() => { const a = document.activeElement; return a?.id || a?.className || a?.tagName })()`)

async function open(scenario = 'manage', theme) {
  await send('Page.navigate', { url: `file://${work}/harness.html?s=${scenario}&lang=zh${theme === undefined ? '' : `&theme=${theme}`}` })
  await until(exists('.dsh-qa-btn'), 'the button')
}

before(async () => {
  if (skip) return
  await copyFile(join(here, '..', 'client.js'), join(work, 'client.js'))
  await copyFile(join(here, 'shots', 'harness.html'), join(work, 'harness.html'))
  await copyFile(join(here, 'shots', 'scenarios.js'), join(work, 'scenarios.js'))
  profile = await mkdtemp(join(tmpdir(), 'dqa-ui-'))
  chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--allow-file-access-from-files', '--remote-debugging-port=0', '--window-size=1000,720', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] })
  const endpoint = await new Promise((resolve, reject) => {
    let log = ''
    chrome.stderr.on('data', (chunk) => {
      log += chunk
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(log)
      if (match) resolve(match[1])
    })
    chrome.on('exit', code => reject(new Error(`Chrome exited (${String(code)})`)))
    setTimeout(() => reject(new Error('Chrome did not start')), 15_000)
  })
  const targets = await (await fetch(endpoint.replace(/^ws/, 'http').replace(/\/devtools\/browser\/.*$/, '/json'))).json()
  socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data)
    const waiter = pending.get(message.id)
    if (waiter === undefined) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  }
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  await send('Page.enable')
  await send('Runtime.enable')
})

after(async () => {
  socket?.close()
  if (chrome && chrome.exitCode === null) {
    const exited = new Promise(resolve => chrome.once('exit', resolve))
    chrome.kill()
    await Promise.race([exited, sleep(5000)])
  }
  if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

/** Scenario pages run their own clicks after load; these tests start from a plain page. */
async function fresh() {
  await open('plain')
}

test('the menu opens from the button and every row fits inside it', { skip }, async () => {
  await fresh()
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await until(`getComputedStyle(document.querySelector('.dsh-qa-menu')).opacity === '1'`, 'menu placed')
  const overflow = await evaluate(`(() => {
    const menu = document.querySelector('.dsh-qa-menu').getBoundingClientRect()
    const bad = []
    for (const n of document.querySelectorAll('.dsh-qa-menu *')) {
      const r = n.getBoundingClientRect()
      if (r.width === 0) continue
      if (r.left < menu.left - 0.5 || r.right > menu.right + 0.5) bad.push(n.className || n.tagName)
    }
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight
    if (menu.left < 0 || menu.right > vw || menu.top < 0 || menu.bottom > vh) bad.push('menu outside window')
    return bad
  })()`)
  assert.deepEqual(overflow, [])
  assert.equal(await activeRow(), null, 'opened with the pointer, no row is highlighted yet')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-item').getAttribute('aria-keyshortcuts')`), '1')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-menu-list').getAttribute('role')`), 'presentation')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-item').getAttribute('title')`), /继续/)
})

test('arrow keys move the highlight, Return runs it, and focus stays in the editor', { skip }, async () => {
  await fresh()
  await click('#editor')
  await typeText('只处理 live 仓库')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('ArrowDown')
  assert.match(await activeRow(), /继续/)
  await press('ArrowDown')
  assert.match(await activeRow(), /检查改动/)
  await press('ArrowUp')
  await press('ArrowUp')
  assert.match(await activeRow(), /管理快捷操作/, 'up from the first row wraps to the last')
  await press('ArrowDown')
  await press('Enter')
  await until(`!document.querySelector('.dsh-qa-menu')`, 'menu closed')
  const log = await calls()
  assert.deepEqual(log.at(-1), ['submit', '继续\n\n只处理 live 仓库'], 'the typed text goes after the action')
  assert.equal(await focused(), 'editor')
  await until(exists('.dsh-qa-notice[data-level=info]'), 'the send feedback')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-notice').textContent`), /已触发发送「继续」/)
})

test('number keys pick a row; an Insert action only fills the composer', { skip }, async () => {
  await fresh()
  await click('#editor')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('3')
  await until(`!document.querySelector('.dsh-qa-menu')`, 'menu closed')
  const log = await calls()
  assert.equal(log.at(-1)[0], 'setDraft')
  assert.match(log.at(-1)[1], /补单测|单元测试/)
  assert.ok(!log.some(c => c[0] === 'submit'), 'Insert never submits')
  assert.match(await evaluate(`document.getElementById('editor').textContent`), /单元测试/)
  await until(exists('.dsh-qa-notice[data-level=info]'), 'the insert feedback')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-notice').textContent`), /已填入「补单测」/)
})

test('Escape and an outside click close the menu without running anything', { skip }, async () => {
  await fresh()
  await click('#editor')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('Escape')
  await until(`!document.querySelector('.dsh-qa-menu')`, 'closed by Escape')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await click('.chat')
  await until(`!document.querySelector('.dsh-qa-menu')`, 'closed by an outside click')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await click('.dsh-qa-btn')
  await until(`!document.querySelector('.dsh-qa-menu')`, 'closed by the button again')
  assert.deepEqual(await calls(), [])
})

test('a busy composer refuses and says why', { skip }, async () => {
  await fresh()
  await evaluate(`window.__setPhase('sending')`)
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('1')
  await until(exists('.dsh-qa-notice'), 'the notice')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-notice').textContent`), /还在提交/)
  assert.deepEqual(await calls(), [])
})

test('a resting pointer never turns typing into a sent message', { skip }, async () => {
  await fresh()
  await click('#editor')
  await typeText('abc')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  const box = await evaluate(`(() => { const r = document.querySelectorAll('.dsh-qa-item')[0].getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 } })()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y })
  await sleep(60)
  assert.match(await activeRow(), /继续/, 'the pointer highlights the row')
  await press(' ')
  assert.deepEqual(await calls(), [], 'Space under a resting pointer runs nothing')
  assert.equal(await evaluate(exists('.dsh-qa-menu')), false, 'typing closes the menu')
})

test('Shift+Return and other typing go to the editor; a held Return runs once', { skip }, async () => {
  await fresh()
  await click('#editor')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('Enter', 8) // Shift
  assert.deepEqual(await calls(), [])
  assert.equal(await evaluate(exists('.dsh-qa-menu')), false, 'Shift+Return closes the menu and stays a new line')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('x')
  assert.equal(await evaluate(exists('.dsh-qa-menu')), false, 'a letter closes the menu')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await press('ArrowDown')
  const base = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: '\r', autoRepeat: true })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  await sleep(80)
  assert.deepEqual(await calls(), [], 'a repeated Return runs nothing')
})

test('keys pressed while focus is outside this composer are left alone', { skip }, async () => {
  await fresh()
  await click('#editor')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await evaluate(`(() => { const i = document.createElement('input'); i.id = 'other'; document.body.append(i); i.focus() })()`)
  await sleep(60)
  assert.equal(await evaluate(exists('.dsh-qa-menu')), false, 'focus leaving the composer closes the menu')
  await press('1')
  assert.deepEqual(await calls(), [])
  assert.equal(await evaluate(`document.getElementById('other').value`), '1', 'the other field got the key')
})

test('keys pressed in another control of the same composer are left alone', { skip }, async () => {
  await fresh()
  await click('#editor')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await evaluate(`document.getElementById('perm').focus()`)
  await until(`!document.querySelector('.dsh-qa-menu')`, 'focus in the toolbar closes the menu')
  await press('1')
  assert.deepEqual(await calls(), [])
})

test('a save waits for an older read, so the stale response cannot overwrite it', { skip }, async () => {
  await fresh()
  await sleep(100)
  await evaluate(`window.__delayNextLoad(500)`)
  await openManage()
  await click('.dsh-qa-input')
  await typeText('!')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the queued save finishes')
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-item-name')?.textContent ?? null`), '继续!')
})

test('a hung save times out, shows the error, and the next save succeeds', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-input')
  await typeText('!')
  await evaluate(`window.__dshQuickActionsTimeoutMs = 80; window.__hangNextSave()`)
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(exists('.dsh-qa-foot-note[data-level=error]'), 'the timeout error')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-foot-note').textContent`), /超时|timed out/i)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-dialog').getAttribute('aria-busy') === 'true'`), false, 'the dialog is no longer busy')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-input').disabled`), false, 'the form is editable again')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-foot .dsh-qa-act[data-variant=primary]').disabled`), false, 'Save is available again')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the next save succeeds')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions[0].name)`)
  assert.equal(saved, '继续!')
})

test('a hung read times out and the save queued behind it still runs', { skip }, async () => {
  await fresh()
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-item'), 'the first load finishes')
  await sleep(150)
  await evaluate(`window.__dshQuickActionsTimeoutMs = 500; window.__hangNextLoad()`)
  await click('.dsh-qa-menu-foot .dsh-qa-item')
  await until(exists('.dsh-qa-dialog .dsh-qa-card'), 'the dialog with its rows')
  await until(exists('.dsh-qa-body .dsh-qa-state[data-level=error]'), 'the read timeout error')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-body .dsh-qa-state[data-level=error]').textContent`), /超时|timed out/i)
  await click('.dsh-qa-input')
  await typeText('!')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the queued save runs')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions[0].name)`)
  assert.equal(saved, '继续!')
})

test('a save over a list changed elsewhere is refused once, then replaces it', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-input')
  await typeText('!')
  await evaluate(`window.__changeElsewhere([{ id: 'x', name: '别处', text: 'elsewhere', mode: 'send' }])`)
  // Another composer reading the list must not make the stale rows look current.
  await evaluate(`fetch('api/local-quick-actions/actions')`)
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`/别处改过/.test(document.querySelector('.dsh-qa-foot-note')?.textContent ?? '')`, 'the conflict notice')
  assert.ok(await evaluate(exists('.dsh-qa-dialog')), 'the dialog stays open')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the second save goes through')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions[0].name)`)
  assert.equal(saved, '继续!')
})

async function openManage() {
  await click('.dsh-qa-btn')
  await until(exists('.dsh-qa-menu'))
  await click('.dsh-qa-menu-foot .dsh-qa-item')
  await until(exists('.dsh-qa-dialog .dsh-qa-card'), 'the dialog with its rows')
}

test('× closes an unchanged dialog at once', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-close')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'dialog closed by ×')
})

test('× and Escape on a changed dialog ask first; Keep editing keeps the changes', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-input')
  await typeText('!')
  await click('.dsh-qa-close')
  await until(`document.querySelectorAll('.dsh-qa-dialog').length === 2`, 'the discard question')
  assert.match(await evaluate(`document.querySelectorAll('.dsh-qa-dialog')[1].textContent`), /放弃未保存的修改/)
  await click('.dsh-qa-modal[data-level=top] .dsh-qa-act:not([data-variant])')
  await until(`document.querySelectorAll('.dsh-qa-dialog').length === 1`, 'back to the editor')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-input').value`), /!$/, 'the change is still there')
  await press('Escape')
  await until(`document.querySelectorAll('.dsh-qa-dialog').length === 2`, 'Escape asks too')
  await press('Escape')
  await until(`document.querySelectorAll('.dsh-qa-dialog').length === 1`, 'Escape on the question keeps editing')
  await click('.dsh-qa-foot .dsh-qa-act:not([data-variant])')
  await until(`document.querySelectorAll('.dsh-qa-dialog').length === 2`, 'Cancel asks too')
  await click('.dsh-qa-modal[data-level=top] .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'Discard closes everything')
  assert.equal(await focused(), 'editor', 'the keyboard goes back to the composer')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions[0].name)`)
  assert.equal(saved, '继续', 'the discarded change was not saved')
})

test('add, reorder, delete and save; ⌘↵ saves too', { skip }, async () => {
  await fresh()
  await openManage()
  const before = await evaluate(`document.querySelectorAll('.dsh-qa-card').length`)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-foot .dsh-qa-act[data-variant=primary]').disabled`), true, 'Save waits for a change')
  await click('.dsh-qa-add')
  await until(`document.querySelectorAll('.dsh-qa-card').length === ${String(before + 1)}`, 'a new row')
  assert.equal(await evaluate(`document.activeElement === document.querySelectorAll('.dsh-qa-input')[${String(before)}]`), true, 'the new name field has focus')
  await typeText('新的')
  await click(`.dsh-qa-card:nth-of-type(${String(before + 1)}) .dsh-qa-textarea`)
  await typeText('/new-command')
  await evaluate(`document.querySelectorAll('.dsh-qa-card')[0].querySelector('[data-move=down]').click()`)
  await sleep(80)
  assert.match(await evaluate(`document.querySelectorAll('.dsh-qa-input')[1].value`), /继续/, 'the first row moved down')
  await evaluate(`document.querySelectorAll('.dsh-qa-card')[0].querySelector('[data-danger]').click()`)
  await sleep(80)
  assert.equal(await evaluate(`document.querySelectorAll('.dsh-qa-card').length`), before)
  await press('Enter', 4) // ⌘ on macOS (meta modifier)
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'saved with ⌘↵')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions.map(a => a.name + '|' + a.text + '|' + a.mode))`)
  assert.equal(saved.at(-1), '新的|/new-command|send')
  assert.equal(saved[0].split('|')[0], '继续')
})

test('saving with a name but no content points at the empty field', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-add')
  await typeText('没内容')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(exists('.dsh-qa-card[data-invalid]'), 'the row is marked')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-foot-note').textContent`), /还没填内容/)
  assert.equal(await evaluate(`document.activeElement.classList.contains('dsh-qa-textarea')`), true, 'focus moves to the empty content')
  assert.ok(await evaluate(exists('.dsh-qa-dialog')), 'nothing was saved')
})

test('delete can be undone before saving', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-card [data-danger]')
  await until(`document.querySelectorAll('.dsh-qa-card').length === 3`, 'the row is removed')
  await until(exists('.dsh-qa-state[data-level=info]'), 'the undo notice')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-state[data-level=info]').textContent`), /已删除「继续」/)
  await click('.dsh-qa-state[data-level=info] [data-undo]')
  await until(`document.querySelectorAll('.dsh-qa-card').length === 4`, 'the row is restored')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-input').value`), '继续')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-foot .dsh-qa-act[data-variant=primary]').disabled`), true, 'the restored list is unchanged')
})

test('saving disables the form until the save settles', { skip }, async () => {
  await fresh()
  await openManage()
  await click('.dsh-qa-input')
  await typeText('!')
  await evaluate(`window.__delayNextSave(700)`)
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`document.querySelector('.dsh-qa-dialog')?.getAttribute('aria-busy') === 'true'`, 'the dialog is busy')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-input').disabled`), true)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-textarea').disabled`), true)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-seg-tab').disabled`), true)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-add').disabled`), true)
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-close').disabled`), true)
  await click('.dsh-qa-input')
  await typeText('x')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-input').value`), '继续!', 'no edit lands while saving')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the delayed save finishes')
})

test('the add button stops at 100 actions', { skip }, async () => {
  await open('many')
  await openManage()
  await until(`document.querySelectorAll('.dsh-qa-card').length === 100`, 'all 100 rows')
  assert.equal(await evaluate(`document.querySelector('.dsh-qa-add').disabled`), true)
  assert.match(await evaluate(`document.querySelector('.dsh-qa-add').title`), /最多 100 条/)
})

test('undo at the 100-action limit is refused instead of making 101', { skip }, async () => {
  await open('many')
  await openManage()
  await until(`document.querySelectorAll('.dsh-qa-card').length === 100`, 'all 100 rows')
  await click('.dsh-qa-card [data-danger]')
  await until(`document.querySelectorAll('.dsh-qa-card').length === 99`, 'the row is removed')
  await click('.dsh-qa-add')
  await until(`document.querySelectorAll('.dsh-qa-card').length === 100`, 'the new row')
  await typeText('新增')
  await evaluate(`document.querySelectorAll('.dsh-qa-card')[99].querySelector('.dsh-qa-textarea').focus()`)
  await typeText('新增内容')
  await click('.dsh-qa-state[data-level=info] [data-undo]')
  await until(exists('.dsh-qa-foot-note[data-level=error]'), 'the limit notice')
  assert.match(await evaluate(`document.querySelector('.dsh-qa-foot-note').textContent`), /最多 100 条/)
  assert.equal(await evaluate(`document.querySelectorAll('.dsh-qa-card').length`), 100, 'no 101st row appears')
  await click('.dsh-qa-foot .dsh-qa-act[data-variant=primary]')
  await until(`!document.querySelector('.dsh-qa-dialog')`, 'the 100-action save succeeds')
  const saved = await evaluate(`fetch('api/local-quick-actions/actions').then(r => r.json()).then(b => b.actions.length)`)
  assert.equal(saved, 100, 'exactly 100 actions were saved')
})

test('the success feedback uses the active theme colour', { skip }, async () => {
  const feedback = async (theme) => {
    await open('plain', theme)
    await click('#editor')
    await click('.dsh-qa-btn')
    await until(exists('.dsh-qa-menu'))
    await press('1')
    await until(exists('.dsh-qa-notice[data-level=info]'), `${theme} feedback`)
    return evaluate(`(() => {
      const notice = document.querySelector('.dsh-qa-notice')
      const probe = document.createElement('span')
      probe.style.color = 'var(--dsw-alias-state-success-primary)'
      document.body.append(probe)
      const token = getComputedStyle(probe).color
      probe.remove()
      return { color: getComputedStyle(notice.querySelector('svg')).color, token, background: getComputedStyle(notice).backgroundColor }
    })()`)
  }
  const light = await feedback('light')
  const dark = await feedback('dark')
  assert.equal(light.color, light.token, 'the light feedback uses the success token')
  assert.equal(dark.color, dark.token, 'the dark feedback uses the success token')
  assert.notEqual(light.background, dark.background, 'the surrounding notice follows the active theme')
})

test('the dialog fits a short, narrow window and its footer stays reachable', { skip }, async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 520, height: 460, deviceScaleFactor: 1, mobile: false })
  try {
    await fresh()
    await openManage()
    const box = await evaluate(`(() => {
      const d = document.querySelector('.dsh-qa-dialog').getBoundingClientRect()
      const f = document.querySelector('.dsh-qa-foot').getBoundingClientRect()
      const x = document.querySelector('.dsh-qa-close').getBoundingClientRect()
      const wide = [...document.querySelectorAll('.dsh-qa-dialog *')].filter(n => { const r = n.getBoundingClientRect(); return r.width > 0 && (r.right > d.right + 0.5 || r.left < d.left - 0.5) }).map(n => n.className)
      return { d: [d.top, d.bottom, d.left, d.right], f: f.bottom, x: x.top, vw: innerWidth, vh: innerHeight, wide }
    })()`)
    assert.ok(box.d[0] >= 0 && box.d[1] <= box.vh && box.d[2] >= 0 && box.d[3] <= box.vw, `dialog inside the window: ${JSON.stringify(box)}`)
    assert.ok(box.f <= box.vh, 'footer visible')
    assert.ok(box.x >= 48, 'the close button is below the title-bar strip')
    assert.deepEqual(box.wide, [])
    await click('.dsh-qa-close')
    await until(`!document.querySelector('.dsh-qa-dialog')`, '× works in a small window')
  } finally {
    await send('Emulation.clearDeviceMetricsOverride')
  }
})
