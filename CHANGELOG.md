# Changelog

## 0.12.0

- Add quick-run for Jadeer entry files: a `▶ Run main` CodeLens above a top-level `func main(...)`, an editor-title/context menu action, and the `Jadeer: Run main` command.
- Quick run saves a dirty document first, opens a dedicated VS Code terminal using the configured `jadeer.toolkit.cliPath`, and executes `jadeer run <entry.jde>` with the workspace folder (or file directory) as cwd.
- Prewarm the LSP server by activating on `workspaceContains:**/*.jde` and `onStartupFinished` in addition to `onLanguage:jadeer`, so the first completion after opening a workspace is less likely to wait for server startup.

## 0.11.0

- Minimal stdio LSP server (zero npm dependencies) with JSON-RPC lifecycle, full document sync, `publishDiagnostics`.
- Language features: completion, hover, definition (single-file), documentSymbol, foldingRange.
- Native diagnostics via `jadeer check <entry> [--sema-root <root>] --json`; dirty buffers use a temporary shadow workspace (never writes the user's project tree).
- Zero-dependency VS Code LSP client with automatic restart budget, status bar, output channel and `jadeer.lsp.*` settings.
- Legacy toolkit features retained for fallback when LSP is unavailable; old diagnostics bridge disabled while `jadeer.lsp.enabled=true`.
- Extension is now maintained in its own repository/folder (`jadeer-lsp`).
