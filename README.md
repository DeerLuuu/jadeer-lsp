# Jadeer Language — VS Code 插件

Jadeer 语言的 VS Code 支持：TextMate 高亮、Snippets、最小 LSP（补全 / hover / 同文档跳转 / 文档符号 / 折叠 / 诊断）以及本地安全格式化。

- 当前版本：**0.15.0**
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
| 文档符号 | 类/枚举容器与成员层级 |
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
npx --yes @vscode/vsce package --out jadeer-language-0.15.0.vsix
```

本地安装：

```powershell
code --install-extension .\jadeer-language-0.15.0.vsix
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
- `Jadeer: New Project` — 输入新项目目录路径，执行 `jadeer new <path>`，成功后可直接打开 `main.jde`
- `Jadeer: Init Project` — 在当前工作区目录执行 `jadeer init <dir>`（无工作区时询问目录），成功后可直接打开 `main.jde`
- `Jadeer: Build Main` — 保存当前 `.jde` 文件并执行 `jadeer build <entry>`（编辑器标题栏也有按钮）
- `Jadeer: Check Main` — 保存当前 `.jde` 文件并执行 `jadeer check <entry>`（编辑器标题栏也有按钮）

`new` / `init` / `build` / `check` 直接以子进程调用 `jadeer.toolkit.cliPath`，不经过 shell；成功/失败和 CLI 错误输出会以 VS Code 通知显示，不会创建多余终端。`build` 默认在入口文件旁生成同名 `.jbc`（以 CLI 行为为准）。

快速运行会：

- 若当前文件有未保存修改，先保存
- 使用 `jadeer.toolkit.cliPath` 配置的 CLI
- 在工作区根（无工作区时为文件目录）打开 VS Code 默认 shell 的 `Jadeer Run` 集成终端
- 在该 shell 中执行 `jadeer run <entry.jde>`；运行结束后回到 shell 提示符，**终端保持打开**，输出/错误可继续查看
- 复用已有的 `Jadeer Run` 终端：终端仍存活时不会重复创建；只有终端被关闭或进程退出后才新建。每次运行会先切换到当前工作区目录
- 自动项目模式：`Run main` / `Build Main` / `Check Main` 会检测项目根并自动附带 `--sema-root <root>`，无需手动输入。检测顺序：
  1. 从入口文件目录向上查找 `jadeer.json`；若其中有 `"semaRoot": "..."`，相对该文件目录解析；否则使用该目录
  2. 最近的包含 `main.jde` 的祖先目录（`jadeer new` 约定）
  3. 入口文件所在目录

可选项目配置 `jadeer.json`（放在项目根目录）：

```json
{
  "semaRoot": "."
}
```

例如入口在 `app/src/main.jde`、模块根在 `app/` 时，可在根目录放：

```json
{
  "semaRoot": "app"
}
```

之后插件会执行类似：`jadeer run app/src/main.jde --sema-root app`。
- 不经过旧诊断桥，不向用户项目树写额外文件

## 已知限制（最小 LSP v1）

- 首次补全需要等待内置 LSP server 完成启动（Node + `initialize`）。在 `starting`/`restarting` 状态下，按最小 LSP 契约不返回旧本地补全；server `ready` 后补全走 stdio LSP 请求。若仍觉得触发慢，可把 VS Code 的 `editor.quickSuggestionsDelay` 设为 `0` 并确认 `editor.quickSuggestions` 对 `other` 打开；也可用 `Ctrl+Space` 手动触发
- 仅单文件功能：不跨文件/项目符号索引
- 无 references / rename / workspaceSymbol / codeAction / semanticTokens
- 无 LSP formatting（格式化仍本地）
- 无 pull diagnostics；诊断只发布给触发文档
- `jadeer.lsp.enabled=false` 时旧诊断桥有已知缺陷（旧 CLI 协议不兼容、可能写回未保存缓冲）；默认不要启用
- 未自动化真实 VS Code GUI 的完整 harness；发布前请手动 smoke
- LSP 的 std token 列表为 0.11.0 时点；后续新增 std 模块需同步补全/hover 列表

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
