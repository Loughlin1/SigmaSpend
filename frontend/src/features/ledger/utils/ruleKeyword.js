// src/features/ledger/utils/ruleKeyword.js
//
// Suggests a rule keyword from a transaction description by dropping the parts that
// change from one transaction to the next (dates, months, reference numbers, card
// jargon), so the rule catches next month's transaction too.
//   "TESCO STORES 3297 29/09"        -> "tesco stores"
//   "Tesco Weekly Shop September"    -> "tesco weekly shop"
//   "Transfer from Current"          -> "transfer"
//   "CARD PAYMENT TO NETFLIX.COM"    -> "netflix.com"
// The suggestion is only a starting point: the panel lets you edit it and previews matches.

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
];

// Words banks put around the merchant name.
const NOISE = [
  'card', 'payment', 'payments', 'purchase', 'pos', 'contactless', 'debit', 'credit',
  'visa', 'mastercard', 'dd', 'so', 'fpi', 'fpo', 'bgc', 'tfr', 'ref', 'reference',
  'direct', 'standing', 'order', 'to', 'from', 'on', 'at', 'gbp', 'ltd', 'limited', 'plc',
];

const SKIP = new Set([...MONTHS, ...NOISE]);
const MAX_WORDS = 3;

// Rules match the keyword as a phrase, so the suggestion must be words that sit next to
// each other in the description: skip leading noise, then take the first unbroken run
// of useful words, stopping at a dropped word or at punctuation between words.
const isUseful = (w) => w && !/\d/.test(w) && !SKIP.has(w) && !/^x\d*$/.test(w);

export function suggestRuleKeyword(description = '') {
  const run = [];
  for (const token of description.toLowerCase().split(/\s+/)) {
    const word = token.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    const hasLeadingPunct = /^[^a-z0-9]/.test(token);
    const hasTrailingPunct = /[^a-z0-9]$/.test(token);

    if (!isUseful(word)) {
      if (run.length) break;
      continue;
    }
    if (run.length && hasLeadingPunct) break;
    run.push(word);
    if (run.length === MAX_WORDS || hasTrailingPunct) break;
  }
  return run.join(' ');
}

// State of the rule builder in the transaction panel.
export const MIN_KEYWORD_LENGTH = 3;

export function emptyRule() {
  return { on: false, keyword: '', match_field: 'description', apply: true };
}

// Why this rule can't be created yet, or '' if it can.
export function ruleProblem(rule, categoryId, preview) {
  if (!rule.on) return '';
  if (!categoryId) return 'Pick a category for the rule';
  if (rule.keyword.trim().length < MIN_KEYWORD_LENGTH) return `Use at least ${MIN_KEYWORD_LENGTH} characters`;
  if (preview?.duplicate) return `A rule for “${preview.keyword}” already exists`;
  return '';
}

// A short search term for finding "more like this" in the transaction panel: the
// merchant-ish first word of the suggested keyword, or the first two words when the
// first is short ("pret a manger" -> "pret", "bp station" -> "bp station").
export function similarSearchTerm(description = '') {
  const words = suggestRuleKeyword(description).split(' ').filter(Boolean);
  if (!words.length) return '';
  return words[0].length >= 4 ? words[0] : words.slice(0, 2).join(' ');
}
