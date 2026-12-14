# Universal Business ERP (smartvat)

A multi-company, configurable **Universal Business ERP** for Bangladesh — serving
**Manufacturing, Service Provider, Trading, and hybrid** businesses through
company-specific configuration (not separate apps). Built for Bangladesh
**VAT / Mushak / VDS** compliance, import/export trade, inventory, production,
double-entry accounting, contract manufacturing (customer-owned material), MIS, and
Google Drive backup.

> **HR & Payroll is intentionally out of scope.** User management is included.

- **Architecture & design:** [`others/docs/ARCHITECTURE.md`](others/docs/ARCHITECTURE.md)
- **Live progress tracker:** [`others/docs/PROJECT_STATUS.md`](others/docs/PROJECT_STATUS.md)
- **API spec:** [`backend/openapi/openapi.yaml`](backend/openapi/openapi.yaml)

---

## Tech stack

| Layer | Choice |
|---|---|
| Backend | Laravel 12 (REST API), PHP 8.2 (dev) / 8.3 (prod target) |
| Auth / RBAC | Laravel Sanctum · spatie/laravel-permission (teams = companies) |
| Database | MySQL 8 (InnoDB) in production · SQLite for local dev/tests |
| Cache / Queue | Redis 7 |
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS 4 + shadcn/ui + Lucide |
| Testing | Pest (backend) · Vitest + Testing Library (frontend) · Playwright (E2E, later) |
| Precision | bcmath fixed-point money/quantity math (`Num` helper) |
| Web server | Nginx (prod) · Apache/XAMPP (local preview) |

Design principles: **modular monolith**, strict **multi-tenant isolation**
(`company_id` global scope + policy + module gate), two shared engines
(**double-entry Posting** + **Inventory Stock**) that everything posts through, and
**configurable, versioned, verified** statutory rules (nothing hard-coded).

---

## Repository layout
```
backend/   Laravel 12 REST API (modular: app/Modules/<Domain>, app/Shared)
frontend/  React 19 + TS + Vite + Tailwind SPA (navy-sidebar PLASTEX-style shell)
others/    everything else, grouped:
  deploy/  build/deploy scripts (build-local.sh for XAMPP; Ubuntu scripts)
  docs/    ARCHITECTURE.md, PROJECT_STATUS.md, (ERD/data-dictionary: later)
```

---

## Roadmap & status

Legend: ✅ done & tested · 🔜 next · ⬜ planned

### All phases complete (227 backend + 20 frontend tests green)
- ✅ **Phase 1 — Project skeleton**: Laravel + React/Vite/Tailwind, CI (GitHub Actions), `/api/health`, OpenAPI scaffold, JSON-only API middleware.
- ✅ **Phase 2 — Organization + Security + multi-tenant isolation**: companies, factories, warehouses, storage locations; users with **NID encrypted at rest + blind index**; Sanctum login; per-company RBAC; audit log; tenant isolation enforced (cross-tenant → 404/403).
- ✅ **Phase 3 — CompanyConfig (business-type engine + module gate)**: Setup via business types (manufacturing/service/trading + hybrids) & industry templates; **backend module gate** (not just menu hiding).
- ✅ **Phase 4 — Shared engines**: double-entry **PostingService** (balanced, idempotent, period-lock, reversal-only) + **StockService** (weighted-average, row-locked, no negative stock, customer-owned kept separate); trial balance; atomic per-company numbering.
- ✅ **Phase 5 — MasterData + Inventory ops**: products/categories/units; receipt / issue / transfer / adjustment — atomic across both engines; **Inventory↔GL reconciliation**.
- ✅ **Phase 6 — Purchase (Local)**: supplier → PO → GRN (stock+GL) → purchase invoice (material/service → AP) → payment; supplier ledger & outstanding (party-tagged AP lines).
- ✅ **Phase 7 — Purchase Import + Landed Cost**: FX shipments; **landed-cost allocation** (quantity/weight/volume/value basis, recoverable excluded, idempotent); import receive at landed cost → GL reconciled.
- ✅ **Phase 8 — Sales (Local)**: customer → sales invoice (Dr AR / Cr Revenue) → **delivery challan** (separate document; stock out at avg cost + COGS; partial deliveries) → customer receipt → sales return/credit note; customer ledger & outstanding.
- ✅ **Phase 9 — Sales Export + FX**: export invoice in foreign currency (AR/revenue in base currency at the rate) → realization booking **exchange gain/loss** between invoice and realization rates.
- ✅ **Phase 10 — Manufacturing**: BOM (versioned, input-output coefficient) + production orders; material issue → **WIP** (Dr WIP / Cr Inventory at avg cost); finished-goods receipt at WIP/qty cost (Dr Inventory / Cr WIP, WIP nets to zero); yield loss absorbed into unit cost.
- ✅ **Phase 11 — Accounting completion**: manual journal entry + reverse, fund transfer, cost centers, chart-of-accounts management, period open/close/lock; **Profit & Loss**, **Balance Sheet** (balances), cash/bank book, trial balance; domain errors return 422.

- ✅ **Phase 12 — Fixed Assets**: categories (with GL accounts), acquisition (Dr Asset / Cr cash·bank·payable), straight-line monthly depreciation (Dr Expense / Cr Accumulated), idempotent per asset+month.
- ✅ **Phase 13 — VAT / Mushak + Mushak 9.1 Note-number mapping engine**: rate/transaction-type/treatment/note masters + configurable, versioned, effective-dated, **practitioner-verified** note mappings; classifier where VAT rate alone never determines the note; **unmapped → "review required", never a guessed Note Number**; note-wise summary, unmapped report, input/output registers.

- ✅ **Phase 14 — VDS (VAT Deduction at Source)**: configurable, verified rules (no hard-coded rate); deduction (Dr AP / Cr VDS payable), certificate, treasury deposit, deducted-vs-deposited reconciliation.
- ✅ **Phase 15 — Contract Manufacturing / Job Work**: customer-owned material custody via the stock engine (owner=customer, never company inventory/asset, no GL for custody); processing invoice charges the conversion **service**, not goods; material reconciliation.

- ✅ **Phase 16 — Reporting engine**: one `ReportDefinition` → JSON / HTML / PDF (dompdf) / XLSX (PhpSpreadsheet) via a reusable engine; secured, tenant-scoped report route; files streamed, never at public URLs.
- ✅ **Phase 17 — MIS dashboards + Approval Center**: executive KPIs (revenue, net profit, receivables, payables, VDS payable, stock value, cash/bank, pending approvals, unmapped VAT) and a pending-approvals feed.

- ✅ **Phase 18 — Backup / restore**: `backup:run` every 20 min; dump → gzip → AES-256 encrypt → checksum → upload → **verify**; 30-day retention that never deletes the last good backup; restore round-trip; local + Google-Drive (stub) drivers; Backup & System Health endpoints.
- ✅ **Phase 19 — Hardening + deployment**: security-headers middleware, login rate-limiting, Ubuntu install/nginx/systemd/restore scripts, `DEPLOYMENT.md` + `PRODUCTION_CHECKLIST.md`, and an end-to-end acceptance test (procure → produce → sell → reconciled & balanced).

### Review fixes (2026-12-14)
- ✅ **Security**: backups are super-admin only (gates + seeder); SMTP password encrypted at rest and never returned by the API; enabling 2FA needs the password; Sanctum tokens expire (`SANCTUM_EXPIRATION`, default 720 min); maker-checker on VAT note mappings, VDS rules and price declarations; demo seeder refuses production and has no fixed password (`erp:create-admin` creates the first live admin); `mysqldump` password passed through a temp option file.
- ✅ **VAT / SD on invoices**: sales invoice lines carry SD % and VAT % (SD on value, VAT on value + SD, Mushak 6.3); output VAT / SD payable posted to their own accounts; purchase invoices post input VAT (rebatable) or expense it (non-rebatable); returns reverse VAT at the invoice rates; export must be zero-rated. Run `php artisan migrate` on existing companies (adds columns and the output VAT 2100, SD 2110, input VAT 1250, non-rebatable VAT 5400 accounts).
- ✅ **Mushak 6.3** printable tax invoice, invoice list, and a **Mushak 9.1 summary** (output, SD, input, net payable) — the summary is not the full official 9.1 form.
- ✅ **Accounting fixes**: reversal re-locks the entry and keeps party tags; posting outside every period is refused; system documents cannot be reversed from manual journal; half-up rounding; no stock value residue on full issue; deliveries and returns capped by invoiced/delivered quantity and checked against the customer; returns re-enter stock at delivered cost.
- ✅ **Products**: LIFO removed; costing method cannot change and product cannot be deleted once stock moved. CSV import handles quoted fields and BOM.
- ✅ **Frontend**: routes lazy-loaded (largest chunk ≈ 413 KB instead of one 1 MB bundle), oxlint clean, 14 Vitest tests.
- ✅ **Auth cookie**: the SPA token lives in an httpOnly, SameSite=Strict cookie (honoured only on XHR requests), never in localStorage; API clients get a token in the body with `issue_token=true`. If the SPA is ever served from a different origin than the API, CORS must allow credentials.
- ✅ **Full Mushak 9.1 return form** (`/print/mushak-9-1`, `GET /api/vat/return-form`): parts, note numbers, titles and order come from the company's note master; each note shows value, SD and VAT; unmapped lines and unverified notes keep it as DRAFT with the reasons listed; net VAT/SD per the ledger.
- ✅ **Practitioner verification**: new `vat.verify` permission and `vat-practitioner` role; notes start unverified, need a legal reference, and are verified by a different user; a mapping can be approved only by a verifier and only to a verified note; editing a note sends it back for review; `GET /api/vat/verification-queue` lists pending work. The verification itself must still be done by a qualified VAT practitioner.
- ✅ **Customer & supplier profiles** (Master Data → Customers / Suppliers → click a name): contact details, outstanding / invoiced / returned / received or paid, and tabs for every document. Customer: sales invoices (with Mushak 6.3 print), delivery challans, sales orders, returns, receipts, job work orders, processing invoices. Supplier: purchase challans (the supplier's challan number recorded on the GRN), purchase invoices, GRNs, purchase orders, returns, payments. Each row expands to its lines.
- ✅ **Contract manufacturing (Job Work) completed**: every custody movement is a numbered document (receipt JWR-, consumption JWC-, production output JWO-, delivery JWD-) with customer challan, vehicle and note; production output brings finished goods into customer-owned custody and consumes the inputs used; delivery prints as the Mushak-6.4 challan; custody report per customer and product; orders can be completed; processing invoice takes VAT (output VAT + 9.1 classification as `service_sale`) and defaults the rate from the contract.
- Tests: **227 backend (Pest) + 20 frontend (Vitest)** green.

### Frontend (PLASTEX UI)
- ✅ Login + auth guard + company switcher; navy sidebar with 18 modules + submenus + bottom items; topbar.
- ✅ Executive dashboard matching the PLASTEX reference (business-type selector, 8 KPI cards, Recharts trend/production charts, category donut, inventory/top-customer/recent/approval tables) fed by `GET /mis/dashboard`.
- ⬜ Per-submenu module CRUD screens — placeholders for now; the APIs are implemented and tested.

### Cross-cutting (as phases land)
- ⬜ Frontend module UIs (login screen, company switcher, auth-connected dashboards, per-module screens) — the SPA is currently a navigable shell; API is built first.
- ⬜ ERD + data dictionary documents; full OpenAPI coverage per module.

See [`others/docs/PROJECT_STATUS.md`](others/docs/PROJECT_STATUS.md) for the detailed per-phase checklist.

---

## What works today (API)

Procure-to-pay and inventory are functional end-to-end with full accounting:
companies & users, business-type/module configuration, chart of accounts & periods,
products, suppliers, local & import purchases, goods receipt, invoicing, payments, and
stock operations — every stock movement reconciles to the Inventory GL account and the
trial balance always balances. 227 automated backend tests cover these paths.

---

## Local development

### Backend (`backend/`)
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed      # SQLite by default for dev
php artisan serve               # http://127.0.0.1:8000
./vendor/bin/pest               # run tests
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev                     # http://127.0.0.1:5173
npm run build                   # type-check + production build
npm run test -- --run           # Vitest
```

### Browse via XAMPP (Apache) at `/irlvat`
Apache serves the whole app (SPA + API) at `http://localhost/irlvat` and
`http://<server-ip>/irlvat`. Rebuild the SPA into Laravel after frontend changes:
```bash
bash others/deploy/build-local.sh
```

**Demo login (local only):** `php artisan db:seed --class=DemoSeeder` creates the
super-admin `admin@irlbd.com` and demo companies ACME (manufacturing), BETA (trading) and
GAMMA (services). The password comes from `DEMO_PASSWORD` in `.env`, or is generated and
printed once. The demo seeder refuses to run in production; a live server starts with
`php artisan erp:create-admin you@company.com`. Seed data uses fake values only.

---

## Compliance note
This is a Bangladesh-focused ERP. No statutory VAT/Mushak/VDS/customs rate, threshold,
Mushak 9.1 Note Number, note-to-subform mapping, filing deadline, or export-document
requirement is hard-coded or invented anywhere. All such rules are modeled as
**configurable, versioned, effective-dated data** that must be entered and approved by a
**qualified Bangladesh VAT/tax practitioner** before production use. Unmapped
transactions are flagged for review — never silently classified into a guessed return
line.

---
🤖 Built incrementally with [Claude Code](https://claude.com/claude-code) — phase by
phase, each phase shipped only with passing tests.
