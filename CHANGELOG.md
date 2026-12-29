# Changelog

## 0.18.0

- Add an auto-import quick fix for missing standard-library APIs. Compiler `UndefinedName` diagnostics for a known std API now offer `Import <name> from std.<module>` (for example `Import is_dir from std.fs`).
- The quick fix extends an existing `from std.<module> import ...` line, otherwise inserts a new import line after the import group (or at the top when no imports exist); names exported by multiple std modules offer one action per module; CRLF/LF is preserved; already-imported names are not offered again.
- Expose the quick fix through a VS Code CodeActionProvider registered by the extension (the stdio LSP server protocol surface is unchanged). New `lsp/stdImports.js` contains the pure edit builder.

## 0.17.0

- Sync `src/vscode/tokenLists.js` with the current [stdlib docs](https://deerluuu.github.io/jadeer-docs/docs/stdlib/): all 13 modules and 84 APIs are now available for completion, hover and import completion.
  - `std.fs`: add `list_dir`, `exists`, `is_dir`, `is_file`, `mkdir`, `remove`, `rename`, `temp_dir`, `temp_file`, `temp_directory`, `walk`, `copy_file`, `copy_tree`.
  - `std.env`: add `get`, `has`, `get_or`; `std.io`: complete all stdin/stdout/stderr helpers; `std.time`: `unix_ms`, `monotonic_ms`.
  - Add full `std.json`, `std.path`, `std.process`, `std.log`, `std.random` catalogs and `std.async.sleep` / `yield_now`; correct `std.async.spawn[T](task: Task[T]) -> void`.
- Add `abs`, `min`, `max` builtins, correct `range(stop) | range(start, stop)` documentation, and highlight these builtins in the TextMate grammar.
- Hover now resolves `std.<namespace>.<name>` against the exact namespace and prefers container/signal methods for member access, so new names such as `std.env.get` / `std.fs.remove` do not shadow `Dictionary.get` / `Set.remove`.
- Top-level completion de-duplicates names shared by multiple std modules (e.g. `write_bytes` in `std.fs` and `std.io`); namespace-qualified and import completions still expose each module's own entry.

## 0.16.0

- Support the expanded `jadeer.json`: quick actions receive the new default template (`name`, `description`, `semaRoot`, `entry`, `build.outDir`, `build.artifactName`, `run.maxSteps`) and keep its defaults intact.
- Quick `Run main` / `Build Main` / `Check Main` no longer always pass `--sema-root`: when a manifest is found, the native CLI discovers it itself, so `semaRoot`, `entry`, `build.*` and `run.maxSteps` all remain effective. Without a manifest the previous explicit root detection is kept.
- `New Project` / `Init Project` success messages mention `main.jde + jadeer.json` and open the manifest-declared `entry` (falling back to `main.jde`).
- LSP project-root probing now prefers a valid `jadeer.json` `semaRoot` (resolved relative to the manifest directory) before the import / `main.jde` heuristics.
- `textDocument/documentSymbol` now prefers the compiler's stable `jadeer symbols <entry> --stdout` JSON for saved manifest projects, mapping it to nested LSP DocumentSymbols. Unsaved buffers, CLI failures and non-manifest files fall back to the in-process JS analyzer.
- Added regressions for async/await, `signal` and generic-type files not crashing LSP feature handlers, and for reading diagnostics from the latest native `jadeer check --json`.

## 0.15.0

- Automatically pass project-mode `--sema-root <root>` for `Run main`, `Build Main` and `Check Main`.
- Project root detection: nearest `jadeer.json` (`semaRoot`, resolved relative to the manifest; default manifest directory) → nearest ancestor containing `main.jde` → entry directory.
- Add optional `jadeer.json` project configuration support for custom source roots; no CLI flag needs to be typed in the VS Code terminal.

## 0.14.0

- Add quick CLI actions: `Jadeer: New Project` (`jadeer new <path>` with path prompt), `Jadeer: Init Project` (`jadeer init <dir>`), `Jadeer: Build Main` and `Jadeer: Check Main` (save dirty buffer, then run the configured CLI on the active `.jde` file).
- `new`/`init` report success/failure from the CLI exit code and offer to open the created/initialized `main.jde`; `build`/`check` show CLI failure details.
- Add Build Main / Check Main buttons to the editor title action group.

## 0.13.0

- Fix `Jadeer: Run main` terminal closing immediately when the program exits: the terminal now runs the default interactive shell and sends the quoted `jadeer run <entry>` command to it, instead of making `jadeer.exe` itself the terminal process. The shell prompt returns and the terminal remains open with output/errors visible.
- Reuse the existing live `Jadeer Run` terminal for subsequent runs (no duplicate terminal per run); create a new one only after the terminal is closed or its process has exited. Each run first changes to the current workspace/file directory.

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
