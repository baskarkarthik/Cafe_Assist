import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatInrFromPaise,
  formatKgFromGrams,
  formatStorageLabel,
  formatTimeLeft,
} from './format.ts';

test('formatInrFromPaise formats whole rupees and paise cleanly in INR', () => {
  assert.equal(formatInrFromPaise(17600), '₹176');
  assert.equal(formatInrFromPaise(32050), '₹320.50');
  assert.equal(formatInrFromPaise(100000), '₹1,000');
});

test('formatKgFromGrams converts grams to two-decimal kg string', () => {
  assert.equal(formatKgFromGrams(190), '0.19 kg');
  assert.equal(formatKgFromGrams(2450), '2.45 kg');
});

test('formatStorageLabel maps storage enums to readable labels', () => {
  assert.equal(formatStorageLabel('ambient'), 'Ambient Tray');
  assert.equal(formatStorageLabel('refrigerated_4c'), 'Chilled 4°C');
  assert.equal(formatStorageLabel('hot_hold_60c'), 'Hot Hold 60°C');
});

test('formatTimeLeft reports Expired for past timestamps and countdown for future', () => {
  const past = new Date(Date.now() - 60_000).toISOString();
  assert.equal(formatTimeLeft(past), 'Expired');

  const future = new Date(Date.now() + 95 * 60_000).toISOString();
  const label = formatTimeLeft(future);
  assert.match(label, /^1h 3[45]m left$/);
});
