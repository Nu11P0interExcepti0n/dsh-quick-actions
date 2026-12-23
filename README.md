# DSH Quick Actions · DeepSeek Harness 快捷操作插件

在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的输入框工具栏加一个闪电按钮。把常用的提示词或斜杠指令存起来，之后点一下就发出，不用每次重新打字。

[English](#english)

## 功能

- **点一下就执行**：闪电按钮打开快捷操作列表，选一条即可。
- **两种模式**：
  - **发送**：直接发出。输入框里已经写的文字会接在后面一起发，比如输入框写着「重点看 retry.go」，点「检查改动」就发出「检查改动…」加上这句话。
  - **填入**：只放进输入框的光标处，改好后自己发送。
- **内容不限**：可以是一段提示词，也可以是 `/review` 这样的斜杠指令（包括你自己写的 skill）。
- **执行有反馈**：填入后会显示刚填入的是哪一条，发送后会显示已触发哪一条；读取、发送和填入失败仍会在原位置说明原因。发送反馈表示已触发提交，不代表模型已经处理完。
- **键盘也能用**：菜单打开时按 1–9 直接选前 9 个，或用 ↑ ↓ 和回车；Esc 关闭。
- **在界面里管理**：新增、改名、改内容、切换模式、上移下移、删除，删除后可以撤销。保存期间表单会锁定，避免保存时又改了内容而丢失；有改动时关闭会先确认，⌘↵（Windows / Linux 上是 Ctrl+Enter）保存。
- **所有窗口共用**：列表存在一个 JSON 文件里，多个窗口和浏览器看到的是同一份，也可以直接手改。

## 功能截图

![快捷操作菜单](docs/images/menu.png)

*输入框工具栏剪刀右边的闪电按钮。每行显示名称和内容，「填入」类的带标签，右边的数字是快捷键。*

![管理快捷操作](docs/images/manage.png)

*管理快捷操作：每条有名称、模式和内容，右边是上移、下移和删除。底部显示列表文件的位置。*

![放弃修改确认](docs/images/discard.png)

*有没保存的修改时，点 ×、取消、Esc 或点遮罩，都会先问一次。*

<details>
<summary>深色主题、空列表和英文界面</summary>

![深色主题的菜单](docs/images/menu-dark.png)

![深色主题的管理对话框](docs/images/manage-dark.png)

![空列表](docs/images/empty.png)

![英文界面](docs/images/menu-en.png)

</details>

## 环境要求

- DeepSeek Harness 桌面版或 Web 版（在 0.3.0-rc.4 上测试）。
- 不依赖其他软件。

## 安装

1. 打开 DeepSeek Harness，进入 **插件**，点 **添加插件**。
2. 填入本仓库地址 `https://github.com/Nu11P0interExcepti0n/dsh-quick-actions`。也可以先 clone 到本地，再填本地目录路径。
3. 安装完成后刷新页面（Cmd+R）。输入框工具栏左侧会出现闪电图标。

> 用本地目录安装时，DeepSeek Harness 会直接链接这个目录，而不是复制一份。所以装好以后不要删除或移动这个目录。

## 使用

### 执行快捷操作

| 操作 | 方式 |
|---|---|
| 打开菜单 | 点闪电按钮；按钮有焦点时也可以按 ↓ |
| 执行某一条 | 点它，或按它右边的数字 1–9 |
| 用键盘选 | ↑ ↓ 移动，回车或空格执行，Home / End（PageUp / PageDown）到首尾 |
| 关闭菜单 | Esc、Tab、再点一次按钮，或点别处 |
| 接着打字 | 直接打字或按 Shift+回车，菜单会自动收起，字照常进输入框 |

「发送」的规则：

- 输入框是空的：直接发出这条内容。
- 输入框里已有文字：这条内容在前，已有文字在后，一起发出。内容是单条斜杠指令（如 `/review`）时用空格连接，变成 `/review 已有文字`，让指令把后面的文字当参数；其他内容用空行隔开。
- 输入框里已有附件：附件随消息一起发出，和点发送按钮一样。

上一条消息还在提交、输入框里已有一条指令，或输入框暂时不能输入时，快捷操作不会执行，按钮上方会说明原因。

为了不误发：鼠标只是停在某一行上时，空格不会执行它；按住回车不放也只算一次。焦点离开这个输入框（比如用快捷键打开了别的面板），或移到输入框工具栏的其他控件上时，菜单会收起，按键交还给那里。

### 管理快捷操作

点菜单底部的 **管理快捷操作…**。

- **添加快捷操作**：在列表末尾加一条，光标落在名称上。
- **名称**可以不填，菜单会显示内容的第一行。
- **模式**在「发送」和「填入」之间切换，方向键也能切。
- 改完点 **保存** 或按 ⌘↵（Ctrl+Enter）。名称填了但内容没填时，保存会停在那一条；名称和内容都空的行保存时直接丢掉。
- 有没保存的修改时，点 ×、取消、Esc 或点遮罩会先问一次，可以选继续编辑或放弃修改。
- 删除一条后，列表下方会出现 **撤销**，保存前都能恢复；最多 100 条，达到上限后「添加」会停用。
- 保存过程中名称、内容、排序和删除控件会暂时停用，避免保存请求发出后又改了内容；保存完成或失败后恢复。

## 列表文件

列表保存在 `~/.dsh/storages/quick-actions/actions.json`（设置了 `DSH_HOME` 时在 `$DSH_HOME/storages/quick-actions/`）。可以直接编辑，下次打开菜单时生效：

```json
{
  "version": 1,
  "actions": [
    { "name": "代码评审", "text": "/review", "mode": "send" },
    { "name": "补单测", "text": "给刚才改动的代码补单元测试", "mode": "insert" }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `text` | 必填。要发送或填入的内容，最多 8000 个字符 |
| `name` | 可选。菜单里显示的名称，最多 40 个字符 |
| `mode` | 可选。`send`（默认）或 `insert` |
| `id` | 可选。插件自动生成，用来在排序时认出同一条 |

最多 100 条。文件也可以直接写成 `actions` 这一层的数组。

- 第一次使用时，插件写入 4 条示例：继续、检查改动、补单测、总结改动。可以全部删掉换成自己的。
- 文件格式写错时，菜单和管理对话框会显示错误（之前读到的列表仍可使用），插件不会覆盖这个文件，改正后再打开菜单即可。带 BOM 的文件也能读。
- 这个文件可以是软链接（比如放在 dotfiles 里），保存时会写到链接指向的文件，链接本身保留。每次保存都先写入磁盘再替换旧文件，断电也不会留下半个文件。
- 两个窗口同时改列表（或改对话框时手动改了文件）时，后保存的一方会收到提示，不会悄悄覆盖；再点一次保存才用它的内容覆盖。

## 已知限制

- 插件用到了几处 DeepSeek Harness 没有写成稳定接口的地方，更新后可能失效：
  - 输入框的 `data-composer-card`、`data-composer-input` 属性，用来找到编辑器；
  - 客户端的 `sessions` 服务和 `conversation.input.for(scope)`，用来恢复光标位置、判断输入框能否输入；
  - Lexical 编辑器挂在 DOM 上的 `__lexicalEditor`，在拿不到上一项时用来恢复光标。
- 斜杠指令要 DeepSeek Harness 里真的有这条命令或 skill，否则会被当成未知指令拒绝。
- 只在主会话和可继续的子代理会话里显示，只读的子代理会话里没有按钮。

## 隐私

列表只存在本机的这个 JSON 文件里。插件只和本机的 DeepSeek Harness 后台通信，不连接任何外部服务器。快捷操作发出的内容和你手动发送的消息一样提交给模型。

## 项目结构

| 路径 | 作用 |
|---|---|
| `client.js` | 输入框里的闪电按钮、菜单和管理对话框 |
| `index.js` | 插件后台：读写列表文件 |
| `cordis.patch.yml` | 插件注册 |
| `locale/` | 插件管理页里显示的名称和说明 |
| `test/host.test.mjs` | 后台测试：默认列表、保存、冲突、格式校验 |
| `test/ui.test.mjs` | 界面测试：在无头 Chrome 里用真实按键和点击操作 `client.js` |
| `test/shots/` | 生成 README 配图的页面和脚本 |

### 开发

用 DeepSeek Harness 自带的 Node 运行（也可以用 Node 22 以上）：

```sh
N="/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness"

# 后台测试
ELECTRON_RUN_AS_NODE=1 "$N" --test test/host.test.mjs

# 生成配图到 test/shots/out/（第一次会从 npm 下载 React，并从已安装的应用复制主题样式）
test/shots/capture.sh

# 界面测试（需要 Google Chrome，先跑一次 capture.sh 准备 test/shots/work/）
ELECTRON_RUN_AS_NODE=1 "$N" --test --test-concurrency=1 test/ui.test.mjs
```

改了 `client.js` 后，在 **插件** 里关掉再打开这个插件，或刷新页面。

## 更新记录

### 1.2.0

- 填入后显示已填入的条目，发送后显示已触发的条目；读取、发送和填入失败仍会在原位置说明原因。
- 管理：删除可撤销；保存期间锁定表单，避免保存时继续编辑导致修改丢失；达到 100 条时禁止继续添加。
- 修复：读取和保存可能交错，旧的读取结果会覆盖刚保存的列表；焦点在同一输入框的其他控件上时，菜单仍抢按键；Ctrl+Tab 等组合键被菜单吞掉。
- 可访问性：菜单项暴露数字快捷键、完整内容提示和更准确的菜单结构；保存时对话框标记忙碌并禁用关闭按钮。
- 后台：非 GET/POST 方法明确返回 405。

### 1.1.0

- 修复：保存时可能悄悄覆盖另一个窗口刚做的修改；鼠标停在某一行上时在输入框里按空格会执行它；按住回车会连续执行；焦点离开输入框后菜单仍拦截按键。
- 列表文件：写入前先落盘，支持软链接和带 BOM 的文件；只接受 JSON 请求。
- 修复：内容超出菜单和对话框；对话框在矮窗口里超出窗口、标题栏区域的 × 点不到；有改动时点 × 只改了底部一行字，看起来没反应，现在会弹出确认框。
- 修复：菜单打开后键盘不起作用；选完后光标跳到草稿开头；输入框被禁用时仍然写入；会话关闭后菜单还拦截按键。
- 界面按 DeepSeek Harness 的菜单和对话框重做：分段切换模式、文本框随内容长高、空列表和读取失败的提示、深色主题。
- 默认列表换成通用示例。

### 1.0.0

- 首个版本。

## 许可证

[MIT](LICENSE)

---

## English

**Quick actions for DeepSeek Harness.** Adds a lightning button to the composer toolbar. Save the prompts and slash commands you use often, then run them in one click. A successful send or insert is confirmed above the button; failures keep their reason.

![Quick actions menu](docs/images/menu-en.png)

**Features:** each action is a prompt or a slash command such as `/review` (your own skills included). **Send** posts it at once; text already in the composer goes after it (joined by a space for a single slash command, so it becomes the command's argument, otherwise by a blank line), and attachments in the composer go with it. **Insert** only puts it at the caret for you to edit and send. While the menu is open, press 1–9 to run one of the first nine, or use ↑ ↓ (Home / End) and Return or Space; Escape closes it, and typing or Shift+Return closes it and goes to the editor. Space never runs a row the pointer merely rests on, a held Return runs once, and keys pressed outside this composer, or in its other toolbar controls, are left alone. **Manage quick actions…** at the bottom of the menu adds, renames, edits, switches the mode of, reorders and deletes actions; a deletion can be undone before saving, and the form locks while a save is in flight. Closing with unsaved changes asks first, and ⌘↵ (Ctrl+Enter elsewhere) saves.

![Manage quick actions](docs/images/manage-en.png)

**Requirements:** the DeepSeek Harness desktop app or Web GUI (tested with 0.3.0-rc.4). Nothing else.

**Install:** in DeepSeek Harness, open **Plugins** › **Add plugin**, enter this repository's URL or a local clone's path, then reload the page. A local path is linked, not copied, so keep the folder in place.

**The list file:** `~/.dsh/storages/quick-actions/actions.json` (under `$DSH_HOME` when it is set), shared by every window. Each action has `text` (required, up to 8000 characters), optional `name` (up to 40), optional `mode` (`send`, the default, or `insert`) and an `id` the plugin fills in; at most 100 actions. A new installation starts with four examples. A file that cannot be read is reported (the last good list stays usable) and never overwritten; a byte-order mark is accepted. A symlinked file is written through to its target, and each save is flushed to disk before it replaces the old file. A save over a list changed elsewhere is refused with a notice; saving again replaces it.

**Limits:** the plugin relies on parts of DeepSeek Harness that are not documented as stable API, so an update may break them: the composer's `data-composer-card` and `data-composer-input` attributes, the Client `sessions` service with `conversation.input.for(scope)` (caret restore, block check), and Lexical's `__lexicalEditor` DOM property as a fallback. A slash command must exist in DeepSeek Harness, or it is refused as unknown. The button is hidden in read-only subagent sessions.

**Privacy:** the list stays in that file on your computer. The plugin only talks to the local DeepSeek Harness Host. What an action sends reaches the model like any message you type.

**Development:** `test/host.test.mjs` covers the Host route, `test/ui.test.mjs` drives the real `client.js` in headless Chrome with real key presses and clicks, and `test/shots/capture.sh` renders the screenshots. See the commands above.

**1.2.0:** adds send/insert feedback, undoable deletion, a save-in-progress form lock and the 100-action limit. It also fixes stale reads overwriting a save, the menu taking keys from other composer controls, and modified Tab being swallowed. Menu items now expose their number shortcuts and full content to assistive technology.

**1.1.0:** fixes content overflowing the menu and dialog, the dialog leaving short windows, × seeming to do nothing with unsaved changes (it now asks), the menu's keys not working, the caret jumping to the start of the draft, writing into a disabled composer, and a closed session's menu still taking keys. The menu and dialog now follow DeepSeek Harness's own; the default list holds generic examples.

**License:** [MIT](LICENSE)
