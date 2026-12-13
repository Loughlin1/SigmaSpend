import { describe, it, expect } from 'vitest';
import { similarSearchTerm, suggestRuleKeyword } from './ruleKeyword';

describe('suggestRuleKeyword', () => {
  it.each([
    ['TESCO STORES 3297 29/09', 'tesco stores'],
    ['Tesco Weekly Shop September', 'tesco weekly shop'],
    ['CARD PAYMENT TO NETFLIX.COM', 'netflix.com'],
    ['Edinburgh Castle Entry x2', 'edinburgh castle entry'],
    ['Starbucks x7', 'starbucks'],
    ['DD Octopus Energy Ref 12345678', 'octopus energy'],
    ['Transfer from Current September', 'transfer'],
    ['MCDONALDS, LONDON', 'mcdonalds'],
    ['Amazon Mktp 29/09 Prime', 'amazon mktp'],
    ['Pret A Manger (Kings Cross) 2026-09-28', 'pret a manger'],
  ])('%s -> %s', (description, expected) => {
    expect(suggestRuleKeyword(description)).toBe(expected);
  });

  it('always suggests a phrase that appears in the description', () => {
    for (const d of ['TESCO STORES 3297 29/09', 'Transfer from Current September', 'MCDONALDS, LONDON', 'Amazon Mktp 29/09 Prime']) {
      expect(d.toLowerCase()).toContain(suggestRuleKeyword(d));
    }
  });

  it('returns an empty string when nothing is left', () => {
    expect(suggestRuleKeyword('12345 29/09')).toBe('');
    expect(suggestRuleKeyword()).toBe('');
  });
});

describe('similarSearchTerm', () => {
  it.each([
    ['Tesco Weekly Shop September', 'tesco'],
    ['Pret A Manger (Kings Cross)', 'pret'],
    ['BP Station 0123', 'bp station'],
    ['CARD PAYMENT TO NETFLIX.COM', 'netflix.com'],
    ['12345', ''],
  ])('%s -> %s', (description, expected) => {
    expect(similarSearchTerm(description)).toBe(expected);
  });
});
