# Coin Vault Hub — Engineering TODO & Status

## Completed (v1.0 Feature Set — Phases 0–6)

- [x] **Phase 0 — Foundation:** TypeScript `strict` + React 18 + esbuild setup (`isDesktopOnly: false`), GitHub Actions BRAT release workflow, integer-cents money math, credit card billing cycle engine, bilingual PT-BR/EN YAML parser, safe `processFrontMatter` writer, i18n (`pt-BR` / `en`) + multi-currency (`BRL` / `USD` / `EUR`), Back/Forward navigation stack (`Alt+←/→`, Mouse4/5), Privacy Mode (`P`), WCAG dynamic bank accent theme, generic `#demo-coin-vault` sample generator/remover.
- [x] **Phase 1 — Overview & Monthly Close:** Full-width 3-column Bento Grid, 4-KPI hero, expandable bills/invoices with paid toggle & manual invoice adjustments, Personal vs. Third-Party Donut chart + WhatsApp settlement summary copy, Category breakdown, Upcoming financial reliefs, inline Account balances, Goals snapshot, and 5-tab Quick Add modal (`N`) with product image upload/`Ctrl+V` paste.
- [x] **Phase 2 — Expenses, Installments, Comics/Manga & Studio Modal:** 2-level filter dock (auto-hides empty groups), installments grouped by card with progress & end month, annualized subscriptions, dedicated Comics/Manga collections (supporting both ongoing & finite installment runs), Fixed & Loans section, Studio detail modal (locked view → Edit, fullscreen Lightbox, 2-click trash).
- [x] **Phase 3 — 12-Month Cashflow Projection & Simulator:** Rolling 12m / Calendar year matrix, Consolidated / Personal / Third-Party lenses, responsive SVG cashflow chart (`ResizeObserver`), expandable card accordions, relief markers, and Simulator modal (`S`) with 0%/Tabela Price installment overlay + weighted bill splitter + draft note saving.
- [x] **Phase 4 — Card Limits & Savings Goals:** Card Limits tab with Auto/Manual hybrid tracking, Best Card Today calculator, and inline adjustment drawer. Savings Goals tab with ETA, linked Wishlist project coverage, and 1-click Deposit/Withdraw modal (appending dated entries to `## Histórico de Aportes` + optional account sync).
- [x] **Phase 5 — Wishlist, Purchase Projects & Achievements:** 3 sub-tabs (Wishlist, Purchase Projects, Yearly Achievements timeline), Cards/List toggle, fits-monthly-surplus indicator, linked Goal coverage, and `Bought it!` conversion flow (optionally creating a card installment with product photo/link).
- [x] **Phase 6 — Loan Prepayment Engine, Importer, Bases, Wrapped & Backup:**
  - Compound pro-rata loan prepayment simulator (`PV = PMT / (1 + i)^(days/30)`), 2-quote rate calibrator, front (`parcelas_pagas`) vs. back (`parcelas_antecipadas`) prepayment, payroll-deducted loan (`descontado_em_folha`) with automatic post-payoff income boost in 12m projection, and weekend previous-business-day shift (`dia_util_anterior`).
  - Spreadsheet TSV/CSV paste importer (`ImportModal`) with `current/total` installment auto-backdating and live preview.
  - 1-click Obsidian Bases `.base` view generator (5 native `.base` files in configured folder).
  - Annual Finance Wrapped (`AnalyticsModal`) with year switcher and Markdown export.
  - Settings JSON backup/restore and Excel-ready UTF-8 BOM CSV exports.
- [x] **Verification:** `npm run typecheck` (0 errors), `npm test` (33/33 unit tests passing, incl. PT-BR/EN parity & pure `src/data/` check), `npm run build` + `node --check main.js`, live Obsidian CLI reload & visual screenshot QA (0 errors).

## Pending for Release v1.0.0

- [ ] Real-world usage validation pass across desktop & mobile viewport widths.
- [ ] Organize atomic Conventional Commits on `feat/foundation`, merge `--no-ff` into `develop`, and delete `feat/foundation`.
- [ ] Bump SemVer `0.1.0` → `1.0.0` in `manifest.json`, `package.json`, and `versions.json`.
- [ ] Merge `develop` → `main` (`--no-ff`), create annotated tag `1.0.0` (without `v` prefix), and verify BRAT GitHub Release artifacts (`main.js`, `manifest.json`, `styles.css`).

## Post-v1.0 Roadmap

- [ ] **v1.1 — Bank Automation & UX:** Bank statement OFX/CSV reconciliation importer, due-date calendar view, guided month-rollover check-in wizard.
- [ ] **v1.2 — Investments & Dividends (Opt-in Module):** Portfolio tracking (REITs, stocks, fixed income), monthly dividend matrix, Yield on Cost, and optional opt-in market quotes via `brapi.dev`.
