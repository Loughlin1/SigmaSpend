// src/features/ledger/utils/suggestions.js

// Rounded down, so a suggestion never looks surer than it is (79.9% isn't "80%", nothing is "100%").
export const confidencePercent = (confidence) => `${Math.floor(confidence * 100 + 1e-9)}%`;

/** What the API needs to accept or undo these: the suggestion as it was on screen. */
export const suggestionPicks = (expenses) => expenses.map(e => ({
  expense_id: e.id, category_id: e.suggestion.category_id,
}));
