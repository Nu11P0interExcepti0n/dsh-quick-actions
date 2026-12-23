window.__ModuleLoader__.load({
  id: '@local/dsh-quick-actions',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } = React

    const NS = 'local-quick-actions'
    const ROUTE = 'api/local-quick-actions/actions'
    const MAX_ACTIONS = 100
    const MAX_NAME = 40
    const MAX_TEXT = 8000
    const MAC = /Mac|iPhone|iPad/u.test(navigator.platform || navigator.userAgent)
    const SAVE_KEYS = MAC ? '⌘↵' : 'Ctrl+Enter'
    // A dead Host connection must not leave the shared load/save queue waiting forever. Keep the
    // window below Desktop's 10-second update drain window so an update never waits on this request.
    const REQUEST_TIMEOUT_MS = 8000
    const requestTimeoutMs = () => {
      const injected = Number(globalThis.__dshQuickActionsTimeoutMs)
      return Number.isFinite(injected) && injected > 0 ? injected : REQUEST_TIMEOUT_MS
    }

    const zh = {
      label: '快捷操作',
      tooltipHint: '一键发送或填入常用指令',
      menuTitle: '快捷操作',
      loading: '正在读取…',
      empty: '还没有快捷操作',
      loadFailed: '读取失败：{message}',
      busy: '上一条消息还在提交，稍后再试',
      claimed: '输入框里已有一条指令，先发送或删掉它',
      blocked: '输入框现在不能输入，处理好上面的提示再试',
      manage: '管理快捷操作…',
      tagInsert: '填入',
      insertFailed: '没能写入输入框，请再试一次',
      inserted: '已填入「{name}」',
      sent: '已触发发送「{name}」',
      deleted: '已删除「{name}」',
      untitled: '空白快捷操作',
      undo: '撤销',
      limitReached: '最多 100 条快捷操作',
      timeout: '请求超时，请再试一次',
      dialogTitle: '管理快捷操作',
      dialogHint: '「发送」点了直接发出，输入框里已有的文字和附件会一起发；「填入」只放进输入框，改好再发。菜单里按 1–9 直接选前 9 个。',
      namePlaceholder: '名称',
      textPlaceholder: '要发送或填入的内容：一段提示词，或 /review 这样的指令',
      nameLabel: '第 {n} 个的名称',
      textLabel: '第 {n} 个的内容',
      modeLabel: '点击后',
      modeSend: '发送',
      modeInsert: '填入',
      moveUp: '上移',
      moveDown: '下移',
      remove: '删除',
      add: '添加快捷操作',
      emptyTitle: '还没有快捷操作',
      emptyHint: '把常用的提示词或斜杠指令存在这里，之后在输入框旁一键使用。',
      needText: '第 {n} 个快捷操作还没填内容',
      conflict: '列表在别处改过（另一个窗口，或直接改了文件）。再点一次「保存」会用这里的内容覆盖。',
      saveFailed: '保存失败：{message}',
      shared: '所有窗口共用 · ',
      retry: '重试',
      cancel: '取消',
      save: '保存',
      saveTitle: '保存（{keys}）',
      saving: '正在保存…',
      close: '关闭',
      discardTitle: '放弃未保存的修改？',
      discardHint: '关闭后，这次的修改不会保存。',
      keepEditing: '继续编辑',
      discard: '放弃修改',
    }
    const en = {
      label: 'Quick actions',
      tooltipHint: 'Send or insert a saved prompt in one click',
      menuTitle: 'Quick actions',
      loading: 'Loading…',
      empty: 'No quick actions yet',
      loadFailed: 'Could not read quick actions: {message}',
      busy: 'The previous message is still being sent. Try again in a moment.',
      claimed: 'The composer already holds a command. Send or remove it first.',
      blocked: 'The composer is not taking input right now. Resolve the notice above it and try again.',
      manage: 'Manage quick actions…',
      tagInsert: 'Insert',
      insertFailed: 'Could not write to the composer. Try again.',
      inserted: 'Inserted “{name}”',
      sent: 'Send triggered for “{name}”',
      deleted: 'Deleted “{name}”',
      untitled: 'Empty quick action',
      undo: 'Undo',
      limitReached: 'At most 100 quick actions',
      timeout: 'The request timed out. Try again.',
      dialogTitle: 'Manage quick actions',
      dialogHint: 'Send posts it at once, together with any text and attachments already in the composer. Insert only puts it in the composer for you to edit and send. In the menu, press 1–9 to pick one of the first nine.',
      namePlaceholder: 'Name',
      textPlaceholder: 'What to send or insert: a prompt, or a command such as /review',
      nameLabel: 'Name of action {n}',
      textLabel: 'Content of action {n}',
      modeLabel: 'On click',
      modeSend: 'Send',
      modeInsert: 'Insert',
      moveUp: 'Move up',
      moveDown: 'Move down',
      remove: 'Delete',
      add: 'Add quick action',
      emptyTitle: 'No quick actions yet',
      emptyHint: 'Save prompts or slash commands you use often, then run them from the composer in one click.',
      needText: 'Quick action {n} has no content',
      conflict: 'The list was changed elsewhere (another window, or the file was edited). Save again to replace it with what you have here.',
      saveFailed: 'Could not save: {message}',
      shared: 'Shared by every window · ',
      retry: 'Retry',
      cancel: 'Cancel',
      save: 'Save',
      saveTitle: 'Save ({keys})',
      saving: 'Saving…',
      close: 'Close',
      discardTitle: 'Discard unsaved changes?',
      discardHint: 'Your changes will not be saved.',
      keepEditing: 'Keep editing',
      discard: 'Discard',
    }

    // The host has no global box-sizing reset, so every box of this plugin sets its own.
    const STYLES = `
.dsh-qa-btn,.dsh-qa-layer,.dsh-qa-layer *,.dsh-qa-layer *::before,.dsh-qa-layer *::after{box-sizing:border-box}
.dsh-qa-btn{display:inline-grid;place-items:center;flex:none;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:color 120ms ease,background-color 120ms ease}
.dsh-qa-btn[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-qa-btn:active{background:var(--dsw-alias-interactive-bg-active)}
@media (hover:hover){.dsh-qa-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}
.dsh-qa-btn:focus-visible,.dsh-qa-layer button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-qa-layer [data-quiet-focus]:focus-visible{outline:none}
.dsh-qa-layer{color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;text-align:left}
.dsh-qa-layer button,.dsh-qa-layer input,.dsh-qa-layer textarea{font:inherit;color:inherit;margin:0}

.dsh-qa-pop{position:fixed;z-index:1100;max-width:calc(100vw - 24px)}
.dsh-qa-menu{display:flex;flex-direction:column;width:min(340px,calc(100vw - 24px));padding:4px;border-radius:var(--dsw-radius-lg);background:var(--dsw-menu-surface-fill,var(--dsw-alias-bg-overlay));backdrop-filter:var(--dsw-menu-backdrop-filter);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);outline:none;animation:dsh-qa-fade .12s ease-out}
.dsh-qa-menu-head{flex:none;padding:5px 8px 3px;font-size:11px;line-height:16px;font-weight:500;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 82%,var(--dsw-alias-label-primary))}
.dsh-qa-menu-list{display:flex;flex-direction:column;min-height:0;max-height:420px;overflow-y:auto;overscroll-behavior:contain}
.dsh-qa-menu-foot{flex:none;display:flex;flex-direction:column;margin-top:3px;padding-top:3px;border-top:.5px solid var(--dsw-alias-border-l2)}
.dsh-qa-menu-note{padding:6px 8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.dsh-qa-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.dsh-qa-menu-note[data-level=error]{color:var(--dsw-alias-state-error-primary)}
.dsh-qa-item{display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:34px;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;text-align:left;cursor:pointer}
.dsh-qa-item[data-active]{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-qa-item[data-active]:active:not([aria-disabled=true]){background:var(--dsw-alias-interactive-bg-active)}
.dsh-qa-layer .dsh-qa-item:focus-visible{outline:none}
.dsh-qa-item[aria-disabled=true]{cursor:default}
.dsh-qa-item[aria-disabled=true]>*{opacity:.5}
.dsh-qa-item-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-menu-icon,var(--dsw-alias-label-secondary))}
.dsh-qa-item-name{flex:0 1 auto;min-width:0;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-qa-item-name[data-solo]{flex:1 1 0;max-width:none}
.dsh-qa-item-detail{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;font-size:12px;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 82%,var(--dsw-alias-label-primary))}
.dsh-qa-item-detail[data-command]{font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11.5px}
.dsh-qa-tag{flex:none;padding:0 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);font-size:11px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dsh-qa-key{display:inline-flex;flex:none;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 4px;border-radius:5px;box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);font-size:11px;line-height:16px;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 82%,var(--dsw-alias-label-primary))}

.dsh-qa-tip{display:flex;flex-direction:column;width:max-content;max-width:min(280px,calc(100vw - 24px));padding:3px 7px 4px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);color:var(--dsw-alias-tooltip-label);pointer-events:none;animation:dsh-qa-fade .15s ease-in-out}
.dsh-qa-tip small{font-size:11px;line-height:16px;opacity:.72}
.dsh-qa-notice{display:flex;align-items:flex-start;gap:8px;width:max-content;max-width:min(340px,calc(100vw - 24px));padding:10px 12px;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-overlay);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);animation:dsh-qa-fade .15s ease-in-out}
.dsh-qa-notice svg{flex:none;margin-top:3px;color:var(--dsw-alias-state-warn-primary)}
.dsh-qa-notice[data-level=error] svg{color:var(--dsw-alias-state-error-primary)}
.dsh-qa-notice[data-level=info] svg{color:var(--dsw-alias-state-success-primary)}

.dsh-qa-modal{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px 24px;font-size:14px;line-height:22px}
.dsh-qa-modal[data-level=top]{z-index:1001}
.dsh-qa-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;backdrop-filter:var(--dsw-mask-blur)}
.dsh-qa-mask::after{content:'';position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.32));animation:dsh-qa-fade var(--ds-transition-duration,.15s) var(--ds-ease-in-out,ease-in-out)}
.dsh-qa-modal[data-level=top] .dsh-qa-mask{backdrop-filter:none}
.dsh-qa-dialog{position:relative;z-index:1;display:flex;flex-direction:column;width:min(600px,100%);max-height:100%;min-height:0;overflow:hidden;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);outline:none;animation:dsh-qa-fade var(--ds-transition-duration,.15s) var(--ds-ease-in-out,ease-in-out)}
.dsh-qa-dialog[data-size=small]{width:min(380px,100%)}
.dsh-qa-head{flex:none;display:flex;align-items:flex-start;gap:12px;padding:22px 24px 14px}
.dsh-qa-head-text{flex:1;min-width:0}
.dsh-qa-title{margin:0;font-size:16px;line-height:24px;font-weight:500}
.dsh-qa-desc{margin:4px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsh-qa-close{flex:none;display:inline-grid;place-items:center;width:28px;height:28px;margin:-2px -6px 0 0;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-qa-close:disabled{opacity:.4;cursor:default}
@media (hover:hover){.dsh-qa-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}
.dsh-qa-body{flex:1 1 auto;display:flex;flex-direction:column;gap:10px;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 24px 16px}
.dsh-qa-card{flex:none;display:flex;flex-direction:column;gap:8px;padding:10px 12px 12px;border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);transition:box-shadow 120ms ease,background-color 120ms ease}
.dsh-qa-card:focus-within{background:var(--dsw-alias-bg-layer-1);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3,var(--dsw-alias-border-l2)),var(--dsw-elevation-soft,0 1px 3px rgba(0,0,0,.08))}
.dsh-qa-card[data-invalid]{box-shadow:inset 0 0 0 1px var(--dsw-alias-state-error-primary)}
.dsh-qa-card-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dsh-qa-num{flex:none;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:var(--dsw-radius-xs,6px);background:var(--dsw-alias-interactive-bg-hover);font-size:12px;line-height:16px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-qa-input,.dsh-qa-textarea{border:.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);outline:none;transition:border-color 120ms ease}
.dsh-qa-input{flex:1 1 140px;min-width:0;height:32px;padding:0 10px;font-size:14px;line-height:22px}
.dsh-qa-textarea{display:block;width:100%;min-height:36px;max-height:240px;padding:7px 10px;resize:none;overflow-y:auto;font-size:13px;line-height:20px}
.dsh-qa-input:disabled,.dsh-qa-textarea:disabled{opacity:.6;cursor:default}
.dsh-qa-textarea[data-command]{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:12.5px}
.dsh-qa-input::placeholder,.dsh-qa-textarea::placeholder{color:var(--dsw-alias-label-tertiary)}
.dsh-qa-input:focus,.dsh-qa-textarea:focus{border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}
.dsh-qa-textarea[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}
.dsh-qa-seg{position:relative;flex:none;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;padding:2px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover)}
.dsh-qa-seg-ind{position:absolute;top:2px;left:2px;width:calc((100% - 6px) / 2);height:calc(100% - 4px);border-radius:calc(var(--dsw-radius-sm,8px) - 2px);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-soft);transform:translateX(calc(var(--dsh-qa-seg-index) * (100% + 2px)));transition:transform 160ms ease;pointer-events:none}
.dsh-qa-seg-tab{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:26px;padding:0 10px;border:0;border-radius:calc(var(--dsw-radius-sm,8px) - 2px);background:transparent;font-size:12px;line-height:18px;font-weight:500;white-space:nowrap;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:color 120ms ease}
.dsh-qa-seg-tab[aria-checked=true]{color:var(--dsw-alias-label-primary)}
.dsh-qa-seg-tab:disabled{opacity:.5;cursor:default}
@media (hover:hover){.dsh-qa-seg-tab:hover{color:var(--dsw-alias-label-primary)}}
.dsh-qa-layer .dsh-qa-seg-tab:focus-visible{outline-offset:-2px}
.dsh-qa-tools{flex:none;display:inline-flex;align-items:center;gap:2px;margin-inline-start:auto}
.dsh-qa-icon{display:inline-grid;place-items:center;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-qa-icon:disabled{opacity:.3;cursor:default}
@media (hover:hover){.dsh-qa-icon:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.dsh-qa-icon[data-danger]:hover:not(:disabled){color:var(--dsw-alias-state-error-primary)}}
.dsh-qa-add{flex:none;display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:40px;border:1px dashed var(--dsw-alias-border-l3,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-md);background:transparent;font-size:13px;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
@media (hover:hover){.dsh-qa-add:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}
.dsh-qa-add:disabled{opacity:.5;cursor:default}
.dsh-qa-empty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:24px 12px 16px;text-align:center}
.dsh-qa-empty-icon{display:grid;place-items:center;width:40px;height:40px;margin-bottom:4px;border-radius:12px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
.dsh-qa-empty strong{font-size:14px;line-height:22px;font-weight:500}
.dsh-qa-empty span{max-width:400px;font-size:13px;line-height:20px;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 82%,var(--dsw-alias-label-primary));text-wrap:pretty}
.dsh-qa-state{display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--dsw-radius-md);font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsh-qa-state[data-level=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}
.dsh-qa-state[data-level=info]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-qa-state span{flex:1;min-width:0;overflow-wrap:anywhere}
.dsh-qa-foot{flex:none;display:flex;align-items:center;gap:8px;padding:14px 24px 20px;border-top:.5px solid var(--dsw-alias-border-l2)}
.dsh-qa-dialog[data-size=small] .dsh-qa-foot{justify-content:flex-end;padding:8px 24px 24px;border-top:none}
.dsh-qa-foot-note{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:18px;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 82%,var(--dsw-alias-label-primary))}
.dsh-qa-foot-note[data-level=error]{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;white-space:normal;overflow-wrap:anywhere;color:var(--dsw-alias-state-error-primary)}
.dsh-qa-path{display:inline-flex;min-width:0;max-width:100%;vertical-align:bottom}
.dsh-qa-path-dir{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-qa-path-file{flex:none;white-space:nowrap}
.dsh-qa-act{flex:none;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 14px;border:.5px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;font-size:14px;line-height:22px;cursor:pointer;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3,var(--dsw-alias-border-l2))}
.dsh-qa-act[data-variant=primary]{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);box-shadow:none}
.dsh-qa-act[data-variant=small]{height:28px;padding:0 10px;font-size:12px;line-height:18px;border-radius:var(--dsw-radius-sm)}
.dsh-qa-act:disabled{opacity:.4;cursor:default}
.dsh-qa-act:active:not(:disabled){filter:brightness(.94)}
@media (hover:hover){.dsh-qa-act:not([data-variant=primary]):hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dsh-qa-act[data-variant=primary]:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}
.dsh-qa-confirm-desc{margin:0;padding:0 24px 12px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary)}
.dsh-qa-title-row{display:flex;align-items:flex-start;gap:8px}
.dsh-qa-title-row svg{flex:none;margin-top:4px;color:var(--dsw-alias-state-warn-primary)}
:where(html[data-platform=darwin]) .dsh-qa-layer{-webkit-app-region:no-drag}
@keyframes dsh-qa-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.dsh-qa-menu,.dsh-qa-tip,.dsh-qa-notice,.dsh-qa-dialog,.dsh-qa-mask::after{animation:none}.dsh-qa-seg-ind,.dsh-qa-btn,.dsh-qa-card,.dsh-qa-input,.dsh-qa-textarea,.dsh-qa-add,.dsh-qa-seg-tab{transition:none}}
`

    const errorText = error => (error instanceof Error ? error.message : String(error))
    const timeoutFallback = 'The request timed out'
    let timeoutText = () => timeoutFallback
    const firstLine = text => text.split('\n').find(line => line.trim() !== '')?.trim() ?? ''
    const excerpt = (text, max = 40) => {
      const chars = [...text]
      return chars.length > max ? `${chars.slice(0, max).join('')}…` : text
    }
    const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]'

    /**
     * Portaled content still bubbles React events through the composer's component tree, where the
     * composer's own pointer, focus and key handlers would act on them. Every portal root stops them,
     * after running a handler of its own for the same event.
     */
    const ISOLATED_EVENTS = ['onClick', 'onDoubleClick', 'onMouseDown', 'onMouseUp', 'onPointerDown', 'onPointerUp', 'onTouchStart',
      'onKeyDown', 'onKeyUp', 'onFocus', 'onBlur', 'onInput', 'onChange', 'onBeforeInput', 'onPaste', 'onCopy', 'onCut',
      'onCompositionStart', 'onCompositionUpdate', 'onCompositionEnd', 'onContextMenu', 'onDragStart', 'onDragOver', 'onDrop', 'onWheel']
    const stop = (event) => { event.stopPropagation() }
    function isolated(props) {
      const out = { ...props }
      for (const name of ISOLATED_EVENTS) {
        const own = props[name]
        out[name] = typeof own === 'function' ? (event) => { own(event); event.stopPropagation() } : stop
      }
      return out
    }

    /**
     * One Host request with a bounded life. The abort stops the fetch, and the race also settles
     * the caller if a fetch implementation ignores the signal, so a dead connection cannot leave
     * the shared load/save queue waiting forever. The timer covers reading the body as well.
     */
    async function fetchWithTimeout(url, init = {}) {
      const controller = new AbortController()
      let timer
      const expired = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(timeoutText())
          error.name = 'TimeoutError'
          // Settle first: even if abort is unsupported, the queue must not stay blocked.
          reject(error)
          try { controller.abort(error) } catch { /* the caller is already released */ }
        }, requestTimeoutMs())
      })
      try {
        return await Promise.race([
          (async () => {
            const response = await fetch(url, { ...init, signal: controller.signal })
            const body = await response.json().catch(() => ({}))
            return { response, body }
          })(),
          expired,
        ])
      } finally {
        clearTimeout(timer)
      }
    }

    /** The saved list, shared by every composer on this page; the Host file is the source. */
    const store = {
      state: { status: 'idle', actions: [], revision: undefined, path: '', error: null },
      listeners: new Set(),
      pending: undefined,
      tail: Promise.resolve(),
      set(patch) {
        store.state = { ...store.state, ...patch }
        for (const listener of store.listeners) listener()
      },
      subscribe(listener) { store.listeners.add(listener); return () => { store.listeners.delete(listener) } },
      snapshot() { return store.state },
      accept(body) {
        store.set({ status: 'ready', actions: body.actions, revision: body.revision, path: body.path ?? store.state.path, error: null })
      },
      /** Loads and saves share one queue, so an older response cannot land after a newer save. */
      enqueue(task) {
        const run = store.tail.then(task, task)
        store.tail = run.catch(() => {})
        return run
      },
      /** Re-read the file; concurrent calls share one request. A failure keeps the last good list. */
      load() {
        if (store.pending !== undefined) return store.pending
        if (store.state.status !== 'ready') store.set({ status: 'loading', error: null })
        const run = store.enqueue(async () => {
          try {
            const { response, body } = await fetchWithTimeout(ROUTE, { cache: 'no-store' })
            if (response.ok && Array.isArray(body.actions)) store.accept(body)
            else store.set({ status: 'error', error: body.message ?? `HTTP ${String(response.status)}` })
          } catch (error) {
            store.set({ status: 'error', error: errorText(error) })
          }
        })
        store.pending = run
        const clear = () => { if (store.pending === run) store.pending = undefined }
        run.then(clear, clear)
        return store.pending
      },
      /**
       * @param revision - the revision the edited list was based on; the Host refuses a save over a newer one.
       * @returns {ok:true} | {ok:false, conflict:true} | {ok:false, message}
       */
      save(actions, revision) {
        return store.enqueue(async () => {
          const { response, body } = await fetchWithTimeout(ROUTE, {
            method: 'POST',
            cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ revision, actions }),
          })
          if (response.ok && Array.isArray(body.actions)) { store.accept(body); return { ok: true } }
          if (response.status === 409 && Array.isArray(body.actions)) { store.accept(body); return { ok: false, conflict: true } }
          return { ok: false, message: body.message ?? `HTTP ${String(response.status)}` }
        })
      },
    }

    /** 16-unit outline glyphs in the host's stroke style. */
    const GLYPHS = {
      bolt: ['M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z'],
      send: ['M13.8 2.2 7 9', 'M13.8 2.2 9.5 13.8 7 9 2.2 6.5l11.6-4.3Z'],
      insert: ['M2.5 13.5h11', 'M10.3 2.7l2 2-6.2 6.2H4.1v-2l6.2-6.2Z'],
      manage: ['M2.5 5h6.5M12 5h1.5M2.5 11H4M7 11h6.5', 'M10.5 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z', 'M5.5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z'],
      up: ['M4 10l4-4 4 4'],
      down: ['M4 6l4 4 4-4'],
      trash: ['M2.8 4.5h10.4', 'M6.2 4.5V3.2c0-.4.3-.7.7-.7h2.2c.4 0 .7.3.7.7v1.3', 'M4.2 4.5l.6 8.3c0 .4.4.7.8.7h4.8c.4 0 .8-.3.8-.7l.6-8.3', 'M6.8 7v4M9.2 7v4'],
      plus: ['M8 3.5v9M3.5 8h9'],
      check: ['M3.2 8.4 6.4 11.6 12.8 4.8'],
      close: ['M4 4l8 8M12 4l-8 8'],
      error: ['M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z', 'M8 5.2v3.4M8 10.8h.01'],
      warn: ['M7.1 2.9 1.9 12a1 1 0 0 0 .9 1.5h10.4a1 1 0 0 0 .9-1.5L8.9 2.9a1 1 0 0 0-1.8 0Z', 'M8 6.3v3M8 11.3h.01'],
    }
    function Glyph({ name, size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      }, (GLYPHS[name] ?? []).map((d, i) => h('path', { key: i, d })))
    }

    /** Space the desktop frame reserves at the top (traffic lights, title row), as the host's overlays keep it. */
    function topInset() {
      const root = document.documentElement
      const clearance = Number.parseFloat(getComputedStyle(root).getPropertyValue('--dsh-frame-top-clearance'))
      if (Number.isNaN(clearance)) return 12
      return Math.max(12, (root.hasAttribute('data-fullscreen') ? 0 : clearance) + 20)
    }

    /**
     * A body-portaled element beside `anchor`: above it when there is room, else below, kept inside
     * the window and out of the frame's top strip. Its height is capped to the space on its side.
     */
    function Popover({ anchor, align = 'start', gap = 6, nodeRef, className, children, ...rest }) {
      const ownRef = useRef(null)
      const ref = nodeRef ?? ownRef
      const [place, setPlace] = useState(null)
      useLayoutEffect(() => {
        const update = () => {
          const target = anchor.current
          const node = ref.current
          if (target === null || node === null) return
          const r = target.getBoundingClientRect()
          const vw = document.documentElement.clientWidth
          const vh = document.documentElement.clientHeight
          const width = node.offsetWidth
          const wanted = align === 'center' ? r.left + r.width / 2 - width / 2 : r.left
          const left = Math.round(Math.max(12, Math.min(wanted, vw - 12 - width)))
          const above = Math.floor(r.top - gap - topInset())
          const below = Math.floor(vh - 12 - r.bottom - gap)
          const next = above >= 200 || above >= below
            ? { left, bottom: Math.round(vh - r.top + gap), maxHeight: Math.max(60, above) }
            : { left, top: Math.round(r.bottom + gap), maxHeight: Math.max(60, below) }
          setPlace(prev => (prev !== null && prev.left === next.left && prev.top === next.top && prev.bottom === next.bottom && prev.maxHeight === next.maxHeight ? prev : next))
        }
        update()
        window.addEventListener('resize', update)
        window.addEventListener('scroll', update, true)
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : undefined
        if (ref.current !== null) observer?.observe(ref.current)
        return () => {
          window.removeEventListener('resize', update)
          window.removeEventListener('scroll', update, true)
          observer?.disconnect()
        }
      }, [anchor, align, gap, ref])
      const style = place === null
        // Measured before it is placed: invisible but still focusable and laid out.
        ? { left: 0, top: 0, opacity: 0, pointerEvents: 'none' }
        : {
            left: `${String(place.left)}px`,
            ...(place.top === undefined ? { bottom: `${String(place.bottom)}px` } : { top: `${String(place.top)}px` }),
            maxHeight: `${String(place.maxHeight)}px`,
          }
      return createPortal(h('div', isolated({ ref, className: `dsh-qa-layer dsh-qa-pop ${className}`, style, ...rest }), children), document.body)
    }

    /** Open modal layers, newest last; only the newest one answers Escape and keeps Tab inside. */
    const modalStack = []

    /**
     * Keyboard ownership and focus lifetime of one modal. Escape is taken on window capture, so the
     * composer's own Escape handling never sees it. On close, focus goes back where it was (or to
     * `restoreFocus`) unless the user already moved it somewhere else.
     */
    function useModalLayer(dialogRef, onEscape, restoreFocus) {
      const escape = useRef(onEscape)
      escape.current = onEscape
      const restore = useRef(restoreFocus)
      restore.current = restoreFocus
      useLayoutEffect(() => {
        const element = dialogRef.current
        if (element === null) return undefined
        const layer = { element }
        modalStack.push(layer)
        const previous = document.activeElement
        // An automatic entry focus shows no ring until the keyboard is used, as the host's modals do.
        const initial = element.querySelector('[data-autofocus]') ?? element
        if (initial !== element) initial.setAttribute('data-quiet-focus', '')
        const unquiet = () => { initial.removeAttribute('data-quiet-focus') }
        initial.addEventListener('blur', unquiet, { once: true })
        initial.focus({ preventScroll: true })
        const onKey = (event) => {
          if (modalStack[modalStack.length - 1] !== layer) return
          unquiet()
          if (event.isComposing || event.keyCode === 229) return
          if (event.key === 'Escape' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault()
            event.stopPropagation()
            if (!event.repeat) escape.current()
            return
          }
          if (event.key !== 'Tab' || event.metaKey || event.ctrlKey || event.altKey) return
          const items = [...element.querySelectorAll(FOCUSABLE)].filter(node => node.tabIndex >= 0 && node.getClientRects().length > 0)
          const active = document.activeElement
          if (items.length === 0) { event.preventDefault(); element.focus(); return }
          const first = items[0]
          const last = items[items.length - 1]
          if (!element.contains(active) || active === element) { event.preventDefault(); (event.shiftKey ? last : first).focus(); return }
          if (event.shiftKey && active === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
        }
        window.addEventListener('keydown', onKey, true)
        return () => {
          window.removeEventListener('keydown', onKey, true)
          initial.removeEventListener('blur', unquiet)
          unquiet()
          const index = modalStack.indexOf(layer)
          const above = index >= 0 ? modalStack.slice(index + 1) : []
          if (index >= 0) modalStack.splice(index, 1)
          const active = document.activeElement
          const owned = active === null || active === document.body || element.contains(active)
            || above.some(other => other.element.contains(active))
          if (!owned) return
          if (restore.current !== undefined) restore.current()
          else if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
        }
      }, [dialogRef])
    }

    /** One modal: a dimmed, blurred mask over the window (below the native title strip) and a centered card. */
    function Modal({ size, level, labelledBy, describedBy, onDismiss, onEscape, restoreFocus, onKeyDown, busy, children }) {
      const dialogRef = useRef(null)
      useModalLayer(dialogRef, onEscape, restoreFocus)
      return createPortal(h('div', isolated({ className: 'dsh-qa-layer dsh-qa-modal', 'data-level': level, role: 'presentation' }),
        h('div', { className: 'dsh-qa-mask', 'aria-hidden': true, onClick: onDismiss }),
        h('div', {
          ref: dialogRef, className: 'dsh-qa-dialog', 'data-size': size, role: 'dialog', 'aria-modal': true,
          'aria-labelledby': labelledBy, 'aria-describedby': describedBy, 'aria-busy': busy === true ? true : undefined,
          tabIndex: -1, onKeyDown,
        }, children)), document.body)
    }

    function DiscardDialog({ t, onKeep, onDiscard }) {
      const titleId = useId()
      const descId = useId()
      return h(Modal, { size: 'small', level: 'top', labelledBy: titleId, describedBy: descId, onDismiss: onKeep, onEscape: onKeep },
        h('div', { className: 'dsh-qa-head' },
          h('div', { className: 'dsh-qa-head-text' },
            h('div', { className: 'dsh-qa-title-row' }, h(Glyph, { name: 'warn', size: 16 }), h('h2', { id: titleId, className: 'dsh-qa-title' }, t('discardTitle'))))),
        h('p', { id: descId, className: 'dsh-qa-confirm-desc' }, t('discardHint')),
        h('div', { className: 'dsh-qa-foot' },
          h('button', { type: 'button', className: 'dsh-qa-act', 'data-autofocus': '', onClick: onKeep }, t('keepEditing')),
          h('button', { type: 'button', className: 'dsh-qa-act', 'data-variant': 'primary', onClick: onDiscard }, t('discard'))))
    }

    function ModeSwitch({ value, onChange, t, disabled = false }) {
      const index = value === 'insert' ? 1 : 0
      return h('div', { className: 'dsh-qa-seg', role: 'radiogroup', 'aria-label': t('modeLabel'), style: { '--dsh-qa-seg-index': index } },
        h('span', { className: 'dsh-qa-seg-ind', 'aria-hidden': true }),
        ['send', 'insert'].map(mode => h('button', {
          key: mode, type: 'button', role: 'radio', className: 'dsh-qa-seg-tab', 'data-mode': mode,
          'aria-checked': value === mode, tabIndex: value === mode ? 0 : -1, disabled,
          onClick: () => { onChange(mode) },
          onKeyDown: (event) => {
            if (disabled) return
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
            event.preventDefault()
            const next = mode === 'send' ? 'insert' : 'send'
            onChange(next)
            const sibling = event.currentTarget.parentElement?.querySelector(`[data-mode="${next}"]`)
            if (sibling instanceof HTMLElement) sibling.focus()
          },
        }, h(Glyph, { name: mode, size: 12 }), t(mode === 'send' ? 'modeSend' : 'modeInsert'))))
    }

    /** A textarea that grows with its content, up to the CSS max-height, then scrolls. */
    function AutoTextarea(props) {
      const ref = useRef(null)
      const fit = useCallback(() => {
        const node = ref.current
        if (node === null) return
        node.style.height = 'auto'
        node.style.height = `${String(Math.min(node.scrollHeight + 2, 240))}px`
      }, [])
      useLayoutEffect(() => { fit() }, [props.value, fit])
      // A narrower or wider dialog rewraps the text, so the height follows the width too.
      useEffect(() => {
        const node = ref.current
        if (node === null || typeof ResizeObserver !== 'function') return undefined
        let width = node.offsetWidth
        const observer = new ResizeObserver(() => {
          if (node.offsetWidth === width) return
          width = node.offsetWidth
          fit()
        })
        observer.observe(node)
        return () => { observer.disconnect() }
      }, [fit])
      return h('textarea', { ref, rows: 1, ...props })
    }

    /** A path whose folders shorten first, so the file name stays readable. */
    function PathLabel({ prefix, path }) {
      const cut = path.lastIndexOf('/')
      return h('span', { className: 'dsh-qa-path', title: path },
        h('span', { className: 'dsh-qa-path-dir' }, prefix + (cut >= 0 ? path.slice(0, cut + 1) : '')),
        h('span', { className: 'dsh-qa-path-file' }, cut >= 0 ? path.slice(cut + 1) : path))
    }

    let rowSeq = 0
    const toRow = action => ({
      key: typeof action.id === 'string' ? `id:${action.id}` : `new:${String(++rowSeq)}`,
      id: action.id,
      name: action.name ?? '',
      text: action.text ?? '',
      mode: action.mode === 'insert' ? 'insert' : 'send',
    })
    const comparable = rows => JSON.stringify(rows.map(row => [row.name.trim(), row.text.trim(), row.mode]))

    function ManageDialog({ t, onClose, restoreFocus }) {
      const data = useSyncExternalStore(store.subscribe, store.snapshot)
      const ready = data.status === 'ready'
      const [rows, setRows] = useState(() => (ready ? data.actions.map(toRow) : []))
      const [baseline, setBaseline] = useState(() => comparable(ready ? data.actions.map(toRow) : []))
      const [touched, setTouched] = useState(false)
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState(null)
      const [invalidKey, setInvalidKey] = useState(null)
      const [confirming, setConfirming] = useState(false)
      const [removed, setRemoved] = useState(null)
      const [focusTick, setFocusTick] = useState(0)
      // The list the rows were filled from; a later read (another composer, a reload) must not make
      // a save of these rows look current.
      const [baseRevision, setBaseRevision] = useState(() => (ready ? data.revision : undefined))
      const bodyRef = useRef(null)
      const focusTarget = useRef(null)
      const mounted = useRef(true)
      const titleId = useId()
      const descId = useId()
      useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
      useEffect(() => { void store.load() }, [])

      // A list that arrives after opening fills the rows, until the user starts editing them.
      useEffect(() => {
        if (touched || data.status !== 'ready') return
        const next = data.actions.map(toRow)
        setRows(next)
        setBaseline(comparable(next))
        setBaseRevision(data.revision)
      }, [data.revision, data.status, touched]) // eslint-disable-line react-hooks/exhaustive-deps

      const dirty = comparable(rows) !== baseline

      const requestFocus = (target) => {
        focusTarget.current = target
        setFocusTick(n => n + 1)
      }
      const edit = (change) => {
        if (saving) return
        setTouched(true)
        setError(null)
        setRows(change)
      }
      const update = (key, patch) => {
        edit(list => list.map(row => (row.key === key ? { ...row, ...patch } : row)))
        if (key === invalidKey && typeof patch.text === 'string' && patch.text.trim() !== '') setInvalidKey(null)
      }
      const move = (index, delta) => {
        const row = rows[index]
        const target = index + delta
        if (row === undefined || target < 0 || target >= rows.length) return
        edit((list) => {
          const next = [...list]
          const [moved] = next.splice(index, 1)
          next.splice(target, 0, moved)
          return next
        })
        requestFocus({ kind: 'move', key: row.key, dir: delta < 0 ? 'up' : 'down' })
      }
      const remove = (index) => {
        if (saving) return
        const row = rows[index]
        if (row === undefined) return
        if (row.key === invalidKey) setInvalidKey(null)
        setRemoved({ row, index })
        edit(list => list.filter((_, i) => i !== index))
        requestFocus({ kind: 'after-remove', index })
      }
      const undoRemove = () => {
        if (saving || removed === null) return
        // Restoring on top of a full list would make 101 rows, which the Host refuses to save.
        if (rows.length >= MAX_ACTIONS) {
          setError(t('limitReached'))
          return
        }
        const { row, index } = removed
        setRemoved(null)
        edit((list) => {
          const next = [...list]
          next.splice(Math.min(index, next.length), 0, row)
          return next
        })
        requestFocus({ kind: 'name', key: row.key })
      }
      const rowLabel = row => {
        const label = row.name.trim() || firstLine(row.text)
        return label === '' ? t('untitled') : excerpt(label)
      }
      const add = () => {
        if (saving || rows.length >= MAX_ACTIONS) return
        const row = toRow({ name: '', text: '', mode: 'send' })
        edit(list => [...list, row])
        requestFocus({ kind: 'name', key: row.key })
      }

      useEffect(() => {
        const target = focusTarget.current
        const body = bodyRef.current
        if (target === null || body === null) return
        focusTarget.current = null
        let node = null
        if (target.kind === 'name' || target.kind === 'text') {
          node = body.querySelector(`[data-${target.kind}-for="${CSS.escape(target.key)}"]`)
        } else if (target.kind === 'move') {
          const card = body.querySelector(`[data-card="${CSS.escape(target.key)}"]`)
          node = card?.querySelector(`[data-move="${target.dir}"]:not(:disabled)`) ?? card?.querySelector('[data-move]:not(:disabled)') ?? null
        } else {
          const names = body.querySelectorAll('[data-name-for]')
          node = names[Math.min(target.index, names.length - 1)] ?? body.querySelector('.dsh-qa-add')
        }
        if (node instanceof HTMLElement) {
          node.focus({ preventScroll: true })
          node.scrollIntoView({ block: 'nearest' })
        }
      }, [focusTick])

      const requestClose = useCallback(() => {
        if (saving) return
        if (dirty) setConfirming(true)
        else onClose()
      }, [dirty, saving, onClose])

      const save = useCallback(async () => {
        if (saving || !dirty) return
        const missing = rows.findIndex(row => row.text.trim() === '' && row.name.trim() !== '')
        if (missing >= 0) {
          setInvalidKey(rows[missing].key)
          setError(t('needText', { n: String(missing + 1) }))
          focusTarget.current = { kind: 'text', key: rows[missing].key }
          setFocusTick(n => n + 1)
          return
        }
        const actions = rows
          .filter(row => row.text.trim() !== '')
          .map(row => ({ ...(row.id === undefined ? {} : { id: row.id }), name: row.name.trim(), text: row.text.trim(), mode: row.mode }))
        setSaving(true)
        setError(null)
        try {
          const result = await store.save(actions, baseRevision)
          if (!mounted.current) return
          if (result.ok) { onClose(); return }
          // As the notice says, the next Save replaces what changed elsewhere.
          if (result.conflict) setBaseRevision(store.snapshot().revision)
          setError(result.conflict ? t('conflict') : t('saveFailed', { message: result.message }))
        } catch (failure) {
          if (mounted.current) setError(t('saveFailed', { message: errorText(failure) }))
        } finally {
          if (mounted.current) setSaving(false)
        }
      }, [rows, saving, dirty, baseRevision, onClose, t])

      const onKeyDown = (event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
          event.preventDefault()
          void save()
        }
      }

      const iconButton = (name, label, disabled, onClick, extra) => h('button', {
        type: 'button', className: 'dsh-qa-icon', 'aria-label': label, title: label, disabled, onClick, ...extra,
      }, h(Glyph, { name }))

      const retry = () => { void store.load() }
      const loadError = rows.length > 0 && data.status === 'error'
        ? h('div', { className: 'dsh-qa-state', 'data-level': 'error', role: 'alert' },
          h(Glyph, { name: 'error', size: 16 }),
          h('span', null, t('loadFailed', { message: data.error ?? '' })),
          h('button', { type: 'button', className: 'dsh-qa-act', 'data-variant': 'small', onClick: retry }, t('retry')))
        : null
      let content
      if (rows.length === 0 && data.status === 'error') {
        content = h('div', { className: 'dsh-qa-state', 'data-level': 'error', role: 'alert' },
          h(Glyph, { name: 'error', size: 16 }),
          h('span', null, t('loadFailed', { message: data.error ?? '' })),
          h('button', { type: 'button', className: 'dsh-qa-act', 'data-variant': 'small', onClick: () => { void store.load() } }, t('retry')))
      } else if (rows.length === 0 && !ready) {
        content = h('div', { className: 'dsh-qa-state' }, t('loading'))
      } else if (rows.length === 0) {
        content = h('div', { className: 'dsh-qa-empty' },
          h('span', { className: 'dsh-qa-empty-icon' }, h(Glyph, { name: 'bolt', size: 20 })),
          h('strong', null, t('emptyTitle')),
          h('span', null, t('emptyHint')))
      } else {
        content = rows.map((row, index) => {
          const n = String(index + 1)
          const invalid = invalidKey === row.key
          return h('div', { key: row.key, className: 'dsh-qa-card', 'data-card': row.key, 'data-invalid': invalid ? '' : undefined },
            h('div', { className: 'dsh-qa-card-top' },
              h('span', { className: 'dsh-qa-num', 'aria-hidden': true }, n),
              h('input', {
                className: 'dsh-qa-input', value: row.name, maxLength: MAX_NAME, 'data-name-for': row.key,
                placeholder: t('namePlaceholder'), 'aria-label': t('nameLabel', { n }),
                disabled: saving,
                onChange: (event) => { update(row.key, { name: event.target.value }) },
              }),
              h(ModeSwitch, { value: row.mode, t, disabled: saving, onChange: (mode) => { update(row.key, { mode }) } }),
              h('div', { className: 'dsh-qa-tools' },
                iconButton('up', t('moveUp'), saving || index === 0, () => { move(index, -1) }, { 'data-move': 'up' }),
                iconButton('down', t('moveDown'), saving || index === rows.length - 1, () => { move(index, 1) }, { 'data-move': 'down' }),
                iconButton('trash', t('remove'), saving, () => { remove(index) }, { 'data-danger': '' }))),
            h(AutoTextarea, {
              className: 'dsh-qa-textarea', value: row.text, maxLength: MAX_TEXT, 'data-text-for': row.key,
              'data-command': /^\/\S+$/u.test(row.text.trim()) ? '' : undefined,
              placeholder: t('textPlaceholder'), 'aria-label': t('textLabel', { n }), 'aria-invalid': invalid,
              disabled: saving,
              onChange: (event) => { update(row.key, { text: event.target.value }) },
            }))
        })
      }

      return h(Fragment, null,
        h(Modal, {
          labelledBy: titleId, describedBy: descId, onDismiss: requestClose, onEscape: requestClose, restoreFocus, onKeyDown, busy: saving,
        },
        h('div', { className: 'dsh-qa-head' },
          h('div', { className: 'dsh-qa-head-text' },
            h('h2', { id: titleId, className: 'dsh-qa-title' }, t('dialogTitle')),
            h('p', { id: descId, className: 'dsh-qa-desc' }, t('dialogHint'))),
           h('button', { type: 'button', className: 'dsh-qa-close', 'aria-label': t('close'), title: t('close'), disabled: saving, onClick: requestClose }, h(Glyph, { name: 'close' }))),
        h('div', { ref: bodyRef, className: 'dsh-qa-body' },
          loadError,
          content,
          removed !== null && h('div', { className: 'dsh-qa-state', 'data-level': 'info', role: 'status' },
            h('span', null, t('deleted', { name: rowLabel(removed.row) })),
            h('button', {
              type: 'button', className: 'dsh-qa-act', 'data-variant': 'small', 'data-undo': '',
              disabled: saving, onClick: undoRemove,
            }, t('undo'))),
          (ready || rows.length > 0) && h('button', {
            type: 'button', className: 'dsh-qa-add', disabled: saving || rows.length >= MAX_ACTIONS,
            title: rows.length >= MAX_ACTIONS ? t('limitReached') : undefined, onClick: add,
          }, h(Glyph, { name: 'plus' }), t('add'))),
        h('div', { className: 'dsh-qa-foot' },
          error !== null
            ? h('span', { className: 'dsh-qa-foot-note', 'data-level': 'error', role: 'alert', title: error }, error)
            : h('span', { className: 'dsh-qa-foot-note' }, data.path === '' ? null : h(PathLabel, { prefix: t('shared'), path: data.path })),
          h('button', { type: 'button', className: 'dsh-qa-act', disabled: saving, onClick: requestClose }, t('cancel')),
          h('button', {
            type: 'button', className: 'dsh-qa-act', 'data-variant': 'primary', disabled: saving || !dirty,
            title: t('saveTitle', { keys: SAVE_KEYS }), 'aria-keyshortcuts': MAC ? 'Meta+Enter' : 'Control+Enter',
            onClick: () => { void save() },
          }, saving ? t('saving') : t('save')))),
        confirming && h(DiscardDialog, { t, onKeep: () => { setConfirming(false) }, onDiscard: onClose }))
    }

    /** The plugin's Client context, set in apply; the host's Session input facade is reached through it. */
    const runtime = { ctx: undefined }

    /**
     * The host's input facade of one Session (`conversation.input.for(scope)`), as the host's own
     * command menu and change-request panel use it, or undefined where it is not available.
     */
    function sessionInput(sessionId) {
      try {
        const scope = runtime.ctx?.get?.('sessions')?.scope(sessionId)
        const input = scope?.get('conversation')?.input.for(scope)
        return input !== undefined && typeof input.focus === 'function' ? input : undefined
      } catch {
        return undefined
      }
    }

    /**
     * The composer's editor, focused with the caret it last held. The host's facade restores the
     * stored selection first; without it, Lexical's own focus is used. A bare DOM focus on the
     * contenteditable would put the caret at the start of the draft, so it is the last resort.
     */
    function focusComposer(sessionId, anchor) {
      const input = sessionInput(sessionId)
      if (input !== undefined) {
        try { input.focus(); return true } catch { /* falls back below */ }
      }
      const card = anchor?.closest('[data-composer-card]')
      const root = card?.querySelector('[data-composer-input]') ?? card?.querySelector('[contenteditable="true"]')
      if (!(root instanceof HTMLElement)) return false
      const editor = root.__lexicalEditor
      if (editor !== null && typeof editor === 'object' && typeof editor.focus === 'function') {
        try { editor.focus(); return true } catch { /* falls back to the DOM below */ }
      }
      root.focus({ preventScroll: true })
      return true
    }

    function QuickActionsButton({ t, sessionId, useInput, useSession, inputActions }) {
      const data = useSyncExternalStore(store.subscribe, store.snapshot)
      const phase = useInput(state => state.phase)
      const draftEmpty = useInput(state => state.draft.trim() === '' && state.occurrences.length === 0)
      const subagentMode = useSession(s => (s.subagent == null ? 'none' : (s.subagent.address?.mode ?? 'none')))
      const removed = useSession(s => s.removed) === true
      const hidden = removed || (subagentMode !== 'none' && subagentMode !== 'continuable')

      const [menuOpen, setMenuOpen] = useState(false)
      const [manageOpen, setManageOpen] = useState(false)
      const [active, setActive] = useState(-1)
      const [hover, setHover] = useState(false)
      const [tipOpen, setTipOpen] = useState(false)
      const [notice, setNotice] = useState(null)
      const buttonRef = useRef(null)
      const menuRef = useRef(null)
      const noticeRef = useRef(null)
      const openedByKeyboard = useRef(false)
      /** What last moved the highlight: 'key', 'pointer' or 'none'. */
      const activeSource = useRef('none')
      const menuId = useId()
      const actions = data.actions
      // Action rows first, then "Manage…".
      const rowCount = actions.length + 1

      /**
       * Why the composer cannot take an action now, or null. A block (no workspace, an access
       * prompt…) is read from the host's input facade, else from the editor losing contenteditable.
       */
      const refusal = () => {
        if (phase === 'claimed') return 'claimed'
        if (phase !== 'plain') return 'busy'
        // The facade answers false while a composer block is set (no workspace, an access prompt…).
        const input = sessionInput(sessionId)
        if (input !== undefined && typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) return 'blocked'
        const root = buttonRef.current?.closest('[data-composer-card]')?.querySelector('[data-composer-input]')
        if (root instanceof HTMLElement && !root.isContentEditable) return 'blocked'
        return null
      }
      const usable = phase === 'plain'

      useEffect(() => { void store.load() }, [])
      // Opening the menu re-reads the file, so edits from other windows or by hand show up.
      useEffect(() => { if (menuOpen) void store.load() }, [menuOpen])
      // A Session that goes away (or turns into a read-only subagent) takes the menu and dialog with it.
      useEffect(() => { if (hidden) { setMenuOpen(false); setManageOpen(false); setNotice(null) } }, [hidden])
      useEffect(() => { if (active >= rowCount) setActive(rowCount - 1) }, [active, rowCount])

      useEffect(() => {
        if (!hover || menuOpen || manageOpen || notice !== null) { setTipOpen(false); return undefined }
        const timer = setTimeout(() => { setTipOpen(true) }, 500)
        return () => { clearTimeout(timer) }
      }, [hover, menuOpen, manageOpen, notice])

      useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => { setNotice(null) }, notice.level === 'info' ? 3000 : 5000)
        const onPointer = (event) => { if (!noticeRef.current?.contains(event.target)) setNotice(null) }
        document.addEventListener('pointerdown', onPointer, true)
        return () => { clearTimeout(timer); document.removeEventListener('pointerdown', onPointer, true) }
      }, [notice])

      const focusEditor = useCallback(() => {
        if (!focusComposer(sessionId, buttonRef.current)) buttonRef.current?.focus({ preventScroll: true })
      }, [sessionId])

      /** Close the menu; from the keyboard, focus goes back to the button, else to the editor. */
      const closeMenu = useCallback((refocus) => {
        setMenuOpen(false)
        if (!refocus) return
        if (openedByKeyboard.current) buttonRef.current?.focus({ preventScroll: true })
        else focusEditor()
      }, [focusEditor])

      const run = (action) => {
        setMenuOpen(false)
        const reason = refusal()
        if (reason !== null) {
          setNotice({ level: 'warn', text: t(reason) })
          focusEditor()
          return
        }
        const text = action.text
        const label = excerpt(action.name.trim() || firstLine(text))
        // Nothing typed yet (attachments alone keep the draft "empty" for text): the action is the draft.
        const replace = draftEmpty
        if (action.mode === 'insert') {
          if (replace) {
            inputActions.setDraft(text)
          } else if (!inputActions.insertText(text, inputActions.captureInsertion())) {
            setNotice({ level: 'error', text: t('insertFailed') })
            focusEditor()
            return
          }
          setNotice({ level: 'info', icon: 'insert', text: t('inserted', { name: label }) })
          focusEditor()
          return
        }
        if (replace) {
          inputActions.setDraft(text)
        } else {
          // What the user already typed goes after the action: "/review focus on retry.go".
          const joiner = /^\/\S+$/u.test(text) ? ' ' : '\n\n'
          const { draftRev } = inputActions.captureInsertion()
          if (!inputActions.insertText(text + joiner, { start: 0, end: 0, draftRev })) {
            setNotice({ level: 'error', text: t('insertFailed') })
            focusEditor()
            return
          }
        }
        // Attachments already in the composer go with the message, as with the send button.
        inputActions.submit()
        setNotice({ level: 'info', icon: 'send', text: t('sent', { name: label }) })
        focusEditor()
      }

      const openManage = () => {
        setMenuOpen(false)
        setManageOpen(true)
      }
      const closeManage = useCallback(() => { setManageOpen(false) }, [])
      const choose = (index) => {
        if (index === actions.length) openManage()
        else if (actions[index] !== undefined) run(actions[index])
      }

      /** Whether `node` is in this composer's editor, its button or its menu: where the menu's keys belong. */
      const ownsFocus = (node) => {
        if (!(node instanceof Node) || node === document.body) return true
        const editor = buttonRef.current?.closest('[data-composer-card]')?.querySelector('[data-composer-input]')
        return menuRef.current?.contains(node) === true || buttonRef.current?.contains(node) === true
          || (editor instanceof Node && editor.contains(node))
      }

      // The open menu reads keys on window capture, before the editor and the host's shortcuts,
      // but only while the keyboard is in this composer. Focus stays where it was (the editor keeps
      // its caret); the highlighted row is state, read out through a live region.
      const keys = useRef(null)
      keys.current = (event) => {
        if (event.isComposing || event.keyCode === 229) return
        if (!ownsFocus(document.activeElement)) { setMenuOpen(false); return }
        const handled = () => { event.preventDefault(); event.stopPropagation() }
        const plain = !event.metaKey && !event.ctrlKey && !event.altKey
        if (event.key === 'Escape' && plain && !event.shiftKey) { handled(); closeMenu(true); return }
        if (event.key === 'Tab') {
          if (plain) { handled(); closeMenu(true) }
          else setMenuOpen(false)
          return
        }
        if (!plain) return
        const byKey = (next) => { activeSource.current = 'key'; setActive(next) }
        if (event.key === 'ArrowDown') { handled(); byKey(i => (i < 0 ? 0 : (i + 1) % rowCount)); return }
        if (event.key === 'ArrowUp') { handled(); byKey(i => (i <= 0 ? rowCount - 1 : i - 1)); return }
        if (event.key === 'Home' || event.key === 'PageUp') { handled(); byKey(0); return }
        if (event.key === 'End' || event.key === 'PageDown') { handled(); byKey(rowCount - 1); return }
        // Shift+Return is a new line in the draft: the menu steps aside and the editor gets it.
        if (event.key === 'Enter' && event.shiftKey) { setMenuOpen(false); return }
        if (event.key === 'Enter' || event.key === ' ') {
          // Return runs the highlighted row; Space only a row the arrow keys reached, so a row under
          // a resting pointer never turns a typed space into a sent message.
          const row = event.key === 'Enter' || activeSource.current === 'key' ? active : -1
          if (row < 0) {
            // Return with nothing picked only closes the menu, so it never sends the draft by surprise.
            if (event.key === 'Enter') { handled(); closeMenu(true) } else setMenuOpen(false)
            return
          }
          handled()
          // A held key repeats; only the first press runs anything.
          if (!event.repeat) choose(row)
          return
        }
        if (/^[1-9]$/u.test(event.key) && !event.shiftKey && Number(event.key) <= actions.length) {
          handled()
          if (!event.repeat) choose(Number(event.key) - 1)
          return
        }
        // Anything else is typing: it goes to the editor and the menu steps aside.
        if (event.key.length === 1) setMenuOpen(false)
      }
      useEffect(() => {
        if (!menuOpen || hidden) return undefined
        // Opened with the pointer while the keyboard was elsewhere: it moves to this composer, the
        // menu's target, so typed digits and arrows reach the menu.
        const now = document.activeElement
        if (!openedByKeyboard.current && (now === null || now === document.body || !ownsFocus(now))) focusEditor()
        const onKey = (event) => { keys.current?.(event) }
        const onPointer = (event) => {
          if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return
          setMenuOpen(false)
        }
        // The keyboard moving out of this composer (a shortcut, another panel) closes the menu.
        const onFocusIn = (event) => { if (!ownsFocus(event.target)) setMenuOpen(false) }
        window.addEventListener('keydown', onKey, true)
        document.addEventListener('pointerdown', onPointer, true)
        document.addEventListener('focusin', onFocusIn, true)
        return () => {
          window.removeEventListener('keydown', onKey, true)
          document.removeEventListener('pointerdown', onPointer, true)
          document.removeEventListener('focusin', onFocusIn, true)
        }
      }, [menuOpen, hidden, focusEditor]) // eslint-disable-line react-hooks/exhaustive-deps
      // Keep the keyboard row in view in a long list.
      useLayoutEffect(() => {
        if (!menuOpen || active < 0) return
        menuRef.current?.querySelector(`[data-row="${String(active)}"]`)?.scrollIntoView({ block: 'nearest' })
      }, [menuOpen, active])

      if (hidden) return null

      // Keep the editor's focus and caret on press, as the host's own composer buttons do.
      const keepFocus = (event) => { if (event.button === 0) event.preventDefault() }
      const rowId = index => `${menuId}-row-${String(index)}`
      const rowProps = (index, onClick, disabled) => ({
        id: rowId(index), 'data-row': index, type: 'button', role: 'menuitem', tabIndex: -1, className: 'dsh-qa-item',
        'aria-disabled': disabled ? true : undefined, 'data-active': active === index ? '' : undefined,
        onMouseDown: keepFocus, onClick,
        onPointerMove: (event) => {
          if (event.pointerType === 'touch' || active === index) return
          activeSource.current = 'pointer'
          setActive(index)
        },
        onPointerLeave: (event) => { if (event.pointerType !== 'touch') setActive(i => (i === index ? -1 : i)) },
      })

      // A list that cannot be read is reported even while the last good one stays on screen.
      let status = null
      if (data.status === 'error') status = h('div', { className: 'dsh-qa-menu-note', 'data-level': 'error', role: 'alert' }, t('loadFailed', { message: data.error ?? '' }))
      else if (actions.length === 0) status = h('div', { className: 'dsh-qa-menu-note' }, data.status === 'ready' ? t('empty') : t('loading'))

      // Screen readers hear the row the arrow keys reach; focus itself stays in the editor.
      const spoken = activeSource.current !== 'key' || active < 0 ? ''
        : active === actions.length ? t('manage')
          : (actions[active]?.name || firstLine(actions[active]?.text ?? ''))

      const menu = menuOpen && h(Popover, {
        anchor: buttonRef, nodeRef: menuRef, className: 'dsh-qa-menu',
        id: menuId, role: 'menu', 'aria-label': t('menuTitle'),
        'aria-activedescendant': active >= 0 ? rowId(active) : undefined, onMouseDown: keepFocus,
      },
      h('div', { className: 'dsh-qa-menu-head', role: 'presentation' }, t('menuTitle')),
      h('div', { className: 'dsh-qa-menu-list', role: 'presentation' },
        status,
        actions.map((action, index) => {
          const named = action.name !== ''
          const name = named ? action.name : firstLine(action.text)
          const line = firstLine(action.text)
          // A name that already says the whole content needs no second line.
          const detail = named && line !== action.name ? line : ''
          return h('button', {
            key: action.id, ...rowProps(index, () => { run(action) }, !usable),
            title: excerpt(action.text, 500), 'aria-keyshortcuts': index < 9 ? String(index + 1) : undefined,
          },
            h('span', { className: 'dsh-qa-item-icon' }, h(Glyph, { name: action.mode === 'insert' ? 'insert' : 'send' })),
            h('span', { className: 'dsh-qa-item-name', 'data-solo': detail === '' ? '' : undefined }, name),
            detail !== '' ? h('span', { className: 'dsh-qa-item-detail', 'data-command': detail.startsWith('/') ? '' : undefined }, detail) : null,
            action.mode === 'insert' ? h('span', { className: 'dsh-qa-tag' }, t('tagInsert')) : null,
            index < 9 ? h('span', { className: 'dsh-qa-key', 'aria-hidden': true }, String(index + 1)) : null)
        })),
      !usable && actions.length > 0 ? h('div', { className: 'dsh-qa-menu-note' }, t(phase === 'claimed' ? 'claimed' : 'busy')) : null,
      h('span', { className: 'dsh-qa-hidden', role: 'status', 'aria-live': 'polite' }, spoken),
      h('div', { className: 'dsh-qa-menu-foot' },
        h('button', rowProps(actions.length, openManage, false),
          h('span', { className: 'dsh-qa-item-icon' }, h(Glyph, { name: 'manage' })),
          h('span', { className: 'dsh-qa-item-name', 'data-solo': '' }, t('manage')))))

      return h(Fragment, null,
        h('button', {
          ref: buttonRef,
          type: 'button',
          className: 'dsh-qa-btn',
          'aria-label': t('label'),
          'aria-haspopup': 'menu',
          'aria-expanded': menuOpen,
          'aria-controls': menuOpen ? menuId : undefined,
          onMouseDown: keepFocus,
          onClick: (event) => {
            setHover(false)
            if (menuOpen) { closeMenu(true); return }
            setNotice(null)
            // A click from Return or Space has no pointer position; it starts on the first row.
            openedByKeyboard.current = event.detail === 0
            activeSource.current = openedByKeyboard.current ? 'key' : 'none'
            setActive(openedByKeyboard.current ? 0 : -1)
            setMenuOpen(true)
          },
          onKeyDown: (event) => {
            if (menuOpen || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
            event.preventDefault()
            openedByKeyboard.current = true
            activeSource.current = 'key'
            setActive(event.key === 'ArrowUp' ? rowCount - 1 : 0)
            setMenuOpen(true)
          },
          onMouseEnter: () => { setHover(true) },
          onMouseLeave: () => { setHover(false) },
          onFocus: (event) => { if (event.currentTarget.matches(':focus-visible')) setHover(true) },
          onBlur: () => { setHover(false) },
        }, h(Glyph, { name: 'bolt', size: 16 })),
        tipOpen && h(Popover, { anchor: buttonRef, align: 'center', gap: 8, className: 'dsh-qa-tip', role: 'tooltip', 'aria-hidden': true },
          h('span', null, t('label')),
          h('small', null, t('tooltipHint'))),
        menu,
        notice !== null && h(Popover, {
          anchor: buttonRef, nodeRef: noticeRef, className: 'dsh-qa-notice', 'data-level': notice.level,
          role: notice.level === 'info' ? 'status' : 'alert',
        },
        h(Glyph, { name: notice.icon ?? (notice.level === 'error' ? 'error' : notice.level === 'warn' ? 'warn' : 'check') }),
        h('span', null, notice.text)),
        manageOpen && h(ManageDialog, { t, onClose: closeManage, restoreFocus: focusEditor }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          runtime.ctx = ctx
          return () => { if (runtime.ctx === ctx) runtime.ctx = undefined }
        }, 'quick-actions: context')
        ctx.effect(() => {
          timeoutText = () => {
            try { return ctx.locale.bind(NS)('timeout') } catch { return timeoutFallback }
          }
          return () => { timeoutText = () => timeoutFallback }
        }, 'quick-actions: timeout text')
        ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'quick-actions: zh dictionary')
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'quick-actions: en dictionary')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = '@local/dsh-quick-actions'
          style.textContent = STYLES
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'quick-actions: styles')
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left', id: 'local-quick-actions', order: 11, locale: NS,
          label: () => ctx.locale.bind(NS)('label'),
        }, QuickActionsButton))
      },
    }
  },
})
