// The three buckets of the 60/30/10 plan. The keys are stored in the database, so they keep
// their original names even though the split is now 60/30/10.
// Colours are one categorical set (checked for colour-blind separation); text is never drawn
// in them, and every chart that uses them also names each bucket in text.
export const BUCKETS = [
  { key: '50_needs',   name: 'Needs',   share: 0.6, colour: '#257de0', hint: 'Rent, bills, groceries, transport' },
  { key: '30_wants',   name: 'Wants',   share: 0.3, colour: '#f47230', hint: 'Eating out, shopping, hobbies' },
  { key: '20_savings', name: 'Savings', share: 0.1, colour: '#00b894', hint: 'Savings and investments' },
];

export const UNTAGGED = { key: '', name: 'Not in a bucket', colour: '#a0aec0' };

export const BUCKET_OPTIONS = [
  { value: '', label: 'No bucket' },
  ...BUCKETS.map(b => ({ value: b.key, label: `${b.name} (${Math.round(b.share * 100)}%)` })),
];

export const bucketByKey = (key) => BUCKETS.find(b => b.key === key) ?? UNTAGGED;
