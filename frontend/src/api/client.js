// src/api/client.js
import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': import.meta.env.VITE_API_KEY,
  },
});

export const expenseApi = {
  getAll: (params) => apiClient.get('/expenses/', { params }).then(res => res.data),
  getById: (id) => apiClient.get(`/expenses/${id}`).then(res => res.data),
  create: (data) => apiClient.post('/expenses/', data).then(res => res.data),
  update: (id, data) => apiClient.put(`/expenses/${id}`, data).then(res => res.data),
  delete: (id) => apiClient.delete(`/expenses/${id}`).then(res => res.data),
  getSummary: (params) => apiClient.get('/expenses/analytics/summary', { params }).then(res => res.data),
  getYears: (params) => apiClient.get('/expenses/analytics/years', { params }).then(res => res.data),
  bulkClassify: (expenseIds, categoryId) =>
    apiClient.post('/expenses/bulk-classify', {
      expense_ids: expenseIds,
      category_id: categoryId
    }).then(res => res.data),
  bulkDelete: (expenseIds) =>
    apiClient.post('/expenses/bulk-delete', { expense_ids: expenseIds }).then(res => res.data),
  bulkUpdateType: (expenseIds, isIncome) =>
    apiClient.post('/expenses/bulk-update-type', { expense_ids: expenseIds, is_income: isIncome }).then(res => res.data),
  bulkReclassify: (expenseIds) =>
    apiClient.post('/expenses/bulk-reclassify', { expense_ids: expenseIds }).then(res => res.data),
  bulkAssignHoliday: (expenseIds, holidayId) =>
    apiClient.post('/expenses/bulk-assign-holiday', { expense_ids: expenseIds, holiday_id: holidayId }).then(res => res.data),
};

// Categories suggested for uncategorised transactions. picks: [{ expense_id, category_id }].
export const suggestionsApi = {
  summary: () => apiClient.get('/suggestions/').then(res => res.data),
  refresh: () => apiClient.post('/suggestions/refresh').then(res => res.data),
  accept: (picks) => apiClient.post('/suggestions/accept', { items: picks }).then(res => res.data),
  reject: (expenseIds) => apiClient.post('/suggestions/reject', { expense_ids: expenseIds }).then(res => res.data),
  restore: (picks) => apiClient.post('/suggestions/restore', { items: picks }).then(res => res.data),
};

// Possible duplicates, unusual amounts and likely wrong categories.
export const checksApi = {
  summary: () => apiClient.get('/checks/').then(res => res.data),
  run: () => apiClient.post('/checks/run').then(res => res.data),
  dismiss: (flagIds) => apiClient.post('/checks/dismiss', { flag_ids: flagIds }).then(res => res.data),
  reopen: (flagIds) => apiClient.post('/checks/reopen', { flag_ids: flagIds }).then(res => res.data),
};

// Transfers between your own accounts: how many lack their other side, and one transaction's match.
export const transfersApi = {
  summary: () => apiClient.get('/transfers/').then(res => res.data),
  match: (expenseId) => apiClient.get(`/transfers/${expenseId}`).then(res => res.data),
  check: () => apiClient.get('/transfers/check').then(res => res.data),
  link: (moneyOutId, moneyInId) =>
    apiClient.post('/transfers/link', { money_out_id: moneyOutId, money_in_id: moneyInId }).then(res => res.data),
};

export const ingestionApi = {
  // importId is any id you make up; getProgress uses it to follow the import while it runs.
  uploadStatement: (files, accountId, importId) => {
    const formData = new FormData();
    if (Array.isArray(files)) {
      files.forEach((file) => formData.append('files', file));
    } else {
      formData.append('files', files);
    }
    return apiClient.post('/upload/statement', formData, {
      params: { account_id: accountId, progress_id: importId },
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(res => res.data);
  },
  getProgress: (importId) =>
    apiClient.get(`/upload/progress/${encodeURIComponent(importId)}`).then(res => res.data),
};

export const accountsApi = {
  getAccounts: (params) => apiClient.get('/accounts/', { params }).then(res => res.data),
  createAccount: (data) => apiClient.post('/accounts/', data).then(res => res.data),
  updateAccount: (accountId, data) => apiClient.put(`/accounts/${encodeURIComponent(accountId)}`, data).then(res => res.data),
};

export const categoryApi = {
  getAll: () => apiClient.get('/categories/').then(res => res.data),
  create: (data) => apiClient.post('/categories/', data).then(res => res.data),
  // data: { name, icon, parent_id }, all saved as sent.
  update: (id, data) => apiClient.put(`/categories/${id}`, data).then(res => res.data),
  // What deleting it would affect: { transactions, rules, budgets, subcategories, counted_as }.
  usage: (id) => apiClient.get(`/categories/${id}/usage`).then(res => res.data),
  // Every transaction filed in it or its subcategories, newest first.
  transactions: (id) => apiClient.get(`/categories/${id}/transactions`).then(res => res.data),
  // moveTo: the category to move its transactions and rules to; null leaves them uncategorised.
  delete: (id, moveTo = null) =>
    apiClient.delete(`/categories/${id}`, { params: moveTo == null ? {} : { move_to: moveTo } }).then(res => res.data),
  updateBucket: (categoryId, bucket) =>
    apiClient.patch(`/categories/${categoryId}/bucket`, { bucket }).then(res => res.data),
};

// Planning settings for the Purchase check page (expected return, date of birth, retirement age).
export const incomeApi = {
  get: () => apiClient.get('/income/').then(res => res.data),
  updateSettings: (changes) => apiClient.put('/income/', changes).then(res => res.data),
};

// Pay history: each entry is the pay from a month (YYYY-MM) until the next change.
export const payApi = {
  list: () => apiClient.get('/pay-periods/').then(res => res.data),
  setFrom: (month, changes) => apiClient.put(`/pay-periods/${month}`, changes).then(res => res.data),
  remove: (month) => apiClient.delete(`/pay-periods/${month}`),
};

// Payslips: `read` gives the figures found in a PDF to check (nothing is saved until `create`);
// each saved one comes back checked and matched to its bank transaction.
export const payslipApi = {
  list: () => apiClient.get('/payslips/').then(res => res.data),
  read: (file, password) => {
    const formData = new FormData();
    formData.append('file', file);
    if (password) formData.append('password', password);
    return apiClient.post('/payslips/read', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(res => res.data);
  },
  create: (data) => apiClient.post('/payslips/', data).then(res => res.data),
  update: (id, data) => apiClient.put(`/payslips/${id}`, data).then(res => res.data),
  remove: (id) => apiClient.delete(`/payslips/${id}`),
  // Money in around the pay date, to pick the payment from; a null id matches automatically.
  transactions: (id) => apiClient.get(`/payslips/${id}/transactions`).then(res => res.data),
  chooseTransaction: (id, transactionId) =>
    apiClient.put(`/payslips/${id}/transaction`, { transaction_id: transactionId }).then(res => res.data),
};

// Tax page: one UK tax year's pay, interest, other income and capital gains, with an estimate.
// startYear is 2026 for 2026/27; entries are what's typed in by hand.
export const taxApi = {
  year: (startYear) => apiClient.get('/tax/', { params: { start_year: startYear ?? undefined } }).then(res => res.data),
  addEntry: (startYear, data) => apiClient.post(`/tax/${startYear}/entries`, data).then(res => res.data),
  updateEntry: (id, data) => apiClient.put(`/tax/entries/${id}`, data).then(res => res.data),
  removeEntry: (id) => apiClient.delete(`/tax/entries/${id}`),
  setInterestTaxFree: (accountId, taxFree) => apiClient.put(`/tax/bank-accounts/${accountId}`, { tax_free: taxFree }),
};

// Property page: what's been typed in (null = left at its starting value).
export const propertyApi = {
  get: () => apiClient.get('/property/').then(res => res.data),
  update: (changes) => apiClient.put('/property/', changes).then(res => res.data),
};

// Investments page: investment and savings accounts (apart from bank accounts), their
// balances by date (YYYY-MM-DD), and the page summary (totals over time, monthly contributions).
export const investmentsApi = {
  summary: (params) => apiClient.get('/investments/summary', { params }).then(res => res.data),
  // Transactions in the investing and saving categories; params: { start_date, end_date } (optional).
  transactions: (params) => apiClient.get('/investments/transactions', { params }).then(res => res.data),
  // What words would link to an account: { count, examples, taken, taken_by }. accountId is
  // the account being edited (its own words are left out of the others).
  matchPreview: (terms, accountId) => {
    const params = new URLSearchParams();
    terms.forEach(t => params.append('terms', t));
    if (accountId) params.append('account_id', accountId);
    return apiClient.get(`/investments/match-preview?${params}`).then(res => res.data);
  },
  accounts: () => apiClient.get('/investments/accounts').then(res => res.data),
  createAccount: (data) => apiClient.post('/investments/accounts/', data).then(res => res.data),
  updateAccount: (id, changes) => apiClient.put(`/investments/accounts/${id}`, changes).then(res => res.data),
  removeAccount: (id) => apiClient.delete(`/investments/accounts/${id}`),
  // Groups: named sets of accounts totalled together; data is { name, account_ids }.
  createGroup: (data) => apiClient.post('/investments/groups/', data).then(res => res.data),
  updateGroup: (id, changes) => apiClient.put(`/investments/groups/${id}`, changes).then(res => res.data),
  removeGroup: (id) => apiClient.delete(`/investments/groups/${id}`),
  // balances: [{ account_id, balance }]; a null balance removes that account's balance on the day.
  saveBalances: (day, balances) => apiClient.put(`/investments/balances/${day}`, { balances }).then(res => res.data),
  removeBalances: (day) => apiClient.delete(`/investments/balances/${day}`),
};

export const banksApi = {
  getAll: () => apiClient.get('/banks/').then(res => res.data),
};

export const rulesApi = {
  getAll: (params) => apiClient.get('/rules/', { params }).then(res => res.data),
  create: (payload) => apiClient.post('/rules/', payload).then(res => res.data),
  update: (id, payload) => apiClient.put(`/rules/${id}`, payload).then(res => res.data),
  // What a rule would match before it's created: counts by category and a few examples.
  preview: (params, config) => apiClient.get('/rules/preview', { params, ...config }).then(res => res.data),
  delete: (id) => apiClient.delete(`/rules/${id}`).then(res => res.data),
};

export const budgetApi = {
  getAll: () => apiClient.get('/budgets/').then(res => res.data),
  upsert: (categoryId, data) => apiClient.put(`/budgets/${categoryId}`, data).then(res => res.data),
  delete: (categoryId) => apiClient.delete(`/budgets/${categoryId}`).then(res => res.data),
};

export const bucketBudgetApi = {
  getAll: () => apiClient.get('/bucket-budgets/').then(res => res.data),
  upsert: (bucketKey, amount) => apiClient.put(`/bucket-budgets/${bucketKey}`, { amount }).then(res => res.data),
  delete: (bucketKey) => apiClient.delete(`/bucket-budgets/${bucketKey}`).then(res => res.data),
};

export const holidaysApi = {
  getAll: () => apiClient.get('/holidays/').then(res => res.data),
  create: (data) => apiClient.post('/holidays/', data).then(res => res.data),
  update: (id, data) => apiClient.put(`/holidays/${id}`, data).then(res => res.data),
  delete: (id) => apiClient.delete(`/holidays/${id}`).then(res => res.data),
  getSummary: (holidayId) =>
    apiClient.get('/expenses/analytics/summary', { params: { holiday_id: holidayId, group_by: 'day' } }).then(res => res.data),
};

export const backupApi = {
  list: () => apiClient.get('/backup/list').then(res => res.data),
  trigger: () => apiClient.post('/backup/trigger').then(res => res.data),
};

export const logsApi = {
  getLogs: (params) => apiClient.get('/logs', { params }).then(res => res.data),
  getModules: () => apiClient.get('/logs/modules').then(res => res.data),
  getLevels: () => apiClient.get('/logs/levels').then(res => res.data),
};