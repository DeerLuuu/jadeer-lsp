# Changelog

## 0.11.0

- Minimal stdio LSP server (zero npm dependencies) with JSON-RPC lifecycle, full document sync, `publishDiagnostics`.
- Language features: completion, hover, definition (single-file), documentSymbol, foldingRange.
- Native diagnostics via `jadeer check <entry> [--sema-root <root>] --json`; dirty buffers use a temporary shadow workspace (never writes the user's project tree).
- Zero-dependency VS Code LSP client with automatic restart budget, status bar, output channel and `jadeer.lsp.*` settings.
- Legacy toolkit features retained for fallback when LSP is unavailable; old diagnostics bridge disabled while `jadeer.lsp.enabled=true`.
- Extension is now maintained in its own repository/folder (`jadeer-lsp`).
