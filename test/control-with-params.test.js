const test = require('node:test');
const assert = require('node:assert/strict');
const control = require('../src/lib/control');
const P = require('../src/lib/control-params');

// The grid of test/firmware-mirror.test.js.
const SAMPLES = [
  [0, 0],
  [50, 50],
  [300, 300],
  [100, 900],
  [301, 100],
  [400, 100],
  [700, 100],
  [1e6, 1],
  [-1, 80],
  [80, -1],
  [NaN, 40],
  [40, Infinity],
  [3 * 100, 100],
  [3.2 * 100, 100]
];
const PANELS = ['OLED', 'QLED', 'LED'];

function assertSameLaw(law) {
  for (const [luxTop, luxBot] of SAMPLES) {
    const at = `${luxTop}/${luxBot}`;
    assert.equal(law.glareRatio(luxTop, luxBot), control.glareRatio(luxTop, luxBot), at);
    for (const panel of PANELS) {
      for (const targetAngle of [0, 7]) {
        assert.equal(
          law.calcOptimalAngle(luxTop, luxBot, panel, targetAngle),
          control.calcOptimalAngle(luxTop, luxBot, panel, targetAngle),
          at
        );
        const sample = { luxTop, luxBot, panel, targetAngle };
        assert.deepEqual(law.compute(sample), control.compute(sample), at);
      }
    }
  }
  for (const next of [0, 0.5, 1, 1.01, 5]) {
    assert.equal(law.shouldMove(0, next), control.shouldMove(0, next));
  }
}

test('withParams with nothing, or with the firmware values, is the firmware law', () => {
  assertSameLaw(control.withParams());
  assertSameLaw(control.withParams({}));
  assertSameLaw(control.withParams(null));
  assertSameLaw(control.withParams(P));
});

test('a missing or non-numeric key falls back to the firmware value', () => {
  assertSameLaw(
    control.withParams({ glareThreshold: undefined, gainDegPerRatio: NaN, deadbandDeg: '9', minLux: null })
  );
  const law = control.withParams({ glareThreshold: 2 });
  // Ratio 4: two units above the new threshold, at the firmware gain.
  assert.equal(law.calcOptimalAngle(400, 100, 'OLED'), 2 * P.gainDegPerRatio);
});

test('a lower threshold tilts earlier, a higher one later', () => {
  // Ratio 2.5: below the firmware threshold of 3.
  assert.equal(control.calcOptimalAngle(250, 100, 'OLED'), 0);
  assert.ok(control.withParams({ glareThreshold: 2 }).calcOptimalAngle(250, 100, 'OLED') > 0);
  // Ratio 5: above it.
  assert.ok(control.calcOptimalAngle(500, 100, 'OLED') > 0);
  assert.equal(control.withParams({ glareThreshold: 6 }).calcOptimalAngle(500, 100, 'OLED'), 0);
});

test('a higher gain tilts more, and the panel limit still caps it', () => {
  const law = control.withParams({ gainDegPerRatio: 10 });
  assert.equal(law.calcOptimalAngle(400, 100, 'LED'), 10);
  assert.equal(law.calcOptimalAngle(900, 100, 'LED'), P.limits.LED);
  assert.throws(() => law.calcOptimalAngle(400, 100, 'toString'), /unknown panel type/);
});

test('the chosen deadband decides whether compute() moves', () => {
  const law = control.withParams({ deadbandDeg: 4 });
  assert.equal(law.shouldMove(0, 4), false);
  assert.equal(law.shouldMove(0, 4.1), true);
  // Ratio 3.5 asks for 2.5 degrees: past the firmware deadband, inside this one.
  const sample = { luxTop: 350, luxBot: 100, panel: 'OLED', targetAngle: 0 };
  assert.equal(control.compute(sample).move, true);
  assert.equal(law.compute(sample).move, false);
});

test('a failed read still holds the target under any thresholds', () => {
  const law = control.withParams({ glareThreshold: 1.5, gainDegPerRatio: 10 });
  assert.equal(law.glareRatio(-1, 80), null);
  assert.equal(law.calcOptimalAngle(-1, 80, 'OLED', 12), 12);
});

test('withParams leaves the shared exports on the firmware values', () => {
  control.withParams({ glareThreshold: 1.5, gainDegPerRatio: 10, deadbandDeg: 5 });
  assert.equal(control.GLARE_THRESHOLD, P.glareThreshold);
  assert.equal(control.calcOptimalAngle(400, 100, 'OLED'), P.gainDegPerRatio);
});
