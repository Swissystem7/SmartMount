const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/lib/control-params');
const { STORAGE_KEY, RANGES, clampParams, isDefault, load, save } = require('../src/lib/lab-params');

const FIRMWARE = { glareThreshold: P.glareThreshold, gainDegPerRatio: P.gainDegPerRatio, deadbandDeg: P.deadbandDeg };

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (Object.hasOwn(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    }
  };
}

test('every firmware value sits inside its range and on a step', () => {
  assert.deepEqual(Object.keys(RANGES), Object.keys(FIRMWARE));
  for (const [key, value] of Object.entries(FIRMWARE)) {
    assert.ok(value >= RANGES[key].min && value <= RANGES[key].max, key);
    assert.equal(clampParams({ [key]: value })[key], value, key);
  }
});

test('clampParams keeps values inside the range', () => {
  assert.deepEqual(clampParams({ glareThreshold: -4, gainDegPerRatio: 0, deadbandDeg: 0 }), {
    glareThreshold: 1.5,
    gainDegPerRatio: 1,
    deadbandDeg: 0.5
  });
  assert.deepEqual(clampParams({ glareThreshold: 99, gainDegPerRatio: 99, deadbandDeg: 99 }), {
    glareThreshold: 6,
    gainDegPerRatio: 10,
    deadbandDeg: 5
  });
});

test('clampParams snaps to the step without float dust', () => {
  assert.deepEqual(clampParams({ glareThreshold: 2.34, gainDegPerRatio: 4.3, deadbandDeg: 1.2 }), {
    glareThreshold: 2.3,
    gainDegPerRatio: 4.5,
    deadbandDeg: 1
  });
  for (let i = 0; i <= 45; i++) {
    const v = Number((1.5 + i / 10).toFixed(1));
    assert.equal(clampParams({ glareThreshold: v }).glareThreshold, v);
  }
});

test('clampParams falls back to the firmware value for anything that is not a number', () => {
  for (const bad of [undefined, null, {}, [], 'x', 7]) assert.deepEqual(clampParams(bad), FIRMWARE);
  assert.deepEqual(clampParams({ glareThreshold: '2', gainDegPerRatio: NaN, deadbandDeg: Infinity }), FIRMWARE);
});

test('isDefault is true only for the firmware values', () => {
  assert.equal(isDefault(FIRMWARE), true);
  for (const key of Object.keys(FIRMWARE)) {
    assert.equal(isDefault({ ...FIRMWARE, [key]: RANGES[key].max }), false, key);
  }
});

test('save and load round-trip through storage', () => {
  const storage = fakeStorage();
  const mine = { glareThreshold: 2.2, gainDegPerRatio: 7.5, deadbandDeg: 2 };
  assert.equal(STORAGE_KEY, 'smartmount_lab_params_v1');
  assert.equal(save(storage, mine), true);
  assert.deepEqual(Object.keys(storage.data), [STORAGE_KEY]);
  assert.deepEqual(load(storage), mine);
});

test('load cleans up out-of-range stored values', () => {
  const storage = fakeStorage({ [STORAGE_KEY]: '{"glareThreshold":50,"extra":1}' });
  assert.deepEqual(load(storage), { ...FIRMWARE, glareThreshold: 6 });
});

test('broken, empty or blocked storage gives the firmware values and never throws', () => {
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    }
  };
  for (const text of ['{oops', '', 'null', '[]', '"3"']) {
    assert.deepEqual(load(fakeStorage({ [STORAGE_KEY]: text })), FIRMWARE, text);
  }
  assert.deepEqual(load(fakeStorage()), FIRMWARE);
  assert.deepEqual(load(blocked), FIRMWARE);
  assert.deepEqual(load(undefined), FIRMWARE);
  assert.equal(save(blocked, FIRMWARE), false);
  assert.equal(save(null, FIRMWARE), false);
});
