#!/usr/bin/env node
/**
 * take-screenshots.js
 *
 * Captures the README screenshots from the DEV app, never production.
 * Start the dev app first (`make dev`: backend on 8100, Vite on 5173) with the sample data loaded.
 *
 * Usage (from repo root):
 *   node scripts/take-screenshots.js                  # every shot
 *   node scripts/take-screenshots.js 02-budget-planner 03-holiday-analytics
 *
 * Output: docs/screenshots/<name>.png (1440×900 at 2×, so 2880×1800).
 * Every step only navigates and opens panels or dialogs; nothing is saved in the app.
 */

const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const BASE_URL = process.env.SCREENSHOT_BASE_URL || "http://localhost:5173";
const OUT_DIR = path.join(__dirname, "..", "docs", "screenshots");

// The prod frontend is served on 8101 and holds real data: refuse anything but a dev server.
const { hostname, port } = new URL(BASE_URL);
if (!["localhost", "127.0.0.1"].includes(hostname) || port === "8101") {
  console.error(`Refusing to capture from ${BASE_URL}: use the dev server (http://localhost:5173).`);
  process.exit(1);
}

// The sample data runs to September 2026, so pages that pick a month are pointed at it.
const SAMPLE_MONTH = "2026-09";

// The sample data has no property plan, and its savings are too small to buy with. The Property
// shots are handed a made-up plan in the browser instead, so nothing is saved.
const withPropertyPlan = (plan) => (page) => page.route("**/api/v1/property/", (route) => (
  route.request().method() === "GET" ? route.fulfill({ json: plan }) : route.abort()
));
const PARK_FLAT = {
  name: "Flat by the park", nation: "england", price: 240000, furnishing: 0, council_tax_monthly: 150,
  utilities_monthly: 180, insurance_monthly: 20, service_charge_monthly: 120, maintenance_pct: 0.5,
};
const BUYING = {
  other_cash: 60000,
  homes: [
    PARK_FLAT,
    {
      ...PARK_FLAT, name: "Terrace on Mill Lane", price: 285000, furnishing: 8000, council_tax_monthly: 190,
      utilities_monthly: 230, insurance_monthly: 28, service_charge_monthly: 0, maintenance_pct: 1,
    },
  ],
};
const OWNING = {
  view: "own", own_value: 320000, own_owed: 210000, own_rate_pct: 2.1, own_years_left: 24, own_deal_ends: "2028-09",
  own_jobs_saved: 1500,
  own_jobs: [
    { name: "New boiler", cost: 3200, due: "2029-10" },
    { name: "Bathroom", cost: 6500, due: "2030-06" },
    { name: "Roof", cost: 9000, due: "2032-05" },
  ],
};
const scrollToHeading = (name) => (page) => page.getByRole("heading", { name }).evaluate((el) => {
  el.scrollIntoView({ block: "start" });
  window.scrollBy(0, -76);
});

// Everything in the sample data has a category. The suggestions shot takes some away and adds made-up
// suggestions in the browser instead, so nothing is saved.
const SUGGESTED = {
  "Investment Transfer September": 0.97, "Just Eat Takeaway": 0.93, "Leisure Centre Gym": 0.98,
  "Airport Coffee & Snacks": 0.86, "Royal Mile Pub Crawl": 0.58,
};
const withSuggestions = async (page) => {
  await page.route("**/api/v1/suggestions/", (route) => route.fulfill({
    json: { pending: 5, confident: 4, uncategorised: 6, confident_from: 0.8 },
  }));
  await page.route("**/api/v1/expenses/?*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const e of json.items) {
      if (!(e.description in SUGGESTED)) continue;
      e.suggestion = { category_id: e.category_id, confidence: SUGGESTED[e.description] };
      e.category_id = null;
    }
    await route.fulfill({ response, json });
  });
};

// The sample data has nothing out of place, so this shot adds made-up flags the same way.
const withChecks = async (page) => {
  await page.route("**/api/v1/checks/", (route) => route.fulfill({ json: { flagged: 2 } }));
  await page.route("**/api/v1/expenses/?*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const e of json.items) {
      if (e.description === "Just Eat Takeaway") {
        e.amount = 258;
        e.flags = [{ id: 1, kind: "amount", reason: "£258.00, when about £46.00 is usual for this one" }];
      }
      if (e.description === "Leisure Centre Gym") {
        e.flags = [{ id: 2, kind: "duplicate", reason: "Looks the same as “CARD PAYMENT LEISURE CENTRE” two days earlier" }];
      }
    }
    await route.fulfill({ response, json });
  });
};

// The sample payback is already split and linked. This shot shows it as one unlinked £92.50
// transfer in the browser instead (half of the £185 flights), so nothing is saved.
const withUnlinkedPayback = (page) => page.route("**/api/v1/expenses/?*", async (route) => {
  const response = await route.fetch();
  const json = await response.json();
  for (const e of json.items) {
    e.paid_back_by = [];
    if (!e.description.startsWith("Sam Murphy")) continue;
    Object.assign(e, { description: "Sam Murphy", amount: 92.5, splits: [], category_id: null, category_metadata: {} });
  }
  await route.fulfill({ response, json });
});

// The sample data has no transfers outside savings, so this shot turns one into a card payment in
// the browser, with a made-up other side. Nothing is saved.
const withTransfer = async (page) => {
  await page.route("**/api/v1/transfers/", (route) => route.fulfill({ json: { unmatched: 1, likely: 1 } }));
  await page.route(/\/api\/v1\/transfers\/\d+$/, (route) => route.fulfill({
    json: {
      status: "unmatched", other: null,
      options: [{
        id: 0, file_id: 0, category_id: 0, date: "01/10/2026", description: "Payment received, thank you",
        amount: 300, account_name: "Credit Card", category_name: null,
      }],
    },
  }));
  await page.route("**/api/v1/expenses/?*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const e of json.items) {
      if (e.description !== "Investment Transfer September") continue;
      e.description = "Credit card payment";
      e.category_metadata = { name: "Transfers", parent_name: "Transfers", full_path: "Transfers" };
    }
    await route.fulfill({ response, json });
  });
  // Its category chip comes from the category list, so point that category's name at Transfers.
  await page.route("**/api/v1/categories/", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const c of json) {
      for (const sub of c.subcategories ?? []) if (sub.name === "Investments") Object.assign(sub, { name: "Transfers", icon: "🔁" });
    }
    await route.fulfill({ response, json });
  });
};

// The import in this shot never reaches the server: its upload is left hanging in the browser and its
// progress is made up, so nothing is imported.
const withImportRunning = async (page) => {
  await page.route("**/api/v1/upload/statement*", () => {});
  await page.route("**/api/v1/upload/progress/*", (route) => route.fulfill({
    json: {
      stages: [
        { key: "read", status: "done", percent: 100 },
        { key: "suggest", status: "running", percent: 62 },
        { key: "check", status: "waiting", percent: 0 },
      ],
    },
  }));
};

// A made-up transfer check, as the sample data has nothing to find. Nothing is saved.
const withTransferCheck = (page) => {
  const side = (id, date, description, amount, account_name, category_name = "Transfers") => (
    { id, date, description, amount, account_name, category_name });
  const pair = (reason, money_out, money_in, more = {}) => (
    { reason, money_out, money_in, file_ids: [], category_id: 1, days: 1, difference: 0, ...more });
  return page.route("**/api/v1/transfers/check", (route) => route.fulfill({
    json: {
      transfers: 52, matched: 23, category_id: 1,
      suggestions: [
        pair("elsewhere", side(1, "28/08/2026", "Credit card payment", 412.6, "Current Account"),
          side(2, "29/08/2026", "Payment received, thank you", 412.6, "Credit Card", null), { file_ids: [2] }),
        pair("late", side(3, "26/06/2026", "Transfer to joint", 350, "Current Account"),
          side(4, "04/07/2026", "From current", 350, "Joint Account"), { days: 8 }),
        pair("amount", side(5, "11/05/2026", "Transfer abroad", 500, "Current Account"),
          side(6, "12/05/2026", "Incoming transfer", 495.01, "Travel Account"), { difference: 4.99 }),
      ],
      unfiled: [
        pair("unfiled", side(7, "20/04/2026", "Mobile payment 0420", 120, "Current Account", null),
          side(8, "20/04/2026", "Received 0420", 120, "Joint Account", null), { file_ids: [7, 8], days: 0 }),
      ],
      missing: [{
        account_id: 1, account_name: "Current Account", month: "2026-03", quiet_accounts: ["Credit Card"],
        transfers: [{ ...side(9, "27/03/2026", "Credit card payment", 388.15, "Current Account"), is_income: false }],
      }],
      uncertain: [],
    },
  }));
};

const SHOTS = [
  {
    name: "00-import",
    path: "/",
    act: (page) => page.getByRole("button", { name: /Import statement/ }).first().click(),
  },
  {
    name: "00-import-progress",
    path: "/",
    before: withImportRunning,
    act: async (page) => {
      await page.getByRole("button", { name: /Import statement/ }).first().click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("combobox").selectOption({ index: 1 });
      await dialog.locator('input[type="file"]').setInputFiles({
        name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from("Date,Description,Amount\n"),
      });
      await dialog.getByRole("button", { name: "Import", exact: true }).click();
      await dialog.getByText("62%").waitFor();
    },
  },
  { name: "01-overview", path: `/?month=${SAMPLE_MONTH}` },
  {
    // Opens the export dialog on the sample month; nothing is exported or saved.
    name: "18-export-summary",
    path: `/?month=${SAMPLE_MONTH}`,
    act: (page) => page.getByRole("button", { name: "Export summary" }).click(),
  },
  { name: "02-budget-planner", path: `/budget?month=${SAMPLE_MONTH}` },
  { name: "03-holiday-analytics", path: "/holidays" },
  { name: "04-ledger", path: "/transactions" },
  {
    name: "26-category-suggestions",
    path: "/transactions",
    before: withSuggestions,
    act: (page) => page.getByRole("button", { name: /^Accept Gym/ }).waitFor(),
  },
  {
    name: "27-transaction-checks",
    path: "/transactions",
    before: withChecks,
    act: (page) => page.getByText("Unusual amount").first().click(),
  },
  {
    name: "05-transaction-panel",
    path: "/transactions?q=starbucks",
    act: (page) => page.locator("tr.ledger-row .ledger-cell-desc__text").first().click(),
  },
  {
    name: "06-rule-builder",
    path: "/transactions?q=tesco",
    act: async (page) => {
      await page.locator("tr.ledger-row .ledger-cell-desc__text").first().click();
      await page.getByRole("button", { name: "Make a rule" }).click();
    },
  },
  { name: "07-settings-rules", path: "/settings/rules" },
  {
    // Opens the delete dialog to show what it would affect; nothing is deleted.
    name: "20-delete-category",
    path: "/settings/categories",
    act: async (page) => {
      await page.getByRole("button", { name: "Delete Groceries" }).click();
      await page.getByRole("list", { name: /transactions filed here/ }).waitFor();
    },
  },
  {
    // Typing a price only fills the calculator; nothing is saved.
    name: "08-purchase-check",
    path: "/purchase-check",
    act: (page) => page.getByLabel("Price").fill("249.99"),
  },
  { name: "09-pay", path: "/pay" },
  {
    // Scrolls to Payslips on the Pay page; nothing is saved.
    name: "15-payslips",
    path: "/pay",
    act: async (page) => {
      await page.getByRole("table", { name: "Payslips" }).waitFor();
      await page.getByRole("heading", { name: "Payslips" }).evaluate((el) => {
        el.scrollIntoView({ block: "start" });
        window.scrollBy(0, -76);
      });
    },
  },
  {
    // Picks the sample tax year that has figures in every table; nothing is saved.
    name: "16-tax",
    path: "/tax",
    act: async (page) => {
      await page.getByLabel("Tax year", { exact: true }).selectOption("2026");
      await page.getByRole("heading", { name: "Estimate for 2026/27" }).waitFor();
    },
  },
  {
    // Scrolls to the interest, capital gains and income tables; nothing is saved.
    name: "17-tax-income",
    path: "/tax",
    act: async (page) => {
      await page.getByLabel("Tax year", { exact: true }).selectOption("2026");
      await page.getByRole("heading", { name: "Estimate for 2026/27" }).waitFor();
      await page.getByRole("heading", { name: "Interest", exact: true }).evaluate((el) => {
        el.scrollIntoView({ block: "start" });
        window.scrollBy(0, -76);
      });
    },
  },
  {
    // Opens the tax year export on its CSV tables; nothing is exported or saved.
    name: "19-export-tax",
    path: "/tax",
    act: async (page) => {
      await page.getByLabel("Tax year", { exact: true }).selectOption("2026");
      await page.getByRole("heading", { name: "Estimate for 2026/27" }).waitFor();
      await page.getByRole("button", { name: "Export tax year" }).click();
      await page.getByLabel(/CSV/).check();
    },
  },
  { name: "21-property", path: "/property", before: withPropertyPlan(BUYING) },
  { name: "22-property-costs", path: "/property", before: withPropertyPlan(BUYING), act: scrollToHeading("Cost to buy") },
  { name: "23-property-compare", path: "/property", before: withPropertyPlan(BUYING), act: scrollToHeading("Compare homes") },
  { name: "24-property-rent-or-buy", path: "/property", before: withPropertyPlan(BUYING), act: scrollToHeading("When could I afford it?") },
  { name: "25-property-owning", path: "/property", before: withPropertyPlan(OWNING) },
  { name: "10-investments", path: "/investments" },
  {
    // Scrolls to Balances over time and switches the chart to "by account"; nothing is saved.
    name: "11-investment-history",
    path: "/investments",
    act: async (page) => {
      await page.getByRole("group", { name: "Show by" }).getByRole("button", { name: "Account" }).click();
      await page.getByRole("heading", { name: "Balances over time" }).evaluate((el) => {
        el.scrollIntoView({ block: "start" });
        window.scrollBy(0, -76);
      });
    },
  },
  {
    // Scrolls to Deposits & withdrawals; nothing is saved.
    name: "12-investment-deposits",
    path: "/investments",
    act: async (page) => {
      await page.getByRole("heading", { name: "Deposits & Withdrawals" }).evaluate((el) => {
        el.scrollIntoView({ block: "start" });
        window.scrollBy(0, -76);
      });
    },
  },
  {
    // Opens an account's Edit dialog to show the words that link its transactions; nothing is saved.
    name: "13-investment-account-links",
    path: "/investments",
    act: async (page) => {
      await page.getByRole("button", { name: "Edit Stocks & Shares ISA" }).first().click();
      await page.getByText(/^Links \d+ transactions?/).waitFor();
    },
  },
  {
    // Opens the sample payback that covers two August purchases; nothing is saved.
    name: "14-split-payback",
    path: "/transactions?start_date=2026-08-15&end_date=2026-09-30",
    act: async (page) => {
      await page.getByText("Sam Murphy - dinner & flights").first().click();
      await page.getByText("Split into", { exact: true }).waitFor();
    },
  },
  {
    // Opens a transfer missing its other side; nothing is matched or saved.
    name: "29-transfer-match",
    path: "/transactions",
    before: withTransfer,
    act: async (page) => {
      await page.getByText("Credit card payment", { exact: true }).first().click();
      await page.getByRole("button", { name: /^Match with/ }).waitFor();
    },
  },
  {
    name: "30-transfer-check",
    path: "/transactions?check=transfers",
    before: withTransferCheck,
    act: async (page) => { await page.getByRole("button", { name: /^Link Transfer to joint/ }).waitFor(); },
  },
  {
    // Opens the search for the purchase a payback is for; nothing is linked or saved.
    name: "28-link-payback",
    path: "/transactions?start_date=2026-09-01&end_date=2026-09-30",
    before: withUnlinkedPayback,
    act: async (page) => {
      await page.getByText("Sam Murphy", { exact: true }).first().click();
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await page.getByRole("button", { name: "Link to what it pays back" }).click();
      await page.getByText("Twice the amount").first().waitFor();
    },
  },
];

async function launch() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    // Playwright's own browser isn't installed: use the local Chrome instead.
    return chromium.launch({ headless: true, channel: "chrome" });
  }
}

(async () => {
  const only = new Set(process.argv.slice(2));
  const unknown = [...only].filter((n) => !SHOTS.some((s) => s.name === n));
  if (unknown.length) {
    console.error(`Unknown shot(s): ${unknown.join(", ")}. Known: ${SHOTS.map((s) => s.name).join(", ")}`);
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  try {
    // Another project's dev server can hold the port, so check this is SigmaSpend first.
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    if (!(await page.title()).includes("SigmaSpend")) {
      throw new Error(`${BASE_URL} isn't SigmaSpend. Set SCREENSHOT_BASE_URL to the port Vite printed.`);
    }

    for (const shot of SHOTS) {
      if (only.size && !only.has(shot.name)) continue;
      await page.unrouteAll();
      if (shot.before) await shot.before(page);
      await page.goto(BASE_URL + shot.path, { waitUntil: "networkidle" });
      if (shot.act) {
        await shot.act(page);
        await page.waitForLoadState("networkidle");
      }
      await page.waitForTimeout(1200); // let charts and panels finish animating
      await page.evaluate(() => document.activeElement?.blur?.()); // no caret or focus ring
      await page.mouse.move(0, 0);
      await page.screenshot({ path: path.join(OUT_DIR, `${shot.name}.png`) });
      console.log(`  ✓ ${shot.name}.png`);
    }
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error(`\nPage errors while capturing:\n  ${errors.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`\nSaved to docs/screenshots/`);
})();
