import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceOf } from '../js/stats.js';

test('the tag of a link is read from fr, and from da in links already shared', () => {
  assert.equal(sourceOf('?fr=wa', '', 'a.io'), 'wa');
  assert.equal(sourceOf('?da=wa', '', 'a.io'), 'wa');
  assert.equal(sourceOf('?da=ig&fr=wa', '', 'a.io'), 'wa');
  assert.equal(sourceOf('?fr=<b>', '', 'a.io'), '');
});
