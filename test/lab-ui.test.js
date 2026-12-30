const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'lab/index.html'), 'utf8');

const LIGHT_PRESET_KEYS = ['window', 'overhead', 'direct', 'low'];

function assertPressed(btn, on) {
  assert.equal(btn.classList.contains('on'), on, `${btn.id} class 'on' mismatch`);
  assert.equal(btn.getAttribute('aria-pressed'), String(on), `${btn.id} aria-pressed mismatch`);
}

function fakeElement(id, initial = {}) {
  const listeners = {};
  const attrs = { ...initial.attrs };
  const classes = new Set(initial.classes || []);
  let text = initial.text || '';
  let val = initial.value !== undefined ? String(initial.value) : '0';
  const children = [];
  const el = {
    id,
    get value() { return val; },
    set value(v) { val = String(v); },
    checked: initial.checked || false,
    attrs,
    dataset: initial.dataset || {},
    style: {},
    children,
    innerHTML: '',
    get textContent() { return text; },
    set textContent(v) {
      text = String(v);
      if (!text) children.length = 0;
    },
    get className() { return [...classes].join(' '); },
    set className(v) {
      classes.clear();
      if (v) v.trim().split(/\s+/).forEach((c) => classes.add(c));
    },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: (c) => classes.has(c),
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    appendChild(child) { children.push(child); child.parent = el; return child; },
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    fire(type, eventObj = {}) {
      if (typeof this['on' + type] === 'function') {
        this['on' + type].call(this, eventObj);
      }
      (listeners[type] || []).forEach((fn) => {
        fn.call(this, eventObj);
      });
    },
    querySelector() { return fakeElement('sub-' + Math.random()); },
    // addLog prepends a row then trims via lastChild.remove(), so both have to
    // really mutate children or the 14-row cap would spin forever.
    prepend(child) { children.unshift(child); child.parent = el; },
    get lastChild() { return children.length ? children[children.length - 1] : null; },
    remove() {
      const i = el.parent ? el.parent.children.indexOf(el) : -1;
      if (i >= 0) el.parent.children.splice(i, 1);
    },
    parent: null,
    setPointerCapture() {},
    getScreenCTM() { return null; },
    createSVGPoint() { return { matrixTransform() { return { x: 0, y: 0 }; } }; },
  };
  return el;
}

function inlineScript() {
  const open = '<script>';
  const close = '</script>';
  const start = html.indexOf(open);
  assert.ok(start > 0, 'lab has an inline script');
  const end = html.indexOf(close, start);
  assert.ok(end > start);
  assert.equal(html.indexOf(open, end), -1, 'lab has exactly one inline script');
  return html.slice(start + open.length, end);
}

// The page's own src= list, so a module added to the page is loaded here too.
function pageLibs() {
  const libs = [...html.matchAll(/src="\.\.\/(src\/lib\/[\w-]+\.js)"/g)].map((m) => m[1]);
  assert.ok(libs.length >= 3, 'lab loads its shared modules');
  return libs;
}

function loadLabUi({ localStorage } = {}) {
  const elements = new Map();
  function getEl(id) {
    if (!elements.has(id)) {
      elements.set(id, fakeElement(id));
    }
    return elements.get(id);
  }

  // Pre-seed known elements with initial states from HTML
  const initialButtons = {
    cmdAuto: { attrs: { 'aria-pressed': 'true' }, classes: ['btn', 'on'] },
    failTop: { attrs: { 'aria-pressed': 'false' }, classes: ['btn', 'danger'] },
    failBot: { attrs: { 'aria-pressed': 'false' }, classes: ['btn', 'danger'] },
    failI2c: { attrs: { 'aria-pressed': 'false' }, classes: ['btn', 'danger'] },
    cutWifi: { attrs: { 'aria-pressed': 'false' }, classes: ['btn', 'danger'] },
    showNaive: { attrs: { 'aria-pressed': 'false' }, classes: ['btn'] },
    cmdOver: { attrs: {}, classes: ['btn'] },
    cmdStop: { attrs: {}, classes: ['btn', 'danger'] },
    bootLie: { attrs: { 'aria-pressed': 'false' }, classes: ['btn', 'danger'] },
    cmd15: { attrs: {}, classes: ['btn'] },
    p0: { attrs: { 'data-panel': '0', 'aria-pressed': 'true' }, classes: ['btn', 'on'] },
    p1: { attrs: { 'data-panel': '1', 'aria-pressed': 'false' }, classes: ['btn'] },
    p2: { attrs: { 'data-panel': '2', 'aria-pressed': 'false' }, classes: ['btn'] },
    clearLog: { attrs: { 'aria-label': 'נקה יומן אירועים' }, classes: ['btn'] },
  };

  // The lighting toolbar mirrors lab/index.html: only `window` starts pressed.
  for (const key of LIGHT_PRESET_KEYS) {
    const on = key === 'window';
    initialButtons['preset-' + key] = {
      attrs: { 'data-preset': key, 'aria-pressed': String(on) },
      classes: on ? ['btn', 'on'] : ['btn'],
      dataset: { preset: key },
    };
  }

  for (const [id, cfg] of Object.entries(initialButtons)) {
    elements.set(id, fakeElement(id, cfg));
  }

  elements.set('sunX', fakeElement('sunX', {
    value: '695',
    attrs: { min: '40', max: '760', dir: 'ltr', 'aria-valuemin': '40', 'aria-valuemax': '760' },
  }));
  elements.set('sunY', fakeElement('sunY', {
    value: '90',
    attrs: { min: '24', max: '300', dir: 'ltr', 'aria-valuemin': '24', 'aria-valuemax': '300' },
  }));

  const document = {
    getElementById: (id) => getEl(id),
    createElement: () => fakeElement('el-' + Math.random()),
    querySelectorAll: (sel) => {
      if (sel === '[data-panel]') {
        return [getEl('p0'), getEl('p1'), getEl('p2')];
      }
      if (sel === '#lightPresets [data-preset]') {
        return LIGHT_PRESET_KEYS.map((k) => getEl('preset-' + k));
      }
      return [];
    },
  };

  const ctx = vm.createContext({ document, localStorage, setInterval() { return 0; }, console });
  for (const lib of pageLibs()) {
    vm.runInContext(fs.readFileSync(path.join(root, lib), 'utf8'), ctx, { filename: lib });
  }
  vm.runInContext(inlineScript(), ctx, { filename: 'lab/index.html' });

  return {
    ctx,
    elements,
    getEl,
    preset: (key) => getEl('preset-' + key),
    get: (expr) => vm.runInContext(expr, ctx),
  };
}

test('lab/index.html contains accessible toolbar role="group" with aria-labels and aria-live on httpLog', () => {
  assert.ok(html.includes('role="group" aria-label="סוג פאנל"'));
  assert.ok(html.includes('role="group" aria-label="סימולציית כשל חיישנים"'));
  assert.ok(html.includes('role="group" aria-label="בקרת רשת וחוק נאיבי"'));
  assert.ok(html.includes('role="group" aria-label="פקודות תנועה ועצירת חירום"'));
  assert.ok(html.includes('role="group" aria-label="שקר אתחול וכיול"'));
  assert.ok(html.includes('<pre class="mono" id="httpLog" aria-live="polite">'));
});

test('lab UI initializes with cmdAuto active and aria-pressed=true, fault buttons unpressed', () => {
  const { getEl, get } = loadLabUi();
  assert.equal(get('autoMode'), true);

  const cmdAuto = getEl('cmdAuto');
  assertPressed(cmdAuto, true);

  const failTop = getEl('failTop');
  const failBot = getEl('failBot');
  const failI2c = getEl('failI2c');
  const cutWifi = getEl('cutWifi');
  const bootLie = getEl('bootLie');

  assertPressed(failTop, false);
  assertPressed(failBot, false);
  assertPressed(failI2c, false);
  assertPressed(cutWifi, false);
  assertPressed(bootLie, false);

  assert.equal(getEl('badgeAuto').textContent, 'auto ON');
  assert.equal(getEl('badgeWifi').textContent, 'WiFi UP');
  assert.equal(getEl('badgeI2c').textContent, 'I²C OK');
});

test('lab UI synchronizes failTop, failBot and failI2c with badge and aria-pressed', () => {
  const { getEl, get } = loadLabUi();
  const failTop = getEl('failTop');
  const failBot = getEl('failBot');
  const failI2c = getEl('failI2c');
  const badgeI2c = getEl('badgeI2c');

  // Trigger failTop
  failTop.fire('click');
  assert.equal(get('failTop'), true);
  assert.equal(get('failBot'), false);
  assertPressed(failTop, true);
  assertPressed(failBot, false);
  assertPressed(failI2c, false);
  assert.equal(badgeI2c.textContent, 'I²C OK');

  // Trigger failBot -> now both sensors fail, I2C bus is dead
  failBot.fire('click');
  assert.equal(get('failTop'), true);
  assert.equal(get('failBot'), true);
  assertPressed(failTop, true);
  assertPressed(failBot, true);
  assertPressed(failI2c, true);
  assert.equal(badgeI2c.textContent, 'I²C FAIL');

  // Clear failTop -> I2C bus is no longer completely dead
  failTop.fire('click');
  assert.equal(get('failTop'), false);
  assert.equal(get('failBot'), true);
  assertPressed(failTop, false);
  assertPressed(failBot, true);
  assertPressed(failI2c, false);
  assert.equal(badgeI2c.textContent, 'I²C OK');

  // Click failI2c directly -> activates both sensors
  failI2c.fire('click');
  assert.equal(get('failTop'), true);
  assert.equal(get('failBot'), true);
  assertPressed(failTop, true);
  assertPressed(failBot, true);
  assertPressed(failI2c, true);
  assert.equal(badgeI2c.textContent, 'I²C FAIL');

  // Click failI2c again -> clears both sensors
  failI2c.fire('click');
  assert.equal(get('failTop'), false);
  assert.equal(get('failBot'), false);
  assertPressed(failTop, false);
  assertPressed(failBot, false);
  assertPressed(failI2c, false);
  assert.equal(badgeI2c.textContent, 'I²C OK');
});

test('lab UI synchronizes cmdAuto state with /stop, manual commands, and cmdAuto clicks', () => {
  const { getEl, get } = loadLabUi();
  const cmdAuto = getEl('cmdAuto');
  const cmdStop = getEl('cmdStop');
  const cmd15 = getEl('cmd15');
  const badgeAuto = getEl('badgeAuto');

  assertPressed(cmdAuto, true);
  assert.equal(badgeAuto.textContent, 'auto ON');

  // Click cmdStop -> /stop stops auto mode
  cmdStop.fire('click');
  assert.equal(get('autoMode'), false);
  assertPressed(cmdAuto, false);
  assert.equal(badgeAuto.textContent, 'auto OFF (ידני)');

  // Click cmdAuto -> restores auto mode
  cmdAuto.fire('click');
  assert.equal(get('autoMode'), true);
  assertPressed(cmdAuto, true);
  assert.equal(badgeAuto.textContent, 'auto ON');

  // Manual move cmd15 -> turns off auto mode
  cmd15.fire('click');
  assert.equal(get('autoMode'), false);
  assertPressed(cmdAuto, false);
  assert.equal(badgeAuto.textContent, 'auto OFF (ידני)');
});

test('lab UI synchronizes cutWifi button with wifiUp state and badge', () => {
  const { getEl, get } = loadLabUi();
  const cutWifi = getEl('cutWifi');
  const badgeWifi = getEl('badgeWifi');

  assert.equal(get('wifiUp'), true);
  assertPressed(cutWifi, false);
  assert.equal(badgeWifi.textContent, 'WiFi UP');

  // Cut WiFi
  cutWifi.fire('click');
  assert.equal(get('wifiUp'), false);
  assertPressed(cutWifi, true);
  assert.equal(badgeWifi.textContent, 'WiFi DOWN');

  // Restore WiFi
  cutWifi.fire('click');
  assert.equal(get('wifiUp'), true);
  assertPressed(cutWifi, false);
  assert.equal(badgeWifi.textContent, 'WiFi UP');
});

test('lab UI toggles bootLie zero-calibration lie on and off cleanly', () => {
  const { getEl, get } = loadLabUi();
  const bootLie = getEl('bootLie');

  assert.equal(get('lieOffset'), 0);
  assertPressed(bootLie, false);

  // Click bootLie: injects lie offset
  bootLie.fire('click');
  assert.notEqual(get('lieOffset'), 0);
  assertPressed(bootLie, true);

  // Click bootLie again: restores truthful calibration
  bootLie.fire('click');
  assert.equal(get('lieOffset'), 0);
  assertPressed(bootLie, false);
});

test('lab/index.html declares the lighting preset toolbar with window pressed', () => {
  assert.ok(html.includes('role="group" aria-label="תרחישי תאורה בחדר" id="lightPresets"'));
  assert.match(html, /data-preset="window"[^>]*aria-pressed="true"/);
  for (const key of ['overhead', 'direct', 'low']) {
    assert.match(html, new RegExp(`data-preset="${key}"[^>]*aria-pressed="false"`));
  }
});

test('lab/index.html pins the sun sliders LTR so they track the scene, not the RTL page', () => {
  // The scene's x axis runs left-to-right; an RTL range input would invert it.
  assert.ok(html.includes('input[type=range]{width:100%;accent-color:#58a6ff;direction:ltr}'));
  assert.match(html, /id="sunX"[^>]*dir="ltr"[^>]*aria-valuemin="40"[^>]*aria-valuemax="760"[^>]*aria-valuenow="695"/);
  assert.match(html, /id="sunY"[^>]*dir="ltr"[^>]*aria-valuemin="24"[^>]*aria-valuemax="300"[^>]*aria-valuenow="90"/);
});

test('lab/index.html gives the keyboard-focusable sun a visible focus ring', () => {
  assert.match(html, /id="sun"[^>]*tabindex="0"[^>]*role="img"/);
  assert.ok(html.includes('#sun:focus,#sun:focus-visible{outline:none}'));
  assert.ok(html.includes('#sun:focus circle:first-child,#sun:focus-visible circle:first-child{stroke:#58a6ff'));
});

test('lab/index.html declares the log toolbar with a count and a clear button', () => {
  assert.ok(html.includes('role="group" aria-label="יומן אירועים"'));
  assert.match(html, /id="logCount"[^>]*>אין הודעות ביומן</);
  assert.match(html, /id="clearLog"[^>]*aria-label="נקה יומן אירועים"/);
});

test('lab UI boots with the window preset pressed and the sliders mirroring the light', () => {
  const { getEl, preset } = loadLabUi();

  assertPressed(preset('window'), true);
  for (const key of ['overhead', 'direct', 'low']) assertPressed(preset(key), false);

  assert.equal(getEl('sunX').value, '695');
  assert.equal(getEl('sunY').value, '90');
  assert.equal(getEl('sunX').getAttribute('aria-valuenow'), '695');
  assert.equal(getEl('sunY').getAttribute('aria-valuenow'), '90');
  assert.equal(getEl('sunX').getAttribute('aria-valuetext'), 'אופקי 695 פיקסלים');
  assert.equal(getEl('sunY').getAttribute('aria-valuetext'), 'אנכי 90 פיקסלים');
});

test('lab UI moves the light to each preset and keeps exactly one button pressed', () => {
  const { getEl, preset, get } = loadLabUi();

  const cases = [
    ['overhead', 400, 36],
    ['direct', 440, 230],
    ['low', 160, 240],
    ['window', 695, 90],
  ];

  for (const [key, x, y] of cases) {
    preset(key).fire('click');

    assert.equal(get('light.x'), x, `${key} light.x`);
    assert.equal(get('light.y'), y, `${key} light.y`);
    assert.equal(getEl('sunX').value, String(x));
    assert.equal(getEl('sunY').value, String(y));
    assert.equal(getEl('sunXVal').textContent, String(x));
    assert.equal(getEl('sunYVal').textContent, String(y));
    assert.equal(getEl('sunX').getAttribute('aria-valuenow'), String(x));
    assert.equal(getEl('sunY').getAttribute('aria-valuenow'), String(y));

    for (const other of LIGHT_PRESET_KEYS) assertPressed(preset(other), other === key);
  }
});

test('lab UI releases every preset once a slider lands off-preset, and re-presses on return', () => {
  const { getEl, preset, get } = loadLabUi();
  const sunX = getEl('sunX');
  assertPressed(preset('window'), true);

  sunX.value = '450';
  sunX.fire('input');
  assert.equal(get('light.x'), 450);
  assert.equal(sunX.getAttribute('aria-valuenow'), '450');
  assert.equal(getEl('sunXVal').textContent, '450');
  for (const key of LIGHT_PRESET_KEYS) assertPressed(preset(key), false);

  // Sliding back onto the window coordinates re-lights that preset.
  sunX.value = '695';
  sunX.fire('input');
  assertPressed(preset('window'), true);
});

test('lab UI arrow keys nudge the light, update slider ARIA, and drop the preset', () => {
  const { getEl, preset, get } = loadLabUi();

  getEl('sun').fire('keydown', { key: 'ArrowLeft', shiftKey: false, preventDefault() {} });
  assert.equal(get('light.x'), 683);
  assert.equal(getEl('sunX').value, '683');
  assert.equal(getEl('sunX').getAttribute('aria-valuenow'), '683');
  for (const key of LIGHT_PRESET_KEYS) assertPressed(preset(key), false);

  // Shift doubles the step: 683 + 24 back past 695 to 707.
  getEl('sun').fire('keydown', { key: 'ArrowRight', shiftKey: true, preventDefault() {} });
  assert.equal(get('light.x'), 707);
  assert.equal(getEl('sunX').getAttribute('aria-valuetext'), 'אופקי 707 פיקסלים');
});

test('lab UI counts log rows in Hebrew and clearLog empties both log and count', () => {
  const { getEl, preset } = loadLabUi();
  const log = getEl('log');
  const logCount = getEl('logCount');

  const before = log.children.length;
  assert.ok(before > 0, 'boot writes at least one log row');
  assert.match(logCount.textContent, /הודע/);

  preset('overhead').fire('click');
  assert.equal(log.children.length, before + 1);
  assert.equal(logCount.textContent, before + 1 + ' הודעות ביומן');

  getEl('clearLog').fire('click');
  assert.equal(log.children.length, 0);
  assert.equal(logCount.textContent, 'אין הודעות ביומן');
});

test('lab UI caps the log at 14 rows without spinning on the trim loop', () => {
  const { get, getEl } = loadLabUi();
  const log = getEl('log');

  for (let i = 0; i < 30; i += 1) get(`addLog('שורה ${i}')`);
  assert.equal(log.children.length, 14);
  assert.equal(getEl('logCount').textContent, '14 הודעות ביומן');
});

test('lab ratio graph: labelled inline SVG with a dashed threshold line and a caption', () => {
  assert.match(html, /<svg id="ratioPlot"[^>]*role="img"[^>]*aria-label="גרף יחס החיישנים ב-60 השניות האחרונות"/);
  assert.match(html, /<line id="ratioThreshold"/);
  assert.match(html, /#ratioThreshold\{[^}]*stroke-dasharray/);
  assert.ok(html.includes('יחס עליון/תחתון · קו מקווקו = סף בוהק'));
});

test('lab ratio graph: one sample every fifth tick, capped at 60 seconds', () => {
  const { get, getEl } = loadLabUi();
  // Boot runs one tick; four more make the fifth.
  assert.equal(get('ratioHistory.length'), 0);
  for (let i = 0; i < 3; i += 1) get('tick()');
  assert.equal(get('ratioHistory.length'), 0);
  get('tick()');
  assert.equal(get('ratioHistory.length'), 1);
  assert.equal(get('ratioHistory[0]'), get('glareRatio(lastLux.top, lastLux.bot)'));
  for (let i = 0; i < 5; i += 1) get('tick()');
  assert.equal(get('ratioHistory.length'), 2);
  assert.match(getEl('ratioLines').innerHTML, /^<polyline class="ratio-line" points="[\d.]+,[\d.]+ 600,[\d.]+"\/>$/);

  for (let i = 0; i < 5 * 160; i += 1) get('tick()');
  assert.equal(get('ratioHistory.length'), 150);
});

test('lab ratio graph: a dead sensor leaves a gap in the line, not a drop to zero', () => {
  const { get, getEl } = loadLabUi();
  const samples = (n) => { for (let i = 0; i < n * 5; i += 1) get('tick()'); };
  const lines = () => getEl('ratioLines').innerHTML.match(/<polyline /g).length;
  samples(4);
  assert.equal(lines(), 1);
  getEl('failTop').fire('click');
  samples(3);
  assert.equal(lines(), 1);
  assert.equal(get('ratioHistory.at(-1)'), null);
  getEl('failTop').fire('click');
  samples(3);
  assert.equal(lines(), 2, 'the line starts again after the gap');
  // y = 120 is the bottom of the plot, i.e. a ratio of zero.
  assert.doesNotMatch(getEl('ratioLines').innerHTML, /,120[ "]/);
});

test('lab ratio graph: the threshold sits mid-plot until a higher ratio stretches the scale', () => {
  const { get, getEl } = loadLabUi();
  assert.equal(getEl('ratioThreshold').getAttribute('y1'), '60');
  assert.equal(getEl('ratioThreshold').getAttribute('y2'), '60');
  assert.equal(getEl('ratioThresholdVal').textContent, get('GLARE_THRESHOLD').toFixed(1));
  get('ratioHistory = [4 * GLARE_THRESHOLD]');
  get('paintRatio()');
  assert.equal(getEl('ratioThreshold').getAttribute('y1'), '90');
  assert.equal(getEl('ratioMaxVal').textContent, (4 * get('GLARE_THRESHOLD')).toFixed(1));
});

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (Object.hasOwn(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

function slide(el, value) {
  el.value = String(value);
  el.fire('input');
}

const CAL_IDS = { glareThreshold: 'calGlare', gainDegPerRatio: 'calGain', deadbandDeg: 'calDeadband' };

test('lab calibration panel: labelled sliders with the module ranges, firmware values and the fixed note', () => {
  const { RANGES } = require('../src/lib/lab-params');
  const params = require('../src/lib/control-params');
  for (const [key, id] of Object.entries(CAL_IDS)) {
    const tag = (html.match(new RegExp(`<input type="range" id="${id}"[^>]*>`)) || [])[0];
    assert.ok(tag, id);
    const attr = (name) => Number(tag.match(new RegExp(` ${name}="([^"]+)"`))[1]);
    assert.deepEqual({ min: attr('min'), max: attr('max'), step: attr('step') }, RANGES[key], id);
    assert.equal(attr('value'), params[key], id);
    assert.match(tag, /dir="ltr"/);
    assert.match(html, new RegExp(`<label class="sl" for="${id}">[^<]+<span id="${id}Val">`));
  }
  assert.ok(html.includes('>כיול בהדמיה<'));
  assert.ok(html.includes('הדמיה בלבד. הקושחה עדיין משתמשת בערכים הקבועים.'));
  assert.match(html, /<button type="button" class="btn" id="calReset">חזרה לערכי הקושחה<\/button>/);
  assert.match(html, /id="calTag" hidden>שונה מהקושחה</);
  assert.doesNotMatch(html, /כיול הושלם/);
});

test('lab calibration: the threshold slider changes the decision for the same light', () => {
  const { get, getEl, preset } = loadLabUi();
  preset('direct').fire('click');
  const angle = () => get('decide(400, 100, 0, 0).angle');
  const y = () => Number(getEl('ratioThreshold').getAttribute('y1'));
  assert.equal(angle(), 5);
  assert.equal(getEl('calTag').hidden, true);
  assert.equal(getEl('badgeCal').hidden, true);

  slide(getEl('calGlare'), 6);
  assert.equal(angle(), 0);
  assert.equal(getEl('calGlareVal').textContent, '6.0');
  assert.equal(getEl('ratioThresholdVal').textContent, '6.0');
  assert.equal(getEl('calTag').hidden, false);
  assert.equal(getEl('badgeCal').hidden, false);

  slide(getEl('calGlare'), 1.5);
  assert.equal(angle(), 12.5);
  // With a high ratio on the graph the scale is fixed, so the line itself moves.
  get('ratioHistory = [12]');
  slide(getEl('calGlare'), 2);
  const low = y();
  slide(getEl('calGlare'), 4);
  assert.ok(y() < low, 'a higher threshold is drawn higher');
});

test('lab calibration: the card itself says what the trial values do to the tilt', () => {
  const { get, getEl } = loadLabUi();
  const angles = () => [...getEl('calLive').innerHTML.matchAll(/<b>([\d.]+)°<\/b>/g)].map((m) => Number(m[1]));
  get('tick()');
  assert.deepEqual(angles(), [0, 0]);
  assert.match(getEl('calLive').innerHTML, /אין בוהק/);

  getEl('calDirect').fire('click');
  get('tick()');
  const [same, firmware] = angles();
  assert.ok(firmware > 0, 'light at the sensor tilts the screen');
  assert.equal(same, firmware);

  slide(getEl('calGain'), 1);
  get('tick()');
  assert.ok(angles()[0] < firmware, 'less gain, less tilt');
  assert.ok(Math.abs(angles()[1] - firmware) < 3, 'the firmware side does not follow the sliders');

  getEl('failTop').fire('click');
  get('tick()');
  assert.deepEqual(angles(), []);
});

test('lab calibration: values that keep the arm swinging say so, and the firmware values do not', () => {
  const run = (change) => {
    const lab = loadLabUi();
    change(lab);
    lab.getEl('calDirect').fire('click');
    for (let i = 0; i < 400; i += 1) lab.get('tick()');
    return /מתנדנדת/.test(lab.getEl('calLive').innerHTML);
  };
  assert.equal(run(() => {}), false);
  assert.equal(run(({ getEl }) => { slide(getEl('calGlare'), 1.5); slide(getEl('calGain'), 10); }), true);
});

test('lab calibration: the arm follows the sliders in the running loop', () => {
  const settle = ({ get }) => {
    for (let i = 0; i < 200; i += 1) get('tick()');
    return get('targetAngle');
  };
  const firmware = loadLabUi();
  firmware.preset('direct').fire('click');
  const base = settle(firmware);
  assert.ok(base > 0);

  const gentle = loadLabUi();
  gentle.preset('direct').fire('click');
  slide(gentle.getEl('calGain'), 1);
  assert.ok(settle(gentle) < base, 'less gain, less tilt');

  // Inside a wide deadband the same small request no longer moves the arm.
  const still = loadLabUi();
  still.get('decide = () => ({ angle: 3, hold: false, ratio: 3.6, clamped: false })');
  slide(still.getEl('calDeadband'), 5);
  still.get('tick()');
  assert.equal(still.get('targetSteps'), 0);
  slide(still.getEl('calDeadband'), 2.5);
  still.get('tick()');
  assert.notEqual(still.get('targetSteps'), 0);
});

test('lab calibration: values persist, load on the next visit, and reset goes back to 3.0 / 5.0 / 1.0', () => {
  const localStorage = fakeStorage();
  const first = loadLabUi({ localStorage });
  slide(first.getEl('calGlare'), 2.2);
  slide(first.getEl('calGain'), 8);
  slide(first.getEl('calDeadband'), 2);
  assert.deepEqual(JSON.parse(localStorage.data.smartmount_lab_params_v1), {
    glareThreshold: 2.2, gainDegPerRatio: 8, deadbandDeg: 2,
  });

  const second = loadLabUi({ localStorage });
  assert.equal(second.getEl('calGlare').value, '2.2');
  assert.equal(second.getEl('calGainVal').textContent, '8.0°');
  assert.equal(second.getEl('calTag').hidden, false);

  second.getEl('calReset').fire('click');
  assert.equal(second.getEl('calGlareVal').textContent, '3.0');
  assert.equal(second.getEl('calGainVal').textContent, '5.0°');
  assert.equal(second.getEl('calDeadbandVal').textContent, '1.0°');
  assert.equal(second.getEl('calDeadband').getAttribute('aria-valuetext'), '1.0°');
  assert.equal(second.getEl('calTag').hidden, true);
  assert.equal(second.get('trialLaw'), null);
  assert.deepEqual(JSON.parse(localStorage.data.smartmount_lab_params_v1), {
    glareThreshold: 3, gainDegPerRatio: 5, deadbandDeg: 1,
  });
});

test('lab calibration: a browser that blocks storage still runs the lab', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const { getEl, get } = loadLabUi({ localStorage: blocked });
  slide(getEl('calGlare'), 2);
  assert.equal(get('cal.glareThreshold'), 2);
});

// Night mode on at a given simulated hour.
function nightAt(lab, minute, { start, end } = {}) {
  const { getEl } = lab;
  if (start) slide(getEl('quietStart'), start);
  if (end) slide(getEl('quietEnd'), end);
  slide(getEl('simClock'), minute);
  getEl('quietOn').checked = true;
  getEl('quietOn').fire('change');
}

// setMetric writes through el.querySelector('b'); hand it one <b> to read back.
function watchMetric(lab, id) {
  const b = fakeElement(id + '-b');
  lab.getEl(id).querySelector = () => b;
  return b;
}

const ticks = (lab, n) => { for (let i = 0; i < n; i += 1) lab.get('tick()'); };

test('lab night mode: labelled controls and the fixed line that the firmware has no schedule', () => {
  assert.match(html, /<label class="check"><input type="checkbox" role="switch" id="quietOn"> מצב לילה \(הצעה\)<\/label>/);
  assert.match(html, /<label class="sl" for="quietStart">[^<]+<\/label>\s*<input type="time" id="quietStart" value="23:00">/);
  assert.match(html, /<label class="sl" for="quietEnd">[^<]+<\/label>\s*<input type="time" id="quietEnd" value="07:00">/);
  assert.match(html, /<label class="sl" for="simClock">שעה בהדמיה: /);
  assert.match(html, /id="simClock" min="0" max="1425" step="15"/);
  assert.ok(html.includes('הצעה לקושחה. היום אין לוח זמנים בקושחה.'));
});

test('lab night mode: off by default, with the simulated hour taken from the device', () => {
  const lab = loadLabUi();
  assert.equal(lab.get('quiet.on'), false);
  assert.equal(lab.get('quietNow()'), false);
  const minute = lab.get('simMinute');
  assert.ok(minute >= 0 && minute <= 1425 && minute % 15 === 0, String(minute));
  assert.equal(lab.getEl('simClock').value, String(minute));
  assert.equal(lab.getEl('quietStart').value, '23:00');
  assert.equal(lab.getEl('quietEnd').value, '07:00');
});

test('lab night mode: inside the window the arm goes to 0 and stays, whatever the light does', () => {
  const lab = loadLabUi();
  const dec = watchMetric(lab, 'mDec');
  lab.preset('direct').fire('click');
  ticks(lab, 100);
  assert.ok(lab.get('currentAngle') > 0, 'glare tilts the arm first');

  nightAt(lab, 60);
  assert.equal(lab.getEl('simClockVal').textContent, '01:00');
  ticks(lab, 100);
  assert.equal(dec.textContent, 'שקט (לילה)');
  assert.equal(lab.get('targetAngle'), 0);
  assert.equal(lab.get('currentAngle'), 0);
  for (const key of LIGHT_PRESET_KEYS) {
    lab.preset(key).fire('click');
    ticks(lab, 10);
    assert.equal(lab.get('currentSteps'), 0, key);
  }

  // A dead sensor at night does not wake it either.
  lab.getEl('failTop').fire('click');
  ticks(lab, 5);
  assert.equal(dec.textContent, 'שקט (לילה)');
  assert.equal(lab.get('targetSteps'), 0);
});

test('lab night mode: outside the window, or switched off, the normal law runs', () => {
  const lab = loadLabUi();
  const dec = watchMetric(lab, 'mDec');
  lab.preset('direct').fire('click');
  nightAt(lab, 60);
  ticks(lab, 50);
  assert.equal(lab.get('currentAngle'), 0);

  slide(lab.getEl('simClock'), 7 * 60);
  ticks(lab, 100);
  assert.notEqual(dec.textContent, 'שקט (לילה)');
  assert.ok(lab.get('currentAngle') > 0);

  slide(lab.getEl('simClock'), 60);
  ticks(lab, 100);
  assert.equal(lab.get('currentAngle'), 0);
  lab.getEl('quietOn').checked = false;
  lab.getEl('quietOn').fire('change');
  ticks(lab, 100);
  assert.ok(lab.get('currentAngle') > 0);
});

test('lab night mode: a manual command still moves the arm, and /stop is not undone', () => {
  const lab = loadLabUi();
  const dec = watchMetric(lab, 'mDec');
  nightAt(lab, 60);
  lab.getEl('cmd15').fire('click');
  ticks(lab, 3);
  assert.equal(dec.textContent, 'ידני');
  assert.ok(lab.get('currentSteps') > 0);
  lab.getEl('cmdStop').fire('click');
  const at = lab.get('currentSteps');
  ticks(lab, 10);
  assert.equal(lab.get('currentSteps'), at);
});

test('lab night mode: settings persist without the simulated hour, and a cleared time keeps the last one', () => {
  const localStorage = fakeStorage();
  const first = loadLabUi({ localStorage });
  nightAt(first, 60, { start: '22:30', end: '06:15' });
  const saved = { on: true, start: '22:30', end: '06:15' };
  assert.deepEqual(JSON.parse(localStorage.data.smartmount_lab_quiet_v1), saved);

  slide(first.getEl('quietEnd'), '');
  assert.deepEqual(JSON.parse(localStorage.data.smartmount_lab_quiet_v1), saved);
  first.getEl('quietEnd').fire('blur');
  assert.equal(first.getEl('quietEnd').value, '06:15');

  const second = loadLabUi({ localStorage });
  assert.equal(second.getEl('quietOn').checked, true);
  assert.equal(second.getEl('quietStart').value, '22:30');
  assert.equal(second.getEl('quietEnd').value, '06:15');
});
