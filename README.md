# 🪙 Coin Vault Hub

A modern, 100% **Markdown-first**, offline-first personal finance hub plugin for **Obsidian**, fully compatible with **Obsidian Bases** and **BRAT** (`isDesktopOnly: false`).

## Features

- **Overview & Monthly Close:** Real-time net balance, expandable credit card bills and fixed expenses with paid/pending toggles, manual invoice adjustments, **Personal vs. Third-Party** splitting with WhatsApp summary copy, category breakdown, and upcoming installment reliefs.
- **Expenses, Installments & Collections:** Automatic installment progress (`current/total`, remaining debt, end month), recurring subscriptions (monthly + annualized), dedicated **Comics & Manga** collections (ongoing or finite plans), and a Studio detail modal with product photos, links, and Lightbox preview.
- **Loans & Discounted Prepayment:** Compound pro-rata prepayment simulator ($PV = PMT / (1+i)^{\Delta d/30}$), 2-quote monthly rate calibrator, front vs. back prepayment rules, weekend previous-business-day adjustment, and payroll-deducted loan tracking with automatic future income relief in the 12-month projection.
- **12-Month Cashflow Projection & Simulator:** Rolling 12m or calendar-year interactive matrix, responsive SVG chart, Consolidated / Personal / Third-Party lenses, live installment simulator (0% or Tabela Price), and weighted bill splitter.
- **Card Limits & Savings Goals:** Hybrid Auto/Manual credit limit tracking, *Best Card Today* grace-period indicator, savings goals with ETA, linked Wishlist project coverage, and 1-click Deposit/Withdraw logging.
- **Wishlist, Purchase Projects & Achievements:** Visual product cards with images & store links, multi-item purchase projects, yearly achievements timeline, and 1-click *Bought it!* conversion into a card installment.
- **Spreadsheet Importer, Obsidian Bases & Annual Wrapped:** Paste TSV/CSV rows straight from Excel, generate 5 native `.base` views in 1 click, view/export your **Annual Finance Wrapped**, and back up settings (JSON) or export data (CSV).
- **Shared UX & Accessibility:** Back/Forward navigation (`Alt+←/→`, Mouse4/5), Privacy Mode (`P`), Quick Add (`N`), Simulator (`S`), i18n (`PT-BR` / `EN`), multi-currency (`BRL` / `USD` / `EUR`), and dynamic bank accent theming.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Gitflow Workflow

- **`main`:** stable releases (annotated SemVer tags without `v` prefix, e.g. `1.0.0`)
- **`develop`:** active integration branch
- **`feat/*` / `fix/*`:** short-lived branches created from and merged back into `develop`

See [TODO.md](TODO.md) for current implementation status and upcoming milestones.
