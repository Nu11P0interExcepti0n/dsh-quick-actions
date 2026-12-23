// Sample data for the screenshots: the list the Host route would return, and what to open.
const DEFAULTS = {
  zh: [
    { id: 'a', name: '继续', text: '继续', mode: 'send' },
    { id: 'b', name: '检查改动', text: '检查这次的全部改动，找出 bug、遗漏的情况和可以简化的地方', mode: 'send' },
    { id: 'c', name: '补单测', text: '给刚才改动的代码补单元测试，覆盖边界条件和错误分支', mode: 'insert' },
    { id: 'd', name: '总结改动', text: '总结这次改动：改了什么、为什么改、影响范围和需要注意的风险', mode: 'send' },
    { id: 'e', name: '代码评审', text: '/review', mode: 'send' },
    { id: 'f', name: '合并并推送', text: '/merge-push', mode: 'send' },
    { id: 'g', name: '', text: '用中文回答，先给结论，再说理由', mode: 'insert' },
  ],
  en: [
    { id: 'a', name: 'Continue', text: 'Continue', mode: 'send' },
    { id: 'b', name: 'Check changes', text: 'Check all changes so far for bugs, missed cases and things to simplify', mode: 'send' },
    { id: 'c', name: 'Add tests', text: 'Add unit tests for the code just changed, covering edge cases and error paths', mode: 'insert' },
    { id: 'd', name: 'Summarize', text: 'Summarize this change: what, why, its reach, and the risks to watch', mode: 'send' },
    { id: 'e', name: 'Review', text: '/review', mode: 'send' },
    { id: 'f', name: 'Merge and push', text: '/merge-push', mode: 'send' },
    { id: 'g', name: '', text: 'Answer with the conclusion first, then the reasons', mode: 'insert' },
  ],
}

const CHAT = {
  zh: ['>帮我看下登录接口偶发 500 的原因', '已定位：连接池在重试时没有释放连接，并发高时耗尽。改动范围是 pool.go 和 retry.go 两个文件。'],
  en: ['>Why does the login API return a 500 now and then?', 'Found it: the pool does not release a connection on retry, so it runs out under load. The fix touches pool.go and retry.go.'],
}

const press = (doc, selector) => doc.querySelector(selector)?.click()
const hoverRow = (doc, index) => {
  const row = doc.querySelectorAll('.dsh-qa-item')[index]
  row?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
}
const openManage = (doc) => {
  press(doc, '.dsh-qa-btn')
  setTimeout(() => press(doc, '.dsh-qa-menu-foot .dsh-qa-item'), 120)
}

// The list a new installation starts with (index.js DEFAULT_ACTIONS); test/ui.test.mjs uses it.
const STARTER = {
  zh: [
    { id: 's1', name: '继续', text: '继续', mode: 'send' },
    { id: 's2', name: '检查改动', text: '检查这次的全部改动，找出 bug、遗漏的情况和可以简化的地方', mode: 'send' },
    { id: 's3', name: '补单测', text: '给刚才改动的代码补单元测试，覆盖边界条件和错误分支', mode: 'insert' },
    { id: 's4', name: '总结改动', text: '总结这次改动：改了什么、为什么改、影响范围和需要注意的风险', mode: 'send' },
  ],
}
STARTER.en = STARTER.zh

const MANY = {
  zh: Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, name: `操作 ${i + 1}`, text: `第 ${i + 1} 条快捷操作`, mode: 'send' })),
  en: Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, name: `Action ${i + 1}`, text: `Quick action ${i + 1}`, mode: 'send' })),
}

const SCENARIOS = {
  plain: { actions: STARTER, chat: CHAT },
  many: { actions: MANY, chat: CHAT },
  menu: { actions: DEFAULTS, chat: CHAT, draft: { zh: '重点看 retry.go', en: 'focus on retry.go' }, after: (doc) => {
    press(doc, '.dsh-qa-btn')
    setTimeout(() => hoverRow(doc, 1), 120)
  } },
  manage: { actions: DEFAULTS, chat: CHAT, after: openManage },
  empty: { actions: { zh: [], en: [] }, chat: CHAT, after: openManage },
  discard: { actions: DEFAULTS, chat: CHAT, after: (doc) => {
    openManage(doc)
    setTimeout(() => {
      const name = doc.querySelector('.dsh-qa-input')
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      set.call(name, `${name.value} 2`)
      name.dispatchEvent(new Event('input', { bubbles: true }))
      setTimeout(() => press(doc, '.dsh-qa-close'), 80)
    }, 300)
  } },
  narrow: { width: 560, height: 640, actions: DEFAULTS, chat: CHAT, after: openManage },
}
