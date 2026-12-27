// The room behind the home page: what the sensors would read, what the shared
// control law answers, and what the couch sees. src/lib/room.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const control = require('../src/lib/control');
const P = require('../src/lib/control-params');
const timing = require('../src/lib/timing');
const R = require('../src/lib/room');

// The board can only stop on a whole motor step, 0.36 degrees apart.
const HALF_STEP = 0.5 / P.stepsPerDegree + 1e-6;

// Lets the sample period and the motor run for a while.
function live(room, seconds) {
  for (let i = 0; i < seconds * 100; i++) {
    if (i % (P.samplePeriodMs / 10) === 0) room.sample();
    room.runMotor(0.01);
  }
}

test('the top sensor sees the sun only while its rays come through the window', () => {
  const low = R.createRoom({ sun: 10 });
  assert.ok(low.lux[0] > 400 && low.lux[1] < 100, 'low sun: bright above, dim behind');
  const high = R.createRoom({ sun: 34 });
  assert.deepEqual(high.lux, [40, 35], 'high sun lands on the floor: room light only');
});

test('every sample is one compute() of the shared control law', () => {
  for (const panel of Object.keys(P.limits)) {
    for (let sun = 1; sun <= 40; sun += 3) {
      const room = R.createRoom({ sun });
      room.setPanel(panel);
      const before = room.target;
      room.sample();
      const [luxTop, luxBot] = room.lux;
      const law = control.compute({ luxTop, luxBot, panel, targetAngle: before });
      assert.equal(room.want, law.angle);
      assert.equal(room.target, law.targetAngle);
      assert.ok(room.target <= P.limits[panel] + HALF_STEP, `${panel} at ${sun}`);
      assert.equal(room.ratio, control.glareRatio(luxTop, luxBot));
    }
  }
});

test('the arm takes as long as the AccelStepper envelope in timing.js says', () => {
  const room = R.createRoom({ sun: 34 });
  room.command(30);
  let t = 0;
  while (room.position !== room.steps && t < 10) {
    room.runMotor(0.001);
    t += 0.001;
  }
  const expected = timing.moveProfile({ fromDeg: 0, toDeg: 30 }).tTotalSec;
  assert.ok(Math.abs(t - expected) < 0.12, `${t.toFixed(2)} s against ${expected.toFixed(2)} s`);
  assert.ok(Math.abs(room.tilt() - 30) < 0.2);
});

test('a target that changes in mid-move brakes first and still arrives', () => {
  const room = R.createRoom({ sun: 34 });
  room.command(30);
  for (let i = 0; i < 60; i++) room.runMotor(0.01);
  room.command(0);
  const at = room.position;
  room.runMotor(0.01);
  assert.ok(room.position > at, 'it cannot stop at once');
  for (let i = 0; i < 400; i++) room.runMotor(0.01);
  assert.equal(room.position, 0);
});

test('a smaller panel limit pulls a leaning screen back to it', () => {
  const room = R.createRoom({ sun: 34 });
  room.command(38);
  room.setPanel('LED');
  assert.ok(Math.abs(room.target - 20) <= HALF_STEP);
  room.setAuto(false);
  assert.equal(room.target, 0, 'off is upright');
  room.setSun(10);
  live(room, 5);
  assert.equal(room.tilt(), 0, 'and it stays there in the sun');
});

test('the sun is kept between sunset and noon', () => {
  const room = R.createRoom();
  room.setSun(-5);
  assert.equal(room.sun, R.SUN_MIN);
  room.setSun(90);
  assert.equal(room.sun, R.SUN_MAX);
});

test('from the couch: an upright screen mirrors the sun or the window, a leaning one is clean', () => {
  const room = R.createRoom({ sun: 34 });
  const states = new Set();
  for (let sun = 1; sun <= 40; sun += 0.5) {
    room.setSun(sun);
    const seen = room.fromCouch();
    states.add(seen.state);
    if (seen.state === 'sun') assert.ok(seen.sunAt >= 0 && seen.sunAt < 1 && room.sunInEyes());
    else assert.equal(seen.sunAt, null);
  }
  assert.deepEqual([...states].sort(), ['sun', 'window'], 'never clean without a lean');
  room.setSun(10);
  live(room, 10);
  assert.equal(room.fromCouch().state, 'clean');
  assert.equal(room.sunInEyes(), false);
});

test('mirrorRow obeys the law of reflection', () => {
  const upright = R.mirrorRow(0, 0);
  const slope = (R.EYE.y - R.PIVOT.y) / (R.EYE.x - R.PIVOT.x);
  assert.ok(
    Math.abs(upright.elevation + (Math.atan(slope) * 180) / Math.PI) < 1e-9,
    'upright: up at the angle it came'
  );
  const leaning = R.mirrorRow(0, 10);
  assert.ok(Math.abs(upright.elevation - leaning.elevation - 20) < 1e-9, 'a lean of 10 turns the ray by 20');
  assert.equal(R.mirrorRow(0, 50), null, 'a mirror that looks at the floor shows no window');
});

test('dead sensor: the screen holds, and the old bug is where it would have slammed', () => {
  const room = R.createRoom({ sun: 10 });
  room.breakIt('sensor');
  const held = room.tilt();
  assert.ok(held > 5 && held < 38);
  live(room, 6);
  assert.equal(room.ratio, null);
  assert.equal(room.lux[1], -1);
  assert.equal(room.tilt(), held);
  assert.equal(room.oldWant, P.limits.OLED, 'the old code went to the limit');
});

test('99 degrees over the network stops at the limit of the panel', () => {
  for (const panel of ['QLED', 'LED']) {
    const room = R.createRoom({ sun: 10 });
    room.setPanel(panel);
    room.breakIt('cap');
    live(room, 6);
    assert.ok(Math.abs(room.tilt() - P.limits[panel]) < 0.2);
    assert.equal(room.auto, false);
  }
});

test('a reboot in mid-tilt: the next command lands on top of the real angle', () => {
  const room = R.createRoom({ sun: 10 });
  live(room, 6);
  const real = room.tilt();
  room.breakIt('boot');
  assert.equal(room.position, 0);
  assert.ok(Math.abs(room.tilt() - real) < 1e-9, 'the arm itself did not move');
  room.command(15);
  live(room, 4);
  assert.ok(Math.abs(room.tilt() - real - 15) < 0.4);
  const wrong = room.tilt();
  room.repair();
  assert.equal(room.drift, 0);
  assert.ok(Math.abs(room.tilt() - wrong) < 0.4, 'the repair teaches it the angle, it does not jump');
});

test('a repair gives the visitor back their own panel and switch', () => {
  const room = R.createRoom({ sun: 10 });
  room.setPanel('LED');
  room.setAuto(false);
  room.breakIt('sensor');
  assert.equal(room.panel, 'OLED');
  room.breakIt('wifi');
  assert.equal(room.panel, 'LED');
  assert.equal(room.auto, true);
  room.repair();
  assert.equal(room.panel, 'LED');
  assert.equal(room.auto, false);
  assert.equal(room.fault, null);
});
