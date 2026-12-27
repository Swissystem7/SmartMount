const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { writeIfChanged } = require('../scripts/sync-control-params.js');

test('the params sync writes a changed file and leaves an up-to-date one alone', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-params-'));
  const file = path.join(dir, 'out.js');
  try {
    writeIfChanged(file, 'one');
    assert.equal(fs.readFileSync(file, 'utf8'), 'one');

    writeIfChanged(file, 'two');
    assert.equal(fs.readFileSync(file, 'utf8'), 'two');

    const old = new Date(2020, 0, 1);
    fs.utimesSync(file, old, old);
    writeIfChanged(file, 'two');
    assert.equal(fs.statSync(file).mtimeMs, old.getTime());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
