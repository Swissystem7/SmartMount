const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STORAGE_KEY, DEFAULTS, parseHHMM, formatHHMM, inQuiet, load, save } = require('../src/lib/quiet-hours');

const at = (text) => parseHHMM(text);
const quiet = (now, start, end) => inQuiet(at(now), at(start), at(end));

test('parseHHMM reads a 24-hour clock', () => {
  assert.equal(parseHHMM('23:00'), 1380);
  assert.equal(parseHHMM('07:00'), 420);
  assert.equal(parseHHMM('00:00'), 0);
  assert.equal(parseHHMM('23:59'), 1439);
});

test('parseHHMM returns null for anything else', () => {
  for (const bad of ['', '7:00', '24:00', '12:60', '12:00:00', ' 12:00', 'noon', null, undefined, 1380, {}]) {
    assert.equal(parseHHMM(bad), null, String(bad));
  }
});

test('formatHHMM is the inverse of parseHHMM', () => {
  for (const text of ['00:00', '07:05', '12:30', '23:45']) assert.equal(formatHHMM(parseHHMM(text)), text);
});

test('a window that crosses midnight covers both sides of it', () => {
  for (const now of ['23:00', '23:59', '00:00', '03:30', '06:59']) {
    assert.equal(quiet(now, '23:00', '07:00'), true, now);
  }
  for (const now of ['07:00', '12:00', '22:59']) assert.equal(quiet(now, '23:00', '07:00'), false, now);
});

test('a same-day window includes its start and not its end', () => {
  assert.equal(quiet('12:59', '13:00', '15:00'), false);
  assert.equal(quiet('13:00', '13:00', '15:00'), true);
  assert.equal(quiet('14:59', '13:00', '15:00'), true);
  assert.equal(quiet('15:00', '13:00', '15:00'), false);
});

test('equal start and end is an empty window', () => {
  assert.equal(quiet('08:00', '08:00', '08:00'), false);
  assert.equal(quiet('20:00', '08:00', '08:00'), false);
});

test('bad input is never quiet', () => {
  for (const bad of [null, undefined, NaN, -1, 1440, '60']) {
    assert.equal(inQuiet(bad, 0, 600), false);
    assert.equal(inQuiet(60, bad, 600), false);
    assert.equal(inQuiet(60, 0, bad), false);
  }
});

test('settings round-trip, and broken storage gives night mode off at 23:00-07:00', () => {
  const data = {};
  const storage = {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    }
  };
  assert.equal(STORAGE_KEY, 'smartmount_lab_quiet_v1');
  assert.deepEqual(load(storage), DEFAULTS);
  assert.deepEqual(DEFAULTS, { on: false, start: '23:00', end: '07:00' });
  assert.equal(save(storage, { on: true, start: '22:30', end: '06:15' }), true);
  assert.deepEqual(load(storage), { on: true, start: '22:30', end: '06:15' });
  data[STORAGE_KEY] = '{"on":"yes","start":"99:99","end":"06:15"}';
  assert.deepEqual(load(storage), { on: false, start: '23:00', end: '06:15' });
  data[STORAGE_KEY] = '{oops';
  assert.deepEqual(load(storage), DEFAULTS);
  assert.deepEqual(load(undefined), DEFAULTS);
  assert.equal(save(undefined, DEFAULTS), false);
});

test('quiet hours stay out of the control law', () => {
  const law = fs.readFileSync(path.join(__dirname, '../src/lib/control.js'), 'utf8');
  assert.doesNotMatch(law, /quiet|SM_QUIET|isScheduleActive|resolveAutoTarget/i);
});
