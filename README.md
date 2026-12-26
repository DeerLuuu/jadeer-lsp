# Jadeer Language — VS Code 插件

Jadeer 语言的 VS Code 支持：TextMate 高亮、Snippets、最小 LSP（补全 / hover / 同文档跳转 / 文档符号 / 折叠 / 诊断）以及本地安全格式化。

- 当前版本：**0.11.0**
- VS Code：**≥ 1.80**
- 无第三方 npm 依赖，无需 `npm install`，不使用 `vscode-languageclient`
- LSP server 是内置的零依赖 Node.js stdio 服务器；需要 Node.js ≥ 16.17（扩展默认用 VS Code 的 `process.execPath` + `ELECTRON_RUN_AS_NODE=1` 尝试启动，失败再找 PATH 的 `node`）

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
npx --yes @vscode/vsce package --out jadeer-language-0.11.0.vsix
```

本地安装：

```powershell
code --install-extension .\jadeer-language-0.11.0.vsix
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

## 已知限制（最小 LSP v1）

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
