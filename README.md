# SigmaSpend

A modern local personal finance tracker.

**SigmaSpend** is built with a decoupled, API-first architecture. The project is split into a **React (Vite)** frontend and a **Python (FastAPI)** backend. The name draws inspiration from the mathematical summation symbol (Σ), representing the precise aggregation of financial data.

---

## Features

- **Overview** — the month at a glance: spent, income, net and uncategorised count, a 12-month spending chart, where the money went, budgets and the latest transactions; every figure links through to the matching transactions. Spending is counted net per category: paybacks filed in the same category lower it, and both sides of a transfer between your accounts cancel out
- **Import** — import CSV/PDF bank statements from any page via the sidebar's *Import statement* button. When it finishes, the pop-up links straight to just the transactions that import added (or just its uncategorised ones), ready to categorise
- **Transactions** — search (press `/`), filter and sort, with filters kept in the URL so views can be bookmarked and shared; money in / out / net totals for everything matching the filters; change a category straight from its chip (with Undo); bulk categorise, delete, export to CSV, re-run rules or assign a holiday
- **Transaction panel** — open any transaction to view, edit or add it in one side panel: step through the page with ←/→, assign a holiday (with a suggestion when the date falls within a trip), and see *More like this* — the newest similar transactions, the last 12 months' total and monthly average
- **Automation Rules** — keyword rules that auto-categorise transactions on import. Make one from the transaction panel with a suggested, editable keyword and a live preview of what it would match, optionally filing the matching uncategorised transactions straight away; add, edit, search and delete them in Settings → Rules; re-running rules only fills in uncategorised transactions
- **Budget** — split your take-home pay 60/30/10 into Needs, Wants and Savings and see how each month measured up (Savings counts what you moved into savings), with your own target per bucket if you prefer; set a monthly budget and bucket per category or subcategory, or one budget for a whole category with subcategories (shown on the Overview too); switch between a month, a whole year or a range of months, with the view kept in the URL; click any amount to see its transactions. Each month is measured against the take-home pay you had then (from your pay history on the Pay page, shown here read-only), so a pay rise doesn't rewrite past months
- **Holidays** — trips coming up and past trips, each with its total, cost per night and a breakdown of where the money went (reimbursements netted off); headline figures across all trips; add and edit trips in a dialog with a searchable flag picker that suggests a flag from the destination
- **Purchase check** — before you buy something, enter its price to see how many hours of work it costs (from your take-home pay and hours worked, with your hourly pay before and after tax), what the money could grow to by retirement if you invested it instead (at a yearly return you choose, up to the retirement age you set), and its cost per use over the years and how often you expect to use it. It shows your pay, hours and hourly rates read-only from the Pay page, with a link to change them there; your expected return and retirement date are summed up in one line under the item, with Change to edit them
- **Pay** — your pay now (take-home, before tax, tax and deductions, hourly pay and hours a week, with the change since your last pay rise), a *Pay received* chart of the money that actually came in each month to the categories you choose as pay (for example Income › Salary and Freelance), stacked by source (biggest first) and compared with the take-home your pay history expected (click a bar to see its transactions), and your full pay history: add a pay change from any month, edit or remove one. Each pay applies from its month until the next change, so the Budget page shows each month against the pay you had then
- **Investments & savings** — links at the top (Accounts, Over time, Deposits, Projections) jump to each part of the page and stay in view as you scroll, and each part has a one-line summary with *How this works* for the details. On a phone, the tables drop their less important columns so each balance and amount stays on screen. Add your investment and savings accounts (an ISA, a pension, a savings account…), kept apart from your bank accounts, each with a provider and a type (investments or cash savings). *Update balances* asks for what each open account is worth on a date, starting from its last balance, with a running total; skip any you didn't check and they keep their last balance. When your latest balances are over a month old, a note at the top of the page says how long ago you last updated them, with a button to update them now. *Your accounts* lists each one, split into investments and cash savings, with its balance, when you last updated it (in amber, with how long ago, once it's over a month old) and the change since the time before, totalled for investments, cash savings and overall; close an account to keep its history without being asked for it again. *Growth* shows how much each account has grown since its first balance, as a percentage and in pounds, not counting the money you put in from its linked transactions (shown once the account has words that link them). Each row's Edit and Delete buttons appear when you point at or tab into the row (they're always shown on touch screens). Give an account the words its transactions mention (*Transactions mentioning*, for example `VANGUARD` or a payment reference) to link those transactions to it; the dialog shows how many transactions the words match, with the latest few. *New group* puts accounts together under a name you choose (for example Retirement: a pension and an ISA), and an account can be in as many groups as you want; you can also tick an account's groups when you add or edit it. *Your accounts* then lists your accounts under their groups, each with its total and the change since last time, a ✏️ to rename the group in place, and Edit and Delete for the group, then any not in a group (an account in two groups is listed under both and counted once in the totals); switch to *By type* to see your investment and savings accounts apart again, each with its own total and change. Tiles show the latest totals and the change since last time, with the total's change split into money put in and growth; *Balances over time* charts the totals on each date you updated, shown by type, by account (balances you didn't update that day shown in grey, and each change split into the money put in to that account from its linked transactions and growth) or by group (split the same way), with a table that splits each change into money you put in (from your transactions, less anything you took out) and growth, shows what an account you added later already held separately from both, and lets you edit or remove a date. *Deposits & Withdrawals* starts with the categories that count as investing and saving (suggested from your category names and the Savings bucket until you choose them; *Change categories* to pick others) and two tiles: the average you put in to investing and to saving each month over the period you choose, after any withdrawals, with a transfer between your own accounts counted once. Those averages also fill the *Putting away a month* tile and are where *Projections* start; click a tile to show only its transactions. It then lists every transaction in those categories, with its date, account, category and the investment or savings account it's linked to (filter by an account or a group, or show those not linked): money out of a bank account as a deposit, money in as a withdrawal, with totals and the net put in. The totals come first; then a table totals the deposits, withdrawals and net put in for each linked account (and those not linked), or for each group from its accounts' transactions; click a name to list only its transactions. A transaction not linked to an account has a *Link…* button: choose the account it went to and the words from its description to add to that account (the dialog shows what they'd link), so others like it link too. A transfer between two of your own accounts (the same amount and category leaving one and arriving in the other within 5 days) is shown once, with the account it went to, and isn't counted as a withdrawal; choose the last 6 or 12 months or all time, and open the same list on the Transactions page. *Projections* shows what your balances could grow to over any number of years (or until you retire), at a yearly return and interest on cash you set, starting from your monthly averages; change the monthly amounts to try other plans (a minus amount takes money out, stopping at £0), with a table of what you'd have put in and what would be growth
- **Settings** — accounts, categories, rules, backups and logs in one tabbed page. Each tab is a card with its main action at the top right; adding and editing happen in dialogs like the rest of the app, with edit and delete buttons that appear as you hover a row. Picking a bank fills in its usual statement layout and column headings; adding a subcategory starts from its parent's row; editing a rule shows how many transactions its keyword matches as you type
- **Database Backups** — a copy of the database is saved every time SigmaSpend stops; make one any time from Settings → Backup; keeps the last 30 copies
- **Logs Viewer** — structured log browser with level and module filters


---

## Screenshots
*Data shown in these screenshots is fictional and for illustrative purposes only.*
To recapture them, run the dev app (`make dev`) with the sample data, then `node scripts/take-screenshots.js` (needs `npm install` in `scripts/` once).

<p>
  <img src="docs/screenshots/01-overview.png" width="49%" alt="Overview: the month's spending, income and net, a 12-month spending chart and where the money went" />
  <img src="docs/screenshots/04-ledger.png" width="49%" alt="Transactions: search, filters, money in and out totals and the transaction table" />
</p>

<p>
  <img src="docs/screenshots/05-transaction-panel.png" width="49%" alt="Transaction panel: a coffee purchase with its details and More like Starbucks, showing the 12-month total and recent visits" />
  <img src="docs/screenshots/06-rule-builder.png" width="49%" alt="Editing a transaction and making a rule, with a live preview of the transactions the keyword matches" />
</p>

<p>
  <img src="docs/screenshots/02-budget-planner.png" width="49%" alt="Budget: September's spending against that month's take-home pay (read-only, with a link to the Pay page), split into Needs, Wants and Savings against their targets, with spending per category" />
  <img src="docs/screenshots/03-holiday-analytics.png" width="49%" alt="Holidays: headline trip figures, and each trip's total, cost per night and spending by category" />
</p>

<p>
  <img src="docs/screenshots/00-import.png" width="49%" alt="Import bank statement dialog" />
  <img src="docs/screenshots/07-settings-rules.png" width="49%" alt="Settings: the Rules tab, with a search box and a table of keywords, where each looks and the category it files into" />
</p>

<p>
  <img src="docs/screenshots/08-purchase-check.png" width="49%" alt="Purchase check: a £249.99 item costs 8 hours 14 minutes of work, could grow to £2,558 by retirement, and costs £1.60 per use, with a one-line investing and retirement summary under the item and your pay from the Pay page (read-only) alongside" />
  <img src="docs/screenshots/09-pay.png" width="49%" alt="Pay: today's take-home, before-tax and hourly pay, and a Pay received bar chart of monthly pay by source against the expected take-home, which steps up at a July pay rise" />
</p>

<p>
  <img src="docs/screenshots/10-investments.png" width="49%" alt="Investments and savings page: a note that balances were last updated 12 weeks ago, links to each section, tiles for investments (£21,286), cash savings (£10,727) and the total (£32,014, up £946: £800 put in and £146 growth), then Your accounts by group with out-of-date dates in amber and each linked account's growth, such as +5.1% for the Stocks and Shares ISA" />
  <img src="docs/screenshots/11-investment-history.png" width="49%" alt="Balances over time shown by account: a stacked chart of a Stocks and Shares ISA, a workplace pension and easy-access savings, with a table of each date where each balance shows the money put in from linked transactions and the growth, and balances carried forward are grey" />
  <img src="docs/screenshots/12-investment-deposits.png" width="49%" alt="Deposits and Withdrawals: the suggested investing and saving categories, tiles for £150 invested and £375 saved a month on average over the last 12 months, then £6,300 deposited and nothing withdrawn over 15 transactions, totals by account, and a table of transfers with the account each is linked to" />
  <img src="docs/screenshots/13-investment-account-links.png" width="49%" alt="Editing the Stocks and Shares ISA: its two groups ticked, the words its transactions mention (Investment Transfer), and a preview showing they link 6 transactions and the latest five" />
</p>

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 (Vite) |
| Backend | Python 3.11, FastAPI, SQLAlchemy 2.0 |
| Database | SQLite (via Alembic migrations) |
| PDF Parsing | pdfplumber |
| AI Classification | Ollama (Llama 3 / Mistral) — optional |
| Backend Testing | pytest, pytest-asyncio |
| Frontend Testing | Vitest, React Testing Library |

---

## Project Structure

```
sigmaspend/
├── start.sh                          # Starts backend and frontend as background daemons
├── stop.sh                           # Graceful shutdown script
│
├── frontend/                         # React (Vite) application
│   └── src/
│       ├── api/                      # Centralised Axios API client
│       ├── app/                      # Routes, layout (sidebar), shared app data
│       ├── pages/                    # Overview, Transactions, Budget, Holidays, Purchase check, Pay, Investments, Settings
│       ├── components/               # Shared UI components (form dialog, modals, category picker, toasts, Settings panel)
│       ├── features/
│       │   ├── analytics/            # Charts and summary views
│       │   ├── dashboard/            # Overview dashboard cards and charts
│       │   ├── automation/           # Rules tab: rule list, add/edit dialog with a live match count
│       │   ├── backup/               # Database backup UI
│       │   ├── bank-accounts/        # Accounts tab: account list and add/edit dialog
│       │   ├── budget/               # Budget: 60/30/10 plan, category budgets, month / year / range views
│       │   ├── categories/           # Categories tab: categories, subcategories and add dialog
│       │   ├── holidays/             # Trips: cards with spending breakdowns, add/edit dialog, flag picker
│       │   ├── ledger/               # Transactions table, filters, bulk actions, transaction panel, rule builder
│       │   ├── pay/                  # Pay: today's pay tiles, pay-received chart by source, pay history editor
│       │   ├── investments/          # Investments & savings: accounts and balances, groups, totals over time by type / account / group, monthly contributions, projections
│       │   ├── purchase-check/       # Purchase check: work-hours, missed growth and cost-per-use calculator
│       │   └── logs-viewer/          # Structured log browser
│       ├── styles/                   # Global CSS
│       └── utils/                    # Date formatters, category helpers
│
└── backend/                   # FastAPI backend
    ├── app/
    │   ├── main.py                   # App entrypoint, exception handlers, router registration, scheduler startup
    │   ├── middleware.py             # CORS + HTTP request/response logging middleware
    │   ├── exceptions.py             # Domain exception hierarchy (NotFoundError, ConflictError, etc.)
    │   ├── api/endpoints/
    │   │   ├── accounts.py           # Bank account CRUD
    │   │   ├── backup.py             # Backup trigger and list
    │   │   ├── banks.py              # Bank profile list (from banks.yaml)
    │   │   ├── budgets.py            # Budget limits per category
    │   │   ├── bucket_budgets.py     # Per-bucket (Needs/Wants/Savings) budget limits
    │   │   ├── categories.py         # Category management
    │   │   ├── expenses.py           # Expense CRUD, bulk actions, analytics
    │   │   ├── holidays.py           # Holiday CRUD
    │   │   ├── income.py             # Planning settings (expected return, date of birth, retirement age, pay / investing / saving categories)
    │   │   ├── investments.py        # Investment accounts, account groups, balances by date, and the Investments page summary
    │   │   ├── logs.py               # Log file browser
    │   │   ├── pay_periods.py        # Pay history (take-home, before-tax pay, hours from a month on)
    │   │   ├── rules.py              # Automation rule engine
    │   │   └── upload.py             # CSV / PDF statement upload
    │   ├── core/
    │   │   ├── config.py             # Environment config (pydantic-settings)
    │   │   └── logging_config.py     # Structured JSON logging
    │   ├── database/
    │   │   ├── session.py            # SQLAlchemy engine and session factory
    │   │   └── seeder.py             # Dev data seeder
    │   ├── models/                   # SQLAlchemy ORM models
    │   ├── schemas/                  # Pydantic request/response schemas
    │   └── services/
    │       ├── account.py            # Bank account business logic
    │       ├── analytics.py          # Multi-tier aggregation queries
    │       ├── backup.py             # SQLite backup (safe live copy + pruning)
    │       ├── bank.py               # Bank profile loader (banks.yaml)
    │       ├── bucket_budget.py      # Bucket budget logic
    │       ├── budget.py             # Category budget logic
    │       ├── category.py           # Category management logic
    │       ├── expense.py            # Expense query and creation logic
    │       ├── holiday.py            # Holiday logic
    │       ├── income.py             # Planning settings logic
    │       ├── investment.py         # Investment accounts, groups and balances, totals over time, monthly contributions, money put in vs growth
    │       ├── log.py                # Log file reader and filter
    │       ├── pay_period.py         # Pay history: set pay from a month, find the pay in effect
    │       ├── rule.py               # Automation rule logic
    │       ├── utilities.py          # Shared helpers (date parsing etc.)
    │       └── ingestion/            # Statement upload pipeline
    │           ├── upload.py         # UploadService — orchestrates file ingestion
    │           ├── parser.py         # CSV statement parser
    │           ├── pdf_parser.py     # PDF spatial layout parser
    │           └── classifier.py     # Rule-based + Ollama AI categorisation
    ├── alembic/                      # Database migration scripts
    ├── tests/                        # pytest test suite
    └── requirements.txt
```

---

## Database Schema

### `bank_accounts`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `account_name` | String | User-facing name |
| `bank_name` | String | Bank display name |
| `amount_style` | String | `single_column` or `split_columns` |
| `invert_amounts` | Boolean | Flips direction for credit cards |
| `mappings` | JSON | CSV header names, pdf_regex, bypass keywords |
| `is_active` | Boolean | Soft-delete flag |

### `expenses`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `date` | Date | Transaction date |
| `amount` | Float | Absolute value |
| `is_income` | Boolean | `true` = income, `false` = expense |
| `description` | String | Raw merchant/description text |
| `notes` | String | Optional user notes |
| `category_id` | Integer FK → `categories` | `NULL` = Uncategorized |
| `account_id` | Integer FK → `bank_accounts` | |
| `holiday_id` | Integer FK → `holidays` | `NULL` = not assigned; `SET NULL` on holiday delete |
| `transaction_hash` | String (unique) | Deduplication fingerprint |

### `categories`
Self-referential, two-level hierarchy (parent → subcategory).

| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `name` | String (unique) | Category name |
| `icon` | String | Emoji icon |
| `bucket` | String | `50_needs`, `30_wants`, or `20_savings` |
| `parent_id` | Integer FK → `categories` | `NULL` = top-level |

### `holidays`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `name` | String | Trip name |
| `destination` | String | Optional destination |
| `start_date` | Date | |
| `end_date` | Date | |
| `notes` | String | |
| `flag` | String | Country flag emoji |

### `budgets`
| Column | Type | Description |
|---|---|---|
| `category_id` | Integer FK (unique) | One budget per category |
| `amount` | Numeric(10,2) | Budget limit |
| `period` | String | `monthly` or `yearly` |

### `bucket_budgets`
| Column | Type | Description |
|---|---|---|
| `bucket_key` | String PK | `50_needs`, `30_wants`, `20_savings` |
| `amount` | Numeric(10,2) | Monthly budget for the bucket |

### `category_rules`
| Column | Type | Description |
|---|---|---|
| `keyword` | String | Match string |
| `match_field` | String | `description` or `notes` |
| `category_id` | Integer FK → `categories` | Category to assign on match |

### `income_settings`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | Single-row table of settings for Purchase check and Pay |
| `annual_return_pct` | Numeric | Expected yearly investment return, in % (default 7) |
| `birth_date` | Date | Optional; used to work out years until retirement |
| `retirement_age` | Integer | Default 67 |
| `pay_category_ids` | JSON | Category / subcategory ids whose money in counts as pay on the Pay page |
| `investment_category_ids` | JSON | Category ids whose money out counts as investing (null until chosen: the page suggests some) |
| `savings_category_ids` | JSON | Category ids whose money out counts as saving (null until chosen) |
| `savings_interest_pct` | Numeric | Yearly interest assumed on cash savings in projections, in % (default 0) |

### `investment_accounts`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `name` | String (unique) | e.g. Stocks & Shares ISA |
| `provider` | String | Optional, e.g. Vanguard |
| `kind` | String | `investments` or `savings` |
| `is_closed` | Boolean | Closed accounts keep their history but aren't asked for new balances |
| `match_terms` | JSON (list of strings) | Words in this account's transaction descriptions (e.g. `VANGUARD`); transactions in the investing and saving categories that mention one are linked to the account |

### `account_balances`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `account_id` | Integer FK → `investment_accounts` | Deleted with its account |
| `date` | Date | Unique per account; the balance applies until the account's next one |
| `balance` | Numeric | What the account was worth that day |

### `investment_account_groups`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `name` | String (unique) | e.g. Retirement |

### `investment_group_members`
| Column | Type | Description |
|---|---|---|
| `group_id` | Integer FK → `investment_account_groups` | Part of the primary key |
| `account_id` | Integer FK → `investment_accounts` | Part of the primary key; an account can be in several groups |

### `pay_periods`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `effective_from` | Date (unique) | 1st of the month this pay starts; it applies until the next period |
| `monthly_net_income` | Numeric | Take-home pay; used by Budget (for the month viewed) and Purchase check (today) |
| `monthly_gross_income` | Numeric | Optional pay before tax |
| `monthly_hours` | Numeric | Optional hours worked a month |

---

## API Reference

All endpoints are prefixed with `/api/v1`.

### Accounts — `/accounts`
| Method | Path | Description |
|---|---|---|
| `GET` | `/accounts/` | List all accounts |
| `POST` | `/accounts/` | Create account |
| `PUT` | `/accounts/{id}` | Update account |

### Expenses — `/expenses`
| Method | Path | Description |
|---|---|---|
| `GET` | `/expenses/` | Paginated + filtered list, with `total_income` / `total_expenses` across all matching rows; `import_batch` limits it to one import |
| `POST` | `/expenses/` | Create manual transaction |
| `PUT` | `/expenses/{id}` | Update transaction |
| `DELETE` | `/expenses/{id}` | Delete transaction |
| `GET` | `/expenses/analytics/summary` | Category/period aggregation |
| `GET` | `/expenses/analytics/years` | Years with data |
| `POST` | `/expenses/bulk-classify` | Bulk assign category |
| `POST` | `/expenses/bulk-delete` | Bulk delete |
| `POST` | `/expenses/bulk-update-type` | Bulk toggle income/expense |
| `POST` | `/expenses/bulk-reclassify` | Re-run automation rules |
| `POST` | `/expenses/bulk-assign-holiday` | Bulk assign holiday |

### Holidays — `/holidays`
| Method | Path | Description |
|---|---|---|
| `GET` | `/holidays/` | List all holidays (with expense_count, total_spend) |
| `POST` | `/holidays/` | Create holiday |
| `PUT` | `/holidays/{id}` | Update holiday |
| `DELETE` | `/holidays/{id}` | Delete holiday (unlinks expenses first) |

### Budgets — `/budgets`
| Method | Path | Description |
|---|---|---|
| `GET` | `/budgets/` | List all budget limits |
| `PUT` | `/budgets/{category_id}` | Upsert budget limit |
| `DELETE` | `/budgets/{category_id}` | Remove budget limit |

### Bucket Budgets — `/bucket-budgets`
| Method | Path | Description |
|---|---|---|
| `GET` | `/bucket-budgets/` | List bucket budgets |
| `PUT` | `/bucket-budgets/{key}` | Upsert bucket budget |
| `DELETE` | `/bucket-budgets/{key}` | Remove bucket budget |

### Categories — `/categories`
| Method | Path | Description |
|---|---|---|
| `GET` | `/categories/` | List all categories and subcategories |
| `POST` | `/categories/` | Create category or subcategory |
| `PATCH` | `/categories/{id}/bucket` | Assign category to a budget bucket |

### Automation Rules — `/rules`
| Method | Path | Description |
|---|---|---|
| `GET` | `/rules/` | List rules (paginated) |
| `GET` | `/rules/preview?keyword=…&match_field=description` | What a rule would match before it's created: counts by category, a duplicate flag and examples |
| `POST` | `/rules/` | Create rule; `apply_to_uncategorised: true` also files matching uncategorised transactions (reported as `applied_count`) |
| `PUT` | `/rules/{id}` | Change a rule's keyword, field or category (already-filed transactions are left alone) |
| `DELETE` | `/rules/{id}` | Delete rule |

### Income — `/income`
| Method | Path | Description |
|---|---|---|
| `GET` | `/income/` | Get settings (expected return, date of birth, retirement age, pay categories, investing and saving categories, interest on savings) |
| `PUT` | `/income/` | Update any of them; fields left out are unchanged |

### Pay history — `/pay-periods`
| Method | Path | Description |
|---|---|---|
| `GET` | `/pay-periods/` | Every pay change, oldest first |
| `PUT` | `/pay-periods/{YYYY-MM}` | Set pay from that month on; fields left out are kept, or carried over from the pay before |
| `DELETE` | `/pay-periods/{YYYY-MM}` | Remove the pay change starting that month |

### Investments — `/investments`
| Method | Path | Description |
|---|---|---|
| `GET` | `/investments/summary?months=12` | Accounts with their latest balances and change, groups, totals on each date (with every account's balance counted that day) balances were entered (each with money put in less money taken out, what accounts added since already held, and growth since the date before), the investing and saving categories, and the average net amount put in to each a month over the last `months` months (1–24): money out less money back in, with a transfer between your own accounts counted once |
| `GET` | `/investments/transactions?start_date=…&end_date=…` | Transactions in the investing and saving categories, newest first (each with its account, category and whether it's investing or saving), with deposits (money out) and withdrawals (money in) totalled; a transfer between your own accounts is listed once, as its deposit with `transfer_to`; each is linked to an investment or savings account by the words set on the accounts (`linked_account_id`, longest matching word wins), with a count of those `unlinked`; both dates optional |
| `GET` | `/investments/match-preview?terms=…&terms=…&account_id=…` | How many transactions (all time) these words would link to an account, the latest five, and how many go to another account with a longer matching word instead; `account_id` is the account being edited |
| `GET` | `/investments/accounts/` | Investment and savings accounts: open first, then closed |
| `POST` | `/investments/accounts/` | Add an account (`name`, optional `provider`, `kind`: `investments` or `savings`, optional `match_terms`, optional `group_ids`) |
| `PUT` | `/investments/accounts/{id}` | Rename, change provider, type, words (`match_terms`) or groups (`group_ids`, replacing the account's groups), or close / reopen; fields left out are kept |
| `DELETE` | `/investments/accounts/{id}` | Delete an account and all its balances |
| `GET` | `/investments/groups/` | Account groups by name, each with its account ids |
| `POST` | `/investments/groups/` | Make a group: `{"name", "account_ids"}` |
| `PUT` | `/investments/groups/{id}` | Rename a group or replace its accounts; fields left out are kept |
| `DELETE` | `/investments/groups/{id}` | Delete a group (its accounts are kept) |
| `PUT` | `/investments/balances/{YYYY-MM-DD}` | Save balances on a date: `{"balances": [{"account_id", "balance"}]}`; a null balance removes that account's balance on the day |
| `DELETE` | `/investments/balances/{YYYY-MM-DD}` | Remove every account's balance on that date |

### Backup — `/backup`
| Method | Path | Description |
|---|---|---|
| `POST` | `/backup/trigger` | Create a backup immediately |
| `GET` | `/backup/list` | List all backup files |

### Ingestion — `/upload`
| Method | Path | Description |
|---|---|---|
| `POST` | `/upload/statement?account_id=N` | Upload CSV or PDF statement; the summary's `import_batch` identifies the rows it added |

---

## Deduplication Strategy

A simple `Date + Amount + Description` key is insufficient — identical transactions can occur legitimately on the same day. SigmaSpend uses an **occurrence counter** strategy:

1. A running count is maintained per `(account_id, date, amount, is_income, description)` within the current file
2. The occurrence number is included in the hash so the 1st and 2nd identical transaction produce different hashes
3. Re-uploading the same file skips duplicates via a unique constraint on `transaction_hash`

---

## Running Locally

### Quick Start (recommended)

Run from a terminal in the repo root. Both processes start in the background and the browser opens automatically when ready:

```bash
sh start.sh
```

To stop:
```bash
sh stop.sh
```

Logs are written to `run_logs/backend.log` and `run_logs/frontend.log`. To monitor in real time:
```bash
tail -f run_logs/backend.log
```

### Manual Setup

**Backend:**
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
make run-prod     # production (no reload)
make run-dev      # development (live reload)
```

Available Make targets:
```
make help         # full list of targets
make migrate-dev  # run Alembic migrations on dev DB
make migrate-prod # run Alembic migrations on prod DB
make test         # run pytest suite
```

Interactive API docs: `http://localhost:8100/docs`

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:5173` (dev) / `http://localhost:8101` (preview)

---

## Database Backups

A backup is made automatically every time the backend stops cleanly (`sigmaspend-stop`, `make stop`, or Ctrl-C on `make dev`), using SQLite's built-in `backup()` API (safe during live writes). The last 30 copies are kept. `sigmaspend-stop` gives the backend up to 15 seconds to finish before force-stopping it. A crash, a force-kill (`kill -9`) or a power cut skips the backup.

In dev, the backend's auto-reload restarts it on every code change, so each reload also makes a backup in `backend/dev_data/backups/`.

Backups are stored alongside the database file in a `backups/` subdirectory.

A manual backup can be triggered from **Settings → Backup** in the UI, or via:
```bash
curl -X POST http://localhost:8100/api/v1/backup/trigger
```

---

## Testing

### Backend (pytest) — 350 tests

```bash
cd backend
make test
# or
source .venv/bin/activate && pytest --tb=short -q
```

| Test file | Coverage |
|---|---|
| `test_accounts.py` | Account CRUD |
| `test_expenses.py` | Expense CRUD, filtering, bulk actions |
| `test_holidays.py` | Holiday CRUD, expense unlinking, computed fields |
| `test_budgets.py` | Budget upsert/delete |
| `test_bucket_budgets.py` | Bucket budget upsert/delete |
| `test_income.py` | Settings get/partial update, validation, pay categories |
| `test_pay_periods.py` | Pay history: set from a month, carry-over, delete, pay in effect for a date |
| `test_investments.py` | Investment accounts (and choosing their groups), account groups, balances by date, deposits and withdrawals, linking transactions to accounts by their words, totals carried forward per account, suggested and chosen categories, monthly contribution averages, money put in vs growth |
| `test_backup.py` | Backup endpoints |
| `test_backup_service.py` | `run_backup()`, `list_backups()`, pruning, backup on shutdown |
| `test_logs.py` | Log filtering |
| `test_rules.py` | Rule CRUD, match preview, filing uncategorised matches |
| `test_upload.py` | CSV/PDF statement upload |
| `test_analytics.py` | Aggregation queries |
| `test_expense_service.py` | Core business logic |
| `test_utilities.py` | Date parsing |

### Frontend (Vitest + React Testing Library) — 547 tests

```bash
cd frontend
npm test             # run once
npm run test:watch   # watch mode
npm run test:coverage
```

Helpers tested: net spending (`spending`), budget maths (`budgetMath`), trip dates, breakdowns and flags (`holidayUtils`), Overview figures (`dashboard`), rule keywords (`ruleKeyword`), pay history (`pay`), purchase check maths (`purchaseMath`), pay changes and pay received by source (`payUtils`), investment projections, balance history, account and group totals, the type / account / group split, and deposit periods and totals (`investmentMath`)

Hooks tested: `useExpenses`, `useExpenseAnalytics`, `useRules`, `useAccounts`, `useBanks`, `useBudget`, `useCategories`, `useHolidays`, `useExpenseFilters`, `useLogs`, `usePaySettings`

Components tested: `TransactionPanel`, `SimilarTransactions`, `LedgerSection`, `LedgerTable`, `LedgerRowRead`, `LedgerFilters`, `BulkActionsPanel`, `CategoryPicker`, `ConfirmationModal`, `ImportStatementDialog`, `Dashboard`, `BudgetSection`, `Trips`, `TripDialog`, `BackupSection`, `PurchaseCheck`, `PayOverview`, plus the app routes

---

## License

MIT
