const test = require('node:test');
const assert = require('node:assert/strict');
const { pushSample, toPolylines, thresholdY } = require('../src/lib/ratio-history');

const BOX = { width: 100, height: 60, yMax: 6 };

test('pushSample returns a new array and keeps only the last max samples', () => {
  const first = [1, 2, 3];
  const next = pushSample(first, 4, 3);
  assert.deepEqual(next, [2, 3, 4]);
  assert.deepEqual(first, [1, 2, 3], 'the input is not changed');

  let buf = [];
  for (let i = 0; i < 400; i++) buf = pushSample(buf, i, 150);
  assert.equal(buf.length, 150);
  assert.equal(buf[0], 250);
  assert.equal(buf[149], 399);
});

test('pushSample stores anything that is not a finite number as "no reading"', () => {
  for (const bad of [null, undefined, NaN, Infinity, '3']) {
    assert.deepEqual(pushSample([1], bad, 10), [1, null]);
  }
  assert.deepEqual(pushSample([], 0, 10), [0], 'zero is a reading');
});

test('toPolylines starts a new line after every null and never draws it as zero', () => {
  assert.deepEqual(toPolylines([3, 3, null, 3, 3], BOX), ['0,30 25,30', '75,30 100,30']);
  assert.deepEqual(toPolylines([null, 3, null, null, 3, null], BOX), ['20,30', '80,30']);
  assert.deepEqual(toPolylines([null, null], BOX), []);
  assert.deepEqual(toPolylines([], BOX), []);
});

test('toPolylines scales y from the bottom and caps it at yMax', () => {
  assert.deepEqual(toPolylines([0, 3, 6, 60], { ...BOX, width: 90 }), ['0,60 30,30 60,0 90,0']);
});

test('toPolylines handles a single sample without dividing by zero', () => {
  assert.deepEqual(toPolylines([3], BOX), ['0,30']);
});

test('toPolylines with slots keeps a fixed time window and puts the newest sample on the right', () => {
  assert.deepEqual(toPolylines([3, 3], { ...BOX, slots: 5 }), ['75,30 100,30']);
  assert.deepEqual(toPolylines([3, 3, 3, 3, 3], { ...BOX, slots: 5 }), ['0,30 25,30 50,30 75,30 100,30']);
});

test('thresholdY uses the same scale as the line', () => {
  assert.equal(thresholdY(3, BOX), 30);
  assert.equal(thresholdY(1.5, BOX), 45);
  assert.equal(toPolylines([3], BOX)[0], `0,${thresholdY(3, BOX)}`);
});
