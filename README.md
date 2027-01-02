# SigmaSpend

A modern local personal finance tracker.

**SigmaSpend** is built with a decoupled, API-first architecture. The project is split into a **React (Vite)** frontend and a **Python (FastAPI)** backend. The name draws inspiration from the mathematical summation symbol (Σ), representing the precise aggregation of financial data.

---

## Features

- **Overview** — the month at a glance: spent, income, saved, net and uncategorised count, a 12-month spending chart, where the money went, budgets and the latest transactions; every figure links through to the matching transactions. Spending is counted net per category: paybacks filed in the same category lower it, and transfers between your accounts aren't counted (see *Transfers* below). Money moved into a category in the Savings bucket is shown as saved, never as spending or income, whether or not you import the savings account, and money you take back out comes off it; a budget on one is a target to reach. *Export summary* saves a month, a year, 12 months or any dates as a PDF to share or a CSV for a spreadsheet: totals, categories and month-by-month figures, without account names, notes or individual transactions
- **Import** — import CSV/PDF bank statements from any page via the sidebar's *Import statement* button. While it runs, a bar for each stage shows how far it has got: reading the statements, suggesting categories and checking for anything unusual. When it finishes, the pop-up links straight to just the transactions that import added (or just its uncategorised ones), ready to categorise
- **Transactions** — search (press `/`), filter and sort, with quick date ranges including any whole year you have transactions for, and with filters, page and rows per page kept in the URL so views survive a reload and can be bookmarked and shared; money in / out / net totals for everything matching the filters; change a category straight from its chip, or add a transaction to a suggested holiday with one click and take it out again with the × on its tag (all with Undo); bulk categorise, delete, export to CSV, re-run rules or assign a holiday
- **Suggested categories** — uncategorised transactions get a suggested category with how sure it is, such as *Groceries? 92%*. Click to accept, × to reject (it won't be suggested for that transaction again) or ▾ to choose another; accept all the surest ones on the page (80% or more) at once, or show only the transactions with a suggestion. All can be undone, and nothing is filed until you accept it. Suggestions are made after each statement import, or when you press *Suggest categories* or *Look again*. They are learnt from the transactions you've already categorised, entirely on your computer, and guesses less than 50% sure aren't shown
- **Transactions worth checking** — press *Check transactions* to look through the last year for possible duplicates (the same amount and a similar description within a few days), amounts far above what's usual for that merchant or category, and transactions that look filed under the wrong category. Each statement import is checked too. Flagged transactions get a tag, and opening one says why: see the other transaction, move it to the likelier category, or press *Looks fine* (with Undo) so it isn't raised again. It all runs on your computer, and nothing is changed for you
- **Transaction panel** — open any transaction to view, edit or add it in one side panel: step through the page with ←/→, assign a holiday (when the date falls within a trip it is suggested, and *Add it* files it there without opening the edit form), see *More like this* — the newest similar transactions, the last 12 months' total and monthly average — and see *Around this date* — everything in the 3, 7 or 14 days either side, in every account and whatever you have filtered to, also shown while you edit, with a link back after opening one. To work out what a purchase was for, jump to that day in Google Calendar, search the web for the bank's description, or search Gmail for a receipt or for the exact amount
- **Splits and paybacks** — split a transaction into parts, each with its own category and holiday, when it covers several things. When someone pays you back, link the money (or each part of it) to the purchase it is for. Purchases that cost exactly the same, or exactly twice as much (a bill split in two), are highlighted and listed first, including ones that reach your statement up to a week after the money; the rest follow with the nearest in date first, and searching your spending uses the same order. The payback then lowers that purchase's category in the month you bought it, even if the money arrives months later, and the purchase shows how much has been paid back. The Transactions page keeps the real bank dates and amounts, so its totals for a month can differ from the Overview and Budget
- **Transfers** — moving money between your own accounts, such as paying off a credit card, isn't income or spending. File both sides under *Transfers* (a rule can do it) and they're matched when the same amount leaves one account and reaches another within 5 days, even across a month end. Matched ones are left out of every total, and the Transactions page says how much that was. A transfer missing its other side still counts, as it may be your only record of that money (a card you don't import, say); open it to see what the other side could be and match it in one click. *Check transfers* goes through your whole history and says why each one didn't match: the other side is filed elsewhere, came more than 5 days later, differs by a small fee, or isn't there at all, with months where a statement may be missing. It also finds likely transfers where neither side is filed as one, and matches that could have gone another way. Nothing changes until you confirm a pair
- **Automation Rules** — keyword rules that auto-categorise transactions on import. Make one from the transaction panel with a suggested, editable keyword and a live preview of what it would match, optionally filing the matching uncategorised transactions straight away; add, edit, search and delete them in Settings → Rules; re-running rules only fills in uncategorised transactions
- **Budget** — split your take-home pay 60/30/10 into Needs, Wants and Savings and see how each month measured up (Savings counts what you put in to savings, less what you took out), with your own target per bucket if you prefer; set a monthly budget and bucket per category or subcategory, or one budget for a whole category with subcategories (shown on the Overview too); switch between a month, a whole year or a range of months, with the view kept in the URL; click any amount to see its transactions. *Export CSV* saves the month, year or range on screen as a table of budgets against spending for a spreadsheet. Each month is measured against the take-home pay you had then (from your pay history on the Pay page, shown here read-only), so a pay rise doesn't rewrite past months
- **Holidays** — trips coming up and past trips, each with its total, cost per night and a breakdown of where the money went (reimbursements netted off); headline figures across all trips; export a trip's cost as a PDF or CSV to share with the people you went with (your notes and the list of transactions are only included if you tick them); add and edit trips in a dialog with a searchable flag picker that suggests a flag from the destination
- **Purchase check** — before you buy something, enter its price to see how many hours of work it costs (from your take-home pay and hours worked, with your hourly pay before and after tax), what the money could grow to by retirement if you invested it instead (at a yearly return you choose, up to the retirement age you set), and its cost per use over the years and how often you expect to use it. It shows your pay, hours and hourly rates read-only from the Pay page, with a link to change them there; your expected return and retirement date are summed up in one line under the item, with Change to edit them
- **Pay** — your pay now (take-home, before tax, tax and deductions, hourly pay and hours a week, with the change since your last pay rise), a *Pay received* chart of the money that actually came in each month to the categories you choose as pay (for example Income › Salary and Freelance), stacked by source (biggest first) and compared with the take-home your pay history expected (click a bar to see its transactions), and your full pay history: add a pay change from any month, edit or remove one. Each pay applies from its month until the next change, so the Budget page shows each month against the pay you had then
- **Payslips** — on the Pay page, add a payslip PDF to see what comes off your pay before it reaches your bank: income tax, National Insurance, your pension and your employer's, and other deductions such as a student loan, per payslip and in total for each UK tax year or all time. The PDF is read on your computer without AI and isn't kept; you check every figure beside the PDF before it's saved. Any that couldn't be read are left empty and flagged, and when more than one amount could be right you can pick from those found, with the one that makes the payslip add up marked. Each payslip is checked twice: that gross pay minus deductions equals net pay, and that the money arrived in your bank (*Matched*, *Amount differs* and by how much, or *No transaction found*), and you can pick the transaction yourself. Every underlined term explains itself in a tooltip. The same payslip can't be added twice. Taxable pay, your tax code and your National Insurance code are kept too, for the Tax page. Choose your pension account and the contributions count as money put in on the Investments page
- **Tax** — the figures for your tax return, one UK tax year at a time. *Pay* lists each month from your payslips (gross, taxable, PAYE tax, National Insurance, pension, net, tax code and NI code) with totals. *Interest* adds up the interest on each bank account from your transactions, in the categories you choose, and you can add accounts you don't import and mark ISAs as tax-free. *Income* brings pay and interest together with dividends, self-employed, rental and other income you add. *Capital gains* are typed in against your investment accounts. From these it estimates the income tax and Capital Gains Tax for the year at England, Wales and Northern Ireland rates (2021/22 to 2026/27), takes off what you've paid through PAYE, and shows what you owe or are due back, how it was worked out, and the date to file and pay by. It warns you when the year isn't over or a month has no payslip. It's an estimate, not tax advice, and says what it leaves out. *Export tax year* saves it all as one PDF for your accountant or your records, or any of its tables as a CSV (these include your employer, tax codes and account names)
- **Investments & savings** — track what your investment and savings accounts are worth over time, kept apart from your bank accounts. Enter balances whenever you check them, and see totals by type, account or your own groups, with each change split into money put in (pension from your payslips included) and growth. *Deposits & Withdrawals* lists the transactions in your investing and saving categories, with monthly averages, and links them to accounts by words in their descriptions. *Projections* shows what your balances could grow to at the return, interest and monthly amounts you choose
- **Property** — see what home you could afford, starting from your pay (Pay page) and the savings accounts you tick (Investments page), with a partner's income and other cash if you like, and what you'd have from selling your current home if you're moving. It keeps back three months of your spending for emergencies unless you change that. It shows a comfortable price (and what it would be if rates rose by 2 points), the highest price a lender might let you borrow for, and what is holding each back: income, cash, monthly cost or your other spending. Then try any price: it says whether the home is within reach (and if not, how much more to save and how long that takes at the rate you've been adding to the savings you ticked), warns if it would leave you short each month or with no savings, lists every cost to buy (deposit, Stamp Duty or its Scottish and Welsh versions for first-time buyers, movers and additional homes, legal, survey, mortgage and moving costs) and to own each month (mortgage, council tax, bills, insurance, service charge, upkeep), and what you'd have left after your usual spending, without the housing costs you pay now. The mortgage section shows total interest, what overpaying saves, payments if rates change, and what you'd owe and own year by year. You can also save up to three homes, update them and see them side by side, compare buying with renting over the years you'd stay (and see whether the answer changes if home values stay flat or grow faster), and see the price you could reach in one, two or five years. **I own a home** is the other side of the page: your share of the home, your mortgage and what it would cost when your deal ends, monthly running costs, and big jobs such as a boiler or roof with how much to put by each month to be ready for them; marking one as done takes its cost off what you've put by. Everything you change is saved
- **Settings** — accounts, categories, rules, backups and logs in one tabbed page. Each tab is a card with its main action at the top right; adding and editing happen in dialogs like the rest of the app, with edit and delete buttons that appear as you hover a row. Picking a bank fills in its usual statement layout and column headings; adding a subcategory starts from its parent's row; rename a category, change its icon or move a subcategory under another one, or delete it, choosing where its transactions and rules go. Both dialogs list the transactions filed there, and deleting says which subcategories, rules and budgets are affected; editing a rule shows how many transactions its keyword matches as you type
- **Database Backups** — a copy of the database is saved every time SigmaSpend stops; make one any time from Settings → Backup; keeps the last 30 copies
- **Logs Viewer** — structured log browser with level and module filters. Uploaded statements and payslips are never logged, and amounts, descriptions and balances are hidden


---

## Screenshots
*Data shown in these screenshots is fictional and for illustrative purposes only.*
To recapture them, run the dev app (`make dev`) with the sample data, then `node scripts/take-screenshots.js` (needs `npm install` in `scripts/` once).

<p>
  <img src="docs/screenshots/01-overview.png" width="49%" alt="Overview: the month's spending, income, savings and net, a 12-month spending chart and where the money went" />
  <img src="docs/screenshots/04-ledger.png" width="49%" alt="Transactions: search, filters, money in and out totals and the transaction table" />
</p>

<p>
  <img src="docs/screenshots/26-category-suggestions.png" width="49%" alt="Suggested categories: five uncategorised transactions with a suggestion each and how sure it is, such as Gym at 98%, and a button to accept the four on this page that are at least 80% sure" />
  <img src="docs/screenshots/27-transaction-checks.png" width="49%" alt="Transactions worth checking: two transactions tagged as an unusual amount and a possible duplicate, with one open to show why (£258.00, when about £46.00 is usual) and a Looks fine button" />
</p>

<p>
  <img src="docs/screenshots/05-transaction-panel.png" width="49%" alt="Transaction panel: a coffee purchase with its details, links to search Google Calendar, the web and Gmail, and More like Starbucks, showing the 12-month total and recent visits" />
  <img src="docs/screenshots/06-rule-builder.png" width="49%" alt="Editing a transaction and making a rule, with a live preview of the transactions the keyword matches" />
</p>

<p>
  <img src="docs/screenshots/14-split-payback.png" width="49%" alt="A £128.50 transfer from a friend split into two parts: £36 paying back a restaurant and £92.50 paying back flights, both bought in August" />
  <img src="docs/screenshots/28-link-payback.png" width="49%" alt="Linking a £92.50 transfer from a friend to what it pays back: flights costing £185 are highlighted at the top of the list, marked Twice the amount" />
  <img src="docs/screenshots/29-transfer-match.png" width="49%" alt="A £300 credit card payment missing its other side, with a payment received on the credit card two days later offered as the match" />
  <img src="docs/screenshots/30-transfer-check.png" width="49%" alt="Transfer check: three transfers with a likely other side and why each didn't match, and a pair that might be a transfer" />
  <img src="docs/screenshots/18-export-summary.png" width="49%" alt="Export summary dialog on the Overview: a period, set to September 2026, and a choice of PDF or CSV" />
</p>

<p>
  <img src="docs/screenshots/02-budget-planner.png" width="49%" alt="Budget: September's spending against that month's take-home pay (read-only, with a link to the Pay page), split into Needs, Wants and Savings against their targets, with spending per category" />
  <img src="docs/screenshots/03-holiday-analytics.png" width="49%" alt="Holidays: headline trip figures, and each trip's total, cost per night and spending by category" />
</p>

<p>
  <img src="docs/screenshots/00-import.png" width="49%" alt="Import bank statement dialog" />
  <img src="docs/screenshots/00-import-progress.png" width="49%" alt="A statement importing into the Current Account: reading is done, suggesting categories is at 62%, and checking for anything unusual is waiting" />
  <img src="docs/screenshots/07-settings-rules.png" width="49%" alt="Settings: the Rules tab, with a search box and a table of keywords, where each looks and the category it files into" />
  <img src="docs/screenshots/20-delete-category.png" width="49%" alt="Deleting the Groceries category: its two subcategories go too, a choice of where to move its 23 transactions and 5 rules, and a scrolling list of those transactions" />
</p>

<p>
  <img src="docs/screenshots/08-purchase-check.png" width="49%" alt="Purchase check: a £249.99 item costs 8 hours 14 minutes of work, could grow to £2,557 by retirement, and costs £1.60 per use, with a one-line investing and retirement summary under the item and your pay from the Pay page (read-only) alongside" />
  <img src="docs/screenshots/09-pay.png" width="49%" alt="Pay: today's take-home, before-tax and hourly pay, and a Pay received bar chart of monthly pay by source against the expected take-home, which steps up at a July pay rise, with Payslips below" />
  <img src="docs/screenshots/15-payslips.png" width="49%" alt="Payslips for the 2026/27 tax year: totals for income tax, National Insurance, pension, other deductions and net pay, then each payslip with whether it adds up and matches the bank, including one where £12.50 less was received" />
</p>

<p>
  <img src="docs/screenshots/16-tax.png" width="49%" alt="Tax page for 2026/27: a provisional £1,190.49 due back, from £3,083.90 of income tax and no Capital Gains Tax against £4,274.39 already paid through PAYE, with notes that the year isn't over and which payslips are missing, then each month's pay, tax, National Insurance, pension and codes" />
  <img src="docs/screenshots/17-tax-income.png" width="49%" alt="Tax page tables: interest by account with a tax-free tick box, capital gains by investment account, and income bringing together pay, interest, dividends and weekend tutoring" />
  <img src="docs/screenshots/19-export-tax.png" width="49%" alt="Export tax year dialog for 2026/27: a choice of PDF or CSV, with CSV picked and a list to choose which table to download" />
</p>

<p>
  <img src="docs/screenshots/10-investments.png" width="49%" alt="Investments and savings page: a note that balances were last updated 12 weeks ago, links to each section, tiles for investments (£25,394), cash savings (£10,727) and the total (£36,121, up £2,427: £2,216 put in and £211 growth), then Your accounts by group with out-of-date dates in amber and each linked account's growth, such as +5.1% for the Stocks and Shares ISA" />
  <img src="docs/screenshots/11-investment-history.png" width="49%" alt="Balances over time shown by account: a stacked chart of a Stocks and Shares ISA, a workplace pension and easy-access savings, with a table of each date where each balance shows the money put in from linked transactions and the growth, and balances carried forward are grey" />
  <img src="docs/screenshots/12-investment-deposits.png" width="49%" alt="Deposits and Withdrawals: the suggested investing and saving categories, tiles for £484 invested (pension from payslips included) and £375 saved a month on average over the last 12 months, then £10,308 deposited and nothing withdrawn over 24 transactions, totals by account, and a table of transfers with the account each is linked to" />
  <img src="docs/screenshots/13-investment-account-links.png" width="49%" alt="Editing the Stocks and Shares ISA: its two groups ticked, the words its transactions mention (Investment Transfer), and a preview showing they link 6 transactions and the latest five" />
</p>

<p>
  <img src="docs/screenshots/21-property.png" width="49%" alt="Property, on the I'm buying side: a comfortable price of £253,000, falling to £221,000 at a 7.9% rate, next to the most you could borrow for, the largest mortgage and the cash to use, then a £253,000 home marked within reach" />
  <img src="docs/screenshots/22-property-costs.png" width="49%" alt="One home's costs: £61,727 to buy it (deposit, Stamp Duty, fees and moving), £1,817 a month to own it (mortgage, council tax, bills, insurance and upkeep), and £1,695 a month left after other spending" />
  <img src="docs/screenshots/23-property-compare.png" width="49%" alt="Compare homes: a £240,000 flat within reach and a £285,000 terrace marked a stretch, side by side with their deposit, tax, mortgage, bills and what each leaves a month" />
  <img src="docs/screenshots/24-property-rent-or-buy.png" width="49%" alt="When could I afford it, with prices you could reach now and in one, two and five years, above Rent or buy, where buying works out about £49,000 cheaper over five years" />
  <img src="docs/screenshots/25-property-owning.png" width="49%" alt="Property, on the I own a home side: a £110,000 share of a £320,000 home, a £929 mortgage rising to £1,333 when the deal ends in September 2028, and home costs of £1,689 a month" />
</p>

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 (Vite) |
| Backend | Python 3.11, FastAPI, SQLAlchemy 2.0 |
| Database | SQLite (via Alembic migrations) |
| PDF Parsing | pdfplumber |
| Category classifier | scikit-learn, trained on your own transactions and run locally |
| AI Classification | Ollama (Llama 3 / Mistral) — written but switched off |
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
│       ├── pages/                    # Overview, Transactions, Budget, Holidays, Purchase check, Pay, Tax, Investments, Property, Settings
│       ├── components/               # Shared UI components (form dialog, modals, category picker, toasts, printed reports, Settings panel)
│       ├── features/
│       │   ├── analytics/            # Charts and summary views
│       │   ├── dashboard/            # Overview dashboard cards and charts, summary export
│       │   ├── automation/           # Rules tab: rule list, add/edit dialog with a live match count
│       │   ├── backup/               # Database backup UI
│       │   ├── bank-accounts/        # Accounts tab: account list and add/edit dialog
│       │   ├── budget/               # Budget: 60/30/10 plan, category budgets, month / year / range views, CSV export
│       │   ├── categories/           # Categories tab: categories, subcategories, add/edit and delete dialogs
│       │   ├── holidays/             # Trips: cards with spending breakdowns, add/edit dialog, flag picker, cost report export
│       │   ├── ledger/               # Transactions table, filters, bulk actions, transaction panel, suggested categories, checks, split and payback editor, rule builder
│       │   ├── pay/                  # Pay: today's pay tiles, pay-received chart by source, payslips (add, check, match to the bank, totals), pay history editor
│       │   ├── tax/                  # Tax: a tax year's pay, interest, income and capital gains, the estimate, and the tax year export
│       │   ├── investments/          # Investments & savings: accounts and balances, groups, totals over time by type / account / group, monthly contributions, projections
│       │   ├── purchase-check/       # Purchase check: work-hours, missed growth and cost-per-use calculator
│       │   ├── property/             # Property: affordability, purchase tax, buying and owning costs, comparing homes, rent or buy, a home you own
│       │   └── logs-viewer/          # Structured log browser
│       ├── styles/                   # Global CSS
│       └── utils/                    # Date formatters, category helpers, CSV files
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
    │   │   ├── income.py             # Planning settings (expected return, date of birth, retirement age, pay / investing / saving / interest categories)
    │   │   ├── investments.py        # Investment accounts, account groups, balances by date, and the Investments page summary
    │   │   ├── logs.py               # Log file browser
    │   │   ├── pay_periods.py        # Pay history (take-home, before-tax pay, hours from a month on)
    │   │   ├── payslips.py           # Payslips: read a PDF, save checked figures, match to the bank, totals
    │   │   ├── tax.py                # Tax page: a tax year's figures and estimate, and the entries typed in
    │   │   ├── rules.py              # Automation rule engine
    │   │   ├── checks.py             # Transactions worth checking: run the checks, mark as fine
    │   │   ├── transfers.py          # Transfers missing their other side, and a transaction's match
    │   │   ├── suggestions.py        # Suggested categories for uncategorised transactions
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
    │       ├── savings.py            # Money put in to and taken out of savings, transfers counted once
    │       ├── backup.py             # SQLite backup (safe live copy + pruning)
    │       ├── anomalies.py          # Finds possible duplicates and unusual amounts
    │       ├── bank.py               # Bank profile loader (banks.yaml)
    │       ├── bucket_budget.py      # Bucket budget logic
    │       ├── budget.py             # Category budget logic
    │       ├── category.py           # Category management logic
    │       ├── check.py              # Transactions worth checking: run the checks, keep and clear flags
    │       ├── expense.py            # Expense query and creation logic
    │       ├── holiday.py            # Holiday logic
    │       ├── income.py             # Planning settings logic
    │       ├── investment.py         # Investment accounts, groups and balances, totals over time, monthly contributions, money put in vs growth
    │       ├── log.py                # Log file reader and filter
    │       ├── pay_period.py         # Pay history: set pay from a month, find the pay in effect
    │       ├── payslip.py            # Payslips: duplicates, adding up, bank matching, tax-year totals, pension contributions
    │       ├── payslip_reader.py     # Reads the figures from a payslip PDF, locally and without AI
    │       ├── progress.py           # How far each stage of a running import has got
    │       ├── rule.py               # Automation rule logic
    │       ├── split.py              # Split transactions and payback links; the per-part amounts every total is built from
    │       ├── suggestion.py         # Suggested categories: make, accept, reject, undo
    │       ├── tax.py                # A tax year's pay, interest, income and gains, and the entries typed in
    │       ├── transfer.py           # Matches the two sides of transfers between your accounts
    │       ├── transfer_check.py     # Why the rest didn't match, and linking the ones that can't by themselves
    │       ├── uk_tax.py             # Income tax and Capital Gains Tax sums, with each year's rates
    │       ├── utilities.py          # Shared helpers (date parsing etc.)
    │       ├── ml/                   # Category classifier behind the suggestions and checks
    │       │   ├── dataset.py        # Categorised transactions as examples to learn from
    │       │   ├── classifier.py     # Suggests a category with a checked confidence
    │       │   ├── misfiled.py       # Finds transactions that look filed under the wrong category
    │       │   ├── evaluation.py     # Learns from older transactions, tests on newer ones
    │       │   ├── usage.py          # How suggestions did in real use: accepted, rejected, changed later
    │       │   └── report.py         # Prints the accuracy report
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
| `interest_tax_free` | Boolean | Its interest isn't taxed (a cash ISA, say); set on the Tax page |
| `is_savings` | Boolean | A savings account: money leaving it, filed in a savings category, counts as taken out of savings |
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
| `category_source` | String | Who chose the category: `rule`, `manual`, or `suggestion` (one you accepted). `NULL` = no category, or set before this was recorded |
| `account_id` | Integer FK → `bank_accounts` | |
| `holiday_id` | Integer FK → `holidays` | `NULL` = not assigned; `SET NULL` on holiday delete |
| `transaction_hash` | String (unique) | Deduplication fingerprint |

### `expense_splits`
The parts of a split or linked transaction. They add up to its amount and replace its own category and holiday in every total. A transaction with no rows here counts as a whole.

| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `expense_id` | Integer FK → `expenses` | The transaction this is part of |
| `position` | Integer | Order within the transaction |
| `amount` | Float | |
| `category_id` | Integer FK → `categories` | `NULL` = Uncategorized |
| `holiday_id` | Integer FK → `holidays` | `NULL` = not assigned |
| `repays_id` | Integer FK → `expenses` | The purchase this part pays back, or `NULL`. It counts on that purchase's date, and under its category and holiday unless the purchase is split itself |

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

### `category_suggestions`
Categories suggested by the classifier. Decided ones are kept, so the same category isn't suggested for a transaction again.

| Column | Type | Description |
|---|---|---|
| `expense_id` | Integer FK → `expenses` | |
| `category_id` | Integer FK → `categories` | The suggested category. Unique with `expense_id` |
| `confidence` | Float | The chance it's right, 0 to 1 |
| `status` | String | `pending`, `accepted` or `rejected` |

### `transaction_flags`
What the checks found. A flag stops applying once the amount (or, for `category`, the category) changes. Ones marked as fine are kept, so they aren't raised again.

| Column | Type | Description |
|---|---|---|
| `expense_id` | Integer FK → `expenses` | |
| `kind` | String | `duplicate`, `amount` or `category`. Unique with `expense_id` |
| `dismissed` | Boolean | Marked as *Looks fine* |
| `amount`, `category_id` | Float, Integer FK → `categories` | The transaction's own when it was checked |
| `other_id` | Integer FK → `expenses` | `duplicate`: the one it looks the same as |
| `typical_amount`, `typical_for` | Float, String | `amount`: what's usual, for its `merchant` or `category` |
| `suggested_category_id`, `confidence` | Integer FK → `categories`, Float | `category`: what it looks like instead, and the chance that's right |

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
| `interest_category_ids` | JSON | Categories whose money in is interest on the Tax page; null until you choose, when those with "interest" in their name are used |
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

### `payslips`
Only the figures are stored, never the PDF. An empty figure wasn't on the payslip.

| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `employer` | String | With `pay_date` and `net_pay`, identifies a payslip, so it can't be added twice |
| `pay_date` | Date | Also decides its UK tax year (from 6 April) |
| `period` | String | Optional pay period as printed, e.g. "September 2026" |
| `gross_pay`, `net_pay` | Numeric | |
| `taxable_pay` | Numeric | Optional; the pay income tax is worked out on |
| `tax_code`, `ni_code` | String | Optional, e.g. "1257L" and "A" |
| `income_tax`, `national_insurance` | Numeric | Optional; negative for a refund |
| `pension_employee`, `pension_employer` | Numeric | Optional contributions, yours and your employer's |
| `pension_before_gross` | Boolean | Salary sacrifice where the gross pay shown is already less your pension |
| `pension_account_id` | Integer FK → `investment_accounts` | Optional; where the pension counts as money put in |
| `transaction_id` | Integer FK → `expenses` | Set only when you pick the bank transaction; otherwise it's found each time |
| `file_hash` | String (unique) | Fingerprint of the PDF, to spot the same file again |

### `payslip_deductions`
| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `payslip_id` | Integer FK → `payslips` | Deleted with its payslip |
| `name` | String | e.g. "Student loan" |
| `amount` | Numeric | Negative for a refund |

### `tax_entries`
What you type in on the Tax page. Pay comes from `payslips` and bank interest from transactions, so neither is stored here.

| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `start_year` | Integer | The year the tax year starts in: 2026 for 2026/27 |
| `kind` | String | `interest`, `dividends`, `self_employment`, `rental`, `other` or `capital_gains` |
| `name` | String | Where it came from; for a gain, its account's name, kept if the account is deleted |
| `account_id` | Integer FK → `investment_accounts` | The account a gain was made in |
| `amount` | Numeric | Negative only for a capital loss |
| `expenses` | Numeric | Optional; self-employment and rental only |
| `tax_free` | Boolean | In an ISA, for example: listed but not taxed |
| `before_rate_change` | Boolean | A 2024/25 gain made before 30 October 2024, when the rates went up |

### `property_plans`
A single row with what you've typed in on the Property page. Pay, balances and spending are read from their own pages, so they aren't stored here.

| Column | Type | Description |
|---|---|---|
| `id` | Integer PK | |
| `choices` | JSON | Only what you've changed, by name (e.g. `price`, `rate_pct`, `account_ids`); anything missing uses the page's starting value |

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
| `GET` | `/expenses/` | Paginated + filtered list, with `total_income` / `total_expenses` across all matching rows; `import_batch` limits it to one import `suggested=true` to those with a suggested category `flagged=true` to those worth checking and `unmatched_transfers=true` to transfers missing their other side. The totals leave out matched transfers, given as `transfers_left_out` and `transfers_amount`. With a category or holiday filter, only the matching parts of a split transaction are totalled |
| `POST` | `/expenses/` | Create manual transaction, optionally with `splits` |
| `PUT` | `/expenses/{id}` | Update transaction. `splits` replaces its parts (`amount`, `category_id`, `holiday_id`, `repays_id`); `[]` stops splitting it; leaving it out keeps them |
| `DELETE` | `/expenses/{id}` | Delete transaction |
| `GET` | `/expenses/analytics/summary` | Category/period aggregation, with splits in each part's category and paybacks in the month of their purchase; category rows carry their own `bucket`, so savings can be told apart from spending, and `total_saved`: money put in to savings less money taken out, with a transfer between your own accounts counted once |
| `GET` | `/expenses/analytics/years` | Years with data |
| `POST` | `/expenses/bulk-classify` | Bulk assign category (split and linked transactions are left alone) |
| `POST` | `/expenses/bulk-delete` | Bulk delete |
| `POST` | `/expenses/bulk-update-type` | Bulk toggle income/expense |
| `POST` | `/expenses/bulk-reclassify` | Re-run automation rules |
| `POST` | `/expenses/bulk-assign-holiday` | Bulk assign holiday (split and linked transactions are left alone) |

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

### Suggested categories — `/suggestions`
| Method | Path | Description |
|---|---|---|
| `GET` | `/suggestions/` | How many are waiting, how many of those are at least 80% sure, and how many transactions are uncategorised |
| `POST` | `/suggestions/refresh` | Learn from the categorised transactions and suggest again; 400 if there are too few |
| `POST` | `/suggestions/accept` | File transactions under the suggestions you were shown |
| `POST` | `/suggestions/reject` | Turn suggestions down |
| `POST` | `/suggestions/restore` | Undo accepting or rejecting |

### Transfers — `/transfers`
| Method | Path | Description |
|---|---|---|
| `GET` | `/transfers/` | How many transfers are missing their other side, and how many of those might match an uncategorised transaction |
| `GET` | `/transfers/check` | Every transfer that didn't match and why, likely transfers not filed as one, and matches that could have gone another way |
| `POST` | `/transfers/link` | Link two sides that are too far apart, or differ by a fee |
| `GET` | `/transfers/{id}` | A transaction's other side if it's a matched transfer, or what it could be |

### Transactions worth checking — `/checks`
| Method | Path | Description |
|---|---|---|
| `GET` | `/checks/` | How many transactions are flagged |
| `POST` | `/checks/run` | Check the last year of transactions again |
| `POST` | `/checks/dismiss` | Mark flags as fine |
| `POST` | `/checks/reopen` | Undo that |

### Categories — `/categories`
| Method | Path | Description |
|---|---|---|
| `GET` | `/categories/` | List all categories and subcategories |
| `POST` | `/categories/` | Create category or subcategory |
| `PUT` | `/categories/{id}` | Change its `name`, `icon` and `parent_id` (null makes it a main category) |
| `DELETE` | `/categories/{id}?move_to=…` | Delete it, its subcategories and their budgets. Transactions and rules move to `move_to`; without it, transactions become uncategorised and the rules are deleted |
| `GET` | `/categories/{id}/usage` | What deleting it would affect: counts of transactions, rules, budgets and subcategories, and whether it counts as pay, investing, saving or interest |
| `GET` | `/categories/{id}/transactions` | Every transaction filed in it or its subcategories, newest first; a split one shows only the amount filed there |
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
| `GET` | `/income/` | Get settings (expected return, date of birth, retirement age, pay categories, investing and saving categories, interest categories, interest on savings) |
| `PUT` | `/income/` | Update any of them; fields left out are unchanged |

### Pay history — `/pay-periods`
| Method | Path | Description |
|---|---|---|
| `GET` | `/pay-periods/` | Every pay change, oldest first |
| `PUT` | `/pay-periods/{YYYY-MM}` | Set pay from that month on; fields left out are kept, or carried over from the pay before |
| `DELETE` | `/pay-periods/{YYYY-MM}` | Remove the pay change starting that month |

### Payslips — `/payslips`
Nothing sent to or returned by these is written to the log.

| Method | Path | Description |
|---|---|---|
| `GET` | `/payslips/` | Every payslip, newest first, each with how far it is from adding up (`unexplained`) and its bank match (`matched`, `differs` or `none`), plus totals by UK tax year and overall |
| `POST` | `/payslips/read` | Read a PDF (`file`, optional `password`) and return each figure as `read`, `missing` or `unclear` (with the `options` it could be); saves nothing. `needs_password` is true if it's locked; 409 if that file was already added |
| `POST` | `/payslips/` | Save the checked figures; 409 for a duplicate |
| `PUT` | `/payslips/{id}` | Replace a payslip's figures |
| `DELETE` | `/payslips/{id}` | Delete a payslip |
| `GET` | `/payslips/{id}/transactions` | Money in within 31 days of the pay date, closest amount first, to pick from |
| `PUT` | `/payslips/{id}/transaction` | Match it to `transaction_id`, or null to find it automatically (within 5 days: the exact amount, then the closest in your pay categories) |

### Tax — `/tax`
Nothing sent to or returned by these is written to the log.

| Method | Path | Description |
|---|---|---|
| `GET` | `/tax/?start_year=2026` | One tax year: pay by payslip, interest by account, other income, capital gains, their totals, tax months with no payslip, and the `estimate` (null for years without known rates). Without a year, the last finished one with anything in it, or the current one |
| `POST` | `/tax/{start_year}/entries` | Add interest, income or a capital gain |
| `PUT` | `/tax/entries/{id}` | Replace an entry |
| `DELETE` | `/tax/entries/{id}` | Delete an entry |
| `PUT` | `/tax/bank-accounts/{id}` | Say whether a bank account's interest is `tax_free`, in every year |

### Property — `/property`
Nothing sent to or returned by these is written to the log.

| Method | Path | Description |
|---|---|---|
| `GET` | `/property/` | What's been chosen on the Property page; null for anything left at its starting value |
| `PUT` | `/property/` | Change any of the choices; fields left out are unchanged and null clears one |

### Investments — `/investments`
| Method | Path | Description |
|---|---|---|
| `GET` | `/investments/summary?months=12` | Accounts with their latest balances and change, groups, totals on each date (with every account's balance counted that day) balances were entered (each with money put in less money taken out, what accounts added since already held, and growth since the date before), the investing and saving categories, and the average net amount put in to each a month over the last `months` months (1–24): money out less money back in, with a transfer between your own accounts counted once, plus pension contributions from payslips |
| `GET` | `/investments/transactions?start_date=…&end_date=…` | Transactions in the investing and saving categories, newest first (each with its account, category and whether it's investing or saving), with deposits (money out) and withdrawals (money in) totalled, the other way round for a bank account marked as a savings account; a transfer between your own accounts is listed once, as a deposit with `transfer_to` or a withdrawal with `transfer_from`, and one between two savings accounts as both; each is linked to an investment or savings account by the words set on the accounts (`linked_account_id`, longest matching word wins), with a count of those `unlinked`; pension contributions from payslips are listed too, with `source` "payslip"; both dates optional |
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
No transaction from a statement is written to the log; only file names, row counts and how the import went.

| Method | Path | Description |
|---|---|---|
| `POST` | `/upload/statement?account_id=N` | Upload CSV or PDF statement; the summary's `import_batch` identifies the rows it added, `suggested` counts those given a suggested category and `flagged` those worth checking. Send any `progress_id` you make up to follow it while it runs |
| `GET` | `/upload/progress/{progress_id}` | How far each stage (`read`, `suggest`, `check`) of a running import has got, as a status and a percentage; no stages before it starts or once it ends |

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
make ml-report    # test the category classifier on the dev DB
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

## Category Classifier Report

Category suggestions come from a classifier that learns from the transactions you've already categorised. This report shows how good it is on yours: it learns from your older transactions, tests itself on the newer ones, and compares the result with simply reusing each merchant's last category.

It also shows how suggestions have done in real use: of those you've accepted or rejected, how many were right, overall and by how sure it was. A suggestion is right if the transaction has that category today, so one you accepted and later corrected counts as wrong. Ones still waiting, and transactions that got no suggestion, aren't counted, so read it alongside the test above.

To run it on your real transactions, from `backend/`:

```bash
make ml-report-prod
```

It runs on this machine, only reads the database, and prints counts and percentages, never a description, amount or date. Add `ARGS=--by-category` to see each category by name. `make ml-report` does the same for the sample data, which is too small and tidy to judge by.

---

## Testing

### Backend (pytest) — 695 tests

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
| `test_splits.py` | Splitting transactions, linking paybacks to purchases, and how both count in totals, filters, trips, rules and investments |
| `test_dev_seeder_payback.py` | The sample data's payback |
| `test_holidays.py` | Holiday CRUD, expense unlinking, computed fields |
| `test_categories.py` | Adding, editing, moving and deleting categories, and what happens to their transactions, splits, rules, budgets and settings |
| `test_budgets.py` | Budget upsert/delete |
| `test_bucket_budgets.py` | Bucket budget upsert/delete |
| `test_income.py` | Settings get/partial update, validation, pay categories |
| `test_pay_periods.py` | Pay history: set from a month, carry-over, delete, pay in effect for a date |
| `test_payslips.py` | Payslips: reading, duplicates, adding up, bank matching, tax-year totals, pension in Investments, nothing logged |
| `test_payslip_reader.py` | Reading made-up payslip PDFs in several layouts, unclear figures, locked and scanned PDFs |
| `test_tax.py` | Tax page: pay, interest by account, entries, the estimate, which year opens, nothing logged |
| `test_uk_tax.py` | Income tax and Capital Gains Tax sums against hand-worked and GOV.UK examples |
| `test_property.py` | Property page choices: partial updates, clearing, saved homes, big jobs, limits, nothing logged |
| `test_dev_seeder_payslips.py` | The sample data's payslips and tax year |
| `test_investments.py` | Investment accounts (and choosing their groups), account groups, balances by date, deposits and withdrawals, linking transactions to accounts by their words, totals carried forward per account, suggested and chosen categories, monthly contribution averages, money put in vs growth |
| `test_backup.py` | Backup endpoints |
| `test_backup_service.py` | `run_backup()`, `list_backups()`, pruning, backup on shutdown |
| `test_logs.py` | Log filtering |
| `test_log_privacy.py` | Nothing from an uploaded statement reaches the log; only JSON bodies are logged, with sensitive fields hidden at any depth |
| `test_rules.py` | Rule CRUD, match preview, filing uncategorised matches |
| `test_upload.py` | CSV/PDF statement upload |
| `test_import_progress.py` | Progress of each import stage, skipped stages, and the server still answering while it reads |
| `test_category_source.py` | Whether a rule or you chose each category, for every way of setting one |
| `test_suggestions.py` | Suggested categories: making, accepting, rejecting, undoing, after an import, clean-up on delete |
| `test_transfers.py` | Matching transfers between accounts, leaving them out of totals and trips, finding a missing side, checking the whole history and linking the rest |
| `test_checks.py` | Transactions worth checking: duplicates, unusual amounts, wrong categories, marking as fine, after an import, clean-up on delete |
| `test_ml.py` | Category classifier: learning, honest confidence, testing on newer transactions, how suggestions did in real use, a report that shows no transactions |
| `test_analytics.py` | Aggregation queries |
| `test_savings.py` | Money put in to and taken out of savings, transfers between accounts, the savings account setting |
| `test_expense_service.py` | Core business logic |
| `test_utilities.py` | Date parsing |

### Frontend (Vitest + React Testing Library) — 842 tests

```bash
cd frontend
npm test             # run once
npm run test:watch   # watch mode
npm run test:coverage
```

Helpers tested: net spending and savings (`spending`), budget maths (`budgetMath`), trip dates, breakdowns and flags (`holidayUtils`), Overview figures (`dashboard`), exported summaries and trip reports (`spendingReport`, `tripReport`, `taxPack`, `budgetCsv`), CSV files (`csv`), rule keywords (`ruleKeyword`), splits and paybacks (`splits`), pay history (`pay`), purchase check maths (`purchaseMath`), property maths (`propertyMath`, `ownMath`), pay changes and pay received by source (`payUtils`), payslip forms and checks (`payslipUtils`), investment projections, balance history, account and group totals, the type / account / group split, and deposit periods and totals (`investmentMath`)

Hooks tested: `useExpenses`, `useExpenseAnalytics`, `useRules`, `useAccounts`, `useBanks`, `useBudget`, `useCategories`, `useHolidays`, `useExpenseFilters`, `useLogs`, `usePaySettings`

Components tested: `TransactionPanel`, `SplitEditor`, `PurchaseSearchLinks`, `SimilarTransactions`, `NearbyTransactions`, `TransferMatch`, `TransferCheck`, `LedgerSection`, `LedgerTable`, `LedgerRowRead`, `LedgerFilters`, `BulkActionsPanel`, `CategoryPicker`, `ConfirmationModal`, `ImportStatementDialog`, `SpendingExportDialog`, `TripExportDialog`, `TaxExportDialog`, `Dashboard`, `BudgetSection`, `Trips`, `TripDialog`, `BackupSection`, `PurchaseCheck`, `PropertyPlanner`, `PayOverview`, `Payslips`, `TaxOverview`, `CategoryManager`, `Term` (tooltips), plus the app routes

---

## License

MIT
