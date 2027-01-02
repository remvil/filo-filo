import test from 'node:test';
import assert from 'node:assert/strict';
import { pickType, clipSize, clipName, clock, fitInto } from '../js/record.js';

test('MP4 with AAC wins, WebM is the way out', () => {
  assert.match(pickType(() => true), /^video\/mp4;.*mp4a/);
  assert.equal(pickType(type => type === 'video/mp4'), 'video/mp4');
  assert.match(pickType(type => type.includes('webm')), /^video\/webm/);
  assert.equal(pickType(() => false), '');
});

test('the video keeps the shape of the screen, with even sides up to 1280', () => {
  assert.deepEqual(clipSize(1440, 900, 2), { w: 1280, h: 800 });
  assert.deepEqual(clipSize(412, 915, 2.6), { w: 576, h: 1280 });
  assert.deepEqual(clipSize(501, 301, 1), { w: 502, h: 302 });
});

test('file name and elapsed time', () => {
  const day = new Date(2027, 0, 2, 9, 5);
  assert.equal(clipName(day, 'video/mp4;codecs=avc1'), 'filo-filo-2027-01-02-0905.mp4');
  assert.equal(clipName(day, 'video/webm'), 'filo-filo-2027-01-02-0905.webm');
  assert.equal(clock(7.9), '0:07');
});

test('a screen turned while recording is fitted, not stretched', () => {
  assert.deepEqual(fitInto(2560, 1520, 1280, 760), { x: 0, y: 0, w: 1280, h: 760 });
  const turned = fitInto(780, 1688, 1280, 590);
  assert.ok(Math.abs(turned.w / turned.h - 780 / 1688) < 0.01);
  assert.equal(turned.h, 590);
});
