import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeRegex, parsePagination } from '../src/utils/helpers.js';

test('pagination uses the first page and configured default limit', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10, skip: 0 });
  assert.deepEqual(parsePagination({}, 25), { page: 1, limit: 25, skip: 0 });
});

test('pagination calculates offsets for valid integer query values', () => {
  assert.deepEqual(parsePagination({ page: '3', limit: '20' }), { page: 3, limit: 20, skip: 40 });
});

test('pagination bounds page size and rejects malformed numeric values', () => {
  assert.deepEqual(parsePagination({ page: '2abc', limit: '200' }), { page: 1, limit: 100, skip: 0 });
  assert.deepEqual(parsePagination({ page: '-2', limit: '2.5' }), { page: 1, limit: 10, skip: 0 });
});

test('search text is escaped before it is used as a regular expression', () => {
  const search = 'BLY-(2026)+[draft]?';
  const result = new RegExp(escapeRegex(search));
  assert.equal(result.test(search), true);
  assert.equal(result.test('BLY-2026draft'), false);
});
