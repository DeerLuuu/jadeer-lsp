# Jadeer Language — VS Code 插件

Jadeer 语言的 VS Code 支持：TextMate 高亮、Snippets、最小 LSP（补全 / hover / 同文档跳转 / 文档符号 / 折叠 / 诊断）以及本地安全格式化。

- 当前版本：**0.18.0**
- VS Code：**≥ 1.80**
- 无第三方 npm 依赖，无需 `npm install`，不使用 `vscode-languageclient`
- LSP server 是内置的零依赖 Node.js stdio 服务器；需要 Node.js ≥ 16.17（扩展默认用 VS Code 的 `process.execPath` + `ELECTRON_RUN_AS_NODE=1` 尝试启动，失败再找 PATH 的 `node`）
- 扩展会在 `workspaceContains:**/*.jde` 或 VS Code 启动完成时预热 LSP，减少刚打开 `.jde` 文件时首次补全的等待

## 功能

| 功能 | 说明 |
|---|---|
| 语法高亮 / 语言配置 / Snippets | TextMate grammar、`language-configuration.json`、17 条 snippets |
| 补全 | 关键字、类型、内建、std API、本地符号、`std.`/`std.fs.`/`self.` 接收者、`from std.* import` 等 |
| Hover | Markdown 说明与 token 范围（UTF-16） |
| 跳转定义 | 最小 LSP v1：**同文档**声明跳转 |
| 文档符号 | 类/枚举容器与成员层级；已保存的清单项目文件优先使用 `jadeer symbols` JSON，未保存/失败时回退本地分析 |
| 自动导入 | 调用未导入的 std API 时，编译器 `UndefinedName` 诊断提供 `Import <name> from std.<module>` 快速修复，自动插入或追加 `from std.<module> import <name>` |
| 折叠 | 缩进块、注释块、三引号字符串、import 组 |
| 诊断 | 统一 native `jadeer check <entry> [--sema-root <root>] --json`，只读 stdout；脏缓冲在临时影子工作区检查，不写用户项目树 |
| 格式化 | 仍由本地旧 provider 提供（仅安全空白处理） |
| 快速运行 | 编辑器 `func main` 上方显示 `▶ Run main` CodeLens；编辑器标题/右键菜单与命令面板提供 `Jadeer: Run main`；保存脏缓冲后在集成终端运行 `jadeer run <entry>` |
| 状态栏 / 输出 | 显示 LSP 状态；输出通道 Jadeer Toolkit；`Jadeer: Restart LSP Server` |

## 安装 / 打包

仓库根就是扩展：

```text
package.json
extension.js
language-configuration.json
lsp/
src/vscode/
syntaxes/
snippets/
```

打包 VSIX（需要本机 Node / npx）：

```powershell
cd S:\jadeer-lsp
npx --yes @vscode/vsce package --out jadeer-language-0.18.0.vsix
```

本地安装：

```powershell
code --install-extension .\jadeer-language-0.18.0.vsix
```

VS Code Dev Host（开发/试用）：用 VS Code 打开 `S:\jadeer-lsp`，按 F5 启动 Extension Development Host。

## 配置

在 VS Code 用户/工作区设置中：

```json
{
  "jadeer.toolkit.cliPath": "S:\\jadeer-libs\\runtime\\jadeer.exe",
  "jadeer.lsp.enabled": true
}
```

`jadeer.lsp.enabled` 默认 `true`：

- `true`：使用内置最小 LSP；旧 `activeService.diagnostics.runCheck` 路径完全禁用（即使 LSP 启动失败也不回退旧诊断）；本地五个语言功能可作为 LSP 失败时的回退，格式化始终本地
- `false`：保留旧预 LSP 工具包行为（注意旧诊断桥对当前 unified native CLI 已不兼容）

其他配置：

| 设置 | 默认 | 说明 |
|---|---:|---|
| `jadeer.lsp.nodePath` | `""` | 显式指定 node 可执行文件；空则自动 |
| `jadeer.lsp.serverPath` | `""` | 显式指定 `lsp/server.js`；空则用内置 |
| `jadeer.lsp.enableDiagnostics` | `true` | 启用 LSP 诊断 |
| `jadeer.lsp.diagnosticDebounceMs` | `300` | 诊断防抖 |
| `jadeer.lsp.checkTimeoutMs` | `10000` | `jadeer check` 超时 |
| `jadeer.lsp.maxDocumentChars` | `400000` | 文档最大分析字符数 |

命令：

- `Jadeer: Check Now`
- `Jadeer: Show Toolkit Output`
- `Jadeer: Reset Toolkit Service`
- `Jadeer: Restart LSP Server`
- `Jadeer: Run main`（也可点击 `func main` 上方的 `▶ Run main` CodeLens，或使用编辑器标题栏/右键菜单）
- `Jadeer: New Project` — 输入新项目目录路径，执行 `jadeer new <path>`（生成 `main.jde` + 完整默认 `jadeer.json`），成功后按清单 `entry` 打开入口（默认 `main.jde`）
- `Jadeer: Init Project` — 在当前工作区目录执行 `jadeer init <dir>`（无工作区时询问目录），补写 `main.jde` / `jadeer.json`，成功后按清单 `entry` 打开入口
- `Jadeer: Build Main` — 保存当前 `.jde` 文件并执行 `jadeer build <entry>`（编辑器标题栏也有按钮）；清单项目不传 `--sema-root`，遵循清单默认输出配置
- `Jadeer: Check Main` — 保存当前 `.jde` 文件并执行 `jadeer check <entry>`（编辑器标题栏也有按钮）；清单项目不传 `--sema-root`

`new` / `init` / `build` / `check` 直接以子进程调用 `jadeer.toolkit.cliPath`，不经过 shell；成功/失败和 CLI 错误输出会以 VS Code 通知显示，不会创建多余终端。`build` 的默认输出以 CLI 与 `jadeer.json` 的 `build.outDir` / `build.artifactName` 为准（没有清单时仍为入口旁的 `.jbc`）。`Run main` / `Build Main` / `Check Main` 操作当前 `.jde` 文件；`New Project` / `Init Project` 成功后按清单 `entry` 打开入口。

快速运行会：

- 若当前文件有未保存修改，先保存
- 使用 `jadeer.toolkit.cliPath` 配置的 CLI
- 在工作区根（无工作区时为文件目录）打开 VS Code 默认 shell 的 `Jadeer Run` 集成终端
- 在该 shell 中执行 `jadeer run <entry.jde>`；运行结束后回到 shell 提示符，**终端保持打开**，输出/错误可继续查看
- 复用已有的 `Jadeer Run` 终端：终端仍存活时不会重复创建；只有终端被关闭或进程退出后才新建。每次运行会先切换到当前工作区目录
- 项目模式与 `jadeer.json`：
  - 若从入口文件目录向上找到 `jadeer.json`，插件**不再传 `--sema-root`**，而是让原生 CLI 自己发现清单。这样清单中的 `semaRoot`、`entry`、`build.outDir`、`build.artifactName`、`run.maxSteps` 都会保持生效。
  - 没有清单时仍沿用旧的项目根探测：最近的包含 `main.jde` 的祖先目录 → 入口文件所在目录，并传 `--sema-root <root>`。
  - LSP 诊断的项目根探测优先采用合法 `jadeer.json` 的 `semaRoot`（相对清单目录解析）；没有可用清单时再使用 import 解析 / `main.jde` 启发式。
  - 已保存且位于合法清单项目内的 `.jde`，`textDocument/documentSymbol` 优先调用 `jadeer symbols <entry> --stdout` 并把结果映射为 LSP 符号；未保存缓冲、CLI 不可用或调用失败时回退内置 JS 分析。
- 项目清单 `jadeer.json`（放在项目根目录）的默认完整模板：

```json
{
  "name": "<目标目录名>",
  "description": "",
  "semaRoot": ".",
  "entry": "main.jde",
  "build": {
    "outDir": "build",
    "artifactName": "main.jbc"
  },
  "run": {
    "maxSteps": "unlimited"
  }
}
```

`jadeer new` / `jadeer init` 会生成这份模板（`name` 取目标目录名；`init` 只补写缺失的清单，不覆盖已有自定义清单）。`semaRoot` 相对清单目录解析；完整字段与错误规则以 [jadeer-docs 项目结构](https://deerluuu.github.io/jadeer-docs/docs/project-structure/#项目清单-jadeerjson) 为准。
- 不经过旧诊断桥，不向用户项目树写额外文件

## 自动导入标准库 API

如果调用了一个当前文件没有导入的标准库 API，例如 `is_dir(...)`，编译器会报告 `UndefinedName`。在诊断处打开快速修复（`Ctrl+.` 或编辑器灯泡），选择：

```text
Import is_dir from std.fs
```

插件会根据当前文件内容生成最小 `WorkspaceEdit`：

- 已有 `from std.fs import walk` → 追加为 `from std.fs import walk, is_dir`
- 没有 `std.fs` 导入 → 在现有 import 组后插入 `from std.fs import is_dir`
- 没有 import 组 → 插入到文件开头
- 同名 API 存在于多个模块时（例如 `write_bytes` 同时在 `std.fs` 与 `std.io`），会提供两个候选
- 已经导入该名称时不会重复提供；保留原文件的 LF/CRLF 换行风格

该功能只响应编译器的 `UndefinedName` 诊断，不会静默修改用户文件。

## 已知限制（最小 LSP v1）

- 首次补全需要等待内置 LSP server 完成启动（Node + `initialize`）。在 `starting`/`restarting` 状态下，按最小 LSP 契约不返回旧本地补全；server `ready` 后补全走 stdio LSP 请求。若仍觉得触发慢，可把 VS Code 的 `editor.quickSuggestionsDelay` 设为 `0` 并确认 `editor.quickSuggestions` 对 `other` 打开；也可用 `Ctrl+Space` 手动触发
- 补全 / hover / 跳转定义仍是单文件功能；文档符号在保存的清单项目文件上优先使用 `jadeer symbols` 的模块级结果；尚无 workspaceSymbol / references / rename
- 无 semanticTokens；自动导入是在 VS Code 层注册的 code action quick fix（不属于 stdio LSP 能力）
- 无 LSP formatting（格式化仍本地）
- 无 pull diagnostics；诊断只发布给触发文档
- `jadeer.lsp.enabled=false` 时旧诊断桥有已知缺陷（旧 CLI 协议不兼容、可能写回未保存缓冲）；默认不要启用
- 未自动化真实 VS Code GUI 的完整 harness；发布前请手动 smoke
- std API 目录已同步到当前 stdlib 文档（13 个模块、84 个 API；含 `std.fs.walk`、`std.async.sleep` / `yield_now`、`std.json`、`std.path`、`std.process`、`std.log`、`std.random` 等）；后续新增 std API 仍需同步 `src/vscode/tokenLists.js` 与语法高亮的 builtin 正则

## 开发

```powershell
# LSP server 单元测试
node lsp/tests/run.js

# VS Code 工具包测试（无真实 VS Code 的 mock + activate）
node tests/vscode-toolkit/run.js
```

目录：

```text
lsp/server.js        stdio LSP server
lsp/client.js        最小 VS Code LSP client
lsp/features.js      五功能（经共享分析核）
lsp/diagnostics.js   诊断调度/映射
lsp/nativeCheck.js   jadeer check --json 桥
lsp/shadow.js        脏缓冲影子工作区
src/vscode/          共享分析核与旧工具包逻辑
extension.js         VS Code 扩展入口
```

## 文档

- Jadeer 文档站：<https://deerluuu.github.io/jadeer-docs/>
- VS Code / LSP 文档：<https://deerluuu.github.io/jadeer-docs/docs/vscode-lsp/>
- Jadeer 主仓库：<https://github.com/DeerLuuu/jadeer>

## License

MIT
