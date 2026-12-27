// What a visitor sees on the home page, pressed through without a browser
// (test/helpers/home-page.js). The same page in a real browser: e2e/tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../src/lib/torque');
const ARM = require('../src/home/arm');
const { shade } = require('../src/home/scene');
const { FAULTS, ratioText } = require('../src/home/home');
const { openHome } = require('./helpers/home-page');

const root = path.join(__dirname, '..');
const text = (page, id) => page.$(id).textContent;

test('the first visit: the sun sets towards the window and the screen leans away', () => {
  const page = openHome();
  assert.equal(page.shown(), 'v-room ctlRoom');
  assert.equal(text(page, 'elevL'), 'שמש בגובה 34°');
  page.run(0.1);
  assert.equal(page.angle(), 0);
  assert.equal(text(page, 'tagTop'), '40 lux');
  assert.match(text(page, 'ratioT'), /עד פי 3 לא זזים/);
  assert.equal(text(page, 'seen'), 'חלון משתקף בתמונה');
  page.run(8);
  assert.equal(text(page, 'elevL'), 'שמש בגובה 10°');
  assert.ok(page.angle() > 15);
  assert.match(page.$('tv').style.transform, /^rotateX\(-\d/);
  assert.match(text(page, 'ratioT'), /מעל פי 3 המסך נוטה/);
  assert.equal(text(page, 'seen'), 'תמונה נקייה');
  assert.equal(page.$('seen').className, 'good');
});

test('less motion: the sun does not travel by itself and no ring pulses', () => {
  const page = openHome({ still: true, density: 0, fonts: false });
  assert.equal(text(page, 'elevL'), 'שמש בגובה 10°');
  assert.equal(page.$('scene').width, 390, 'one pixel per pixel when the browser does not say');
  page.run(5);
  assert.ok(page.angle() > 15, 'the arm still answers');
  assert.equal(page.drawnWith('rgba(255,255,255,1)'), false);
});

test('switching the arm off lets the sun into the eyes', () => {
  const page = openHome({ still: true });
  page.press(page.$('auto'));
  assert.equal(page.$('auto').getAttribute('aria-checked'), 'false');
  page.slide('elev', 8);
  page.run(5);
  assert.equal(page.angle(), 0);
  assert.match(text(page, 'ratioT'), /אבל התנועה כבויה/);
  const seen = new Set();
  for (let sun = 1; sun <= 12; sun++) {
    page.slide('elev', sun);
    page.run(0.1);
    seen.add(text(page, 'seen'));
  }
  assert.ok(seen.has('השמש בעיניים'));
  page.slide('elev', 1);
  assert.equal(text(page, 'elevL'), 'שקיעה');
});

test('each panel stops at its own limit', () => {
  const page = openHome({ still: true });
  assert.equal(page.pressed('panel'), 'OLEDעד 40°');
  page.$('panel').fire('click');
  assert.equal(page.pressed('panel'), 'OLEDעד 40°', 'a press between the buttons does nothing');
  page.press(page.button('panel', '20°'));
  assert.equal(page.pressed('panel'), 'LEDעד 20°');
  page.run(6);
  assert.equal(page.angle(), 20);
  assert.match(text(page, 'ratioT'), /נעצר בגבול של LED/);
});

test('the sun follows the finger and the arrow keys', () => {
  const page = openHome();
  const sun = page.$('sun');
  sun.fire('pointermove', { clientY: 300 });
  assert.equal(text(page, 'elevL'), 'שמש בגובה 34°', 'no drag without a press');
  sun.fire('pointerdown', { pointerId: 7 });
  assert.equal(sun.captured, 7);
  sun.fire('pointermove', { clientY: 0 });
  assert.equal(text(page, 'elevL'), 'שמש בגובה 40°');
  sun.fire('pointermove', { clientY: 400 });
  assert.equal(text(page, 'elevL'), 'שקיעה');
  sun.fire('pointerup');
  sun.fire('pointermove', { clientY: 0 });
  assert.equal(text(page, 'elevL'), 'שקיעה');
  for (let i = 0; i < 9; i++) assert.equal(sun.fire('keydown', { key: 'ArrowUp' }).prevented, true);
  assert.equal(text(page, 'elevL'), 'שמש בגובה 10°');
  sun.fire('keydown', { key: 'ArrowDown' });
  assert.equal(sun.fire('keydown', { key: 'Tab' }).prevented, false);
  assert.equal(text(page, 'elevL'), 'שמש בגובה 9°');
});

test('where the finger leaves the sun is where it is drawn', () => {
  for (const width of [360, 768, 1280]) {
    const page = openHome({ width });
    page.$('sun').fire('pointerdown', { pointerId: 1 });
    for (const y of [180, 220, 240]) {
      page.$('sun').fire('pointermove', { clientY: y });
      page.run(0.02);
      const at = parseFloat(page.$('sun').style.top);
      const reachable = page.$('elev').value > 1 && page.$('elev').value < 40;
      if (reachable) assert.ok(Math.abs(at - y) < 1, `${width}: ${at} is not ${y}`);
      assert.ok(parseFloat(page.$('sun').style.left) < page.$('scene').box[0]);
    }
  }
});

test('faults: each one says what happened, a second press repairs', () => {
  const page = openHome({ hash: '#break', still: true });
  assert.equal(page.shown(), 'v-room ctlBreak');
  assert.equal(text(page, 'h1'), 'ואם משהו נשבר?');
  assert.match(text(page, 'tale'), /תקלקלו לו משהו/);
  page.run(5);
  page.$('acts').fire('click');
  assert.equal(page.pressed('acts'), '');

  page.press(page.button('acts', 'לנתק חיישן'));
  page.run(3);
  assert.equal(page.pressed('acts'), 'לנתק חיישן');
  assert.equal(text(page, 'tagBot'), 'מנותק');
  assert.equal(page.$('tagBot').classList.contains('off'), true);
  assert.match(text(page, 'ratioT'), /אין קריאה מהחיישן/);
  assert.equal(page.$('ratioBar').style.width, '0%');
  assert.match(text(page, 'tale'), /מחזיק מקום/);
  assert.equal(page.drawnWith('#b3261e'), true, 'the dashed line of the old bug');
  page.press(page.button('acts', 'לנתק חיישן'));
  assert.equal(page.pressed('acts'), '');
  assert.match(text(page, 'tagBot'), /lux/);
  assert.match(text(page, 'tale'), /תקלקלו לו משהו/);

  page.press(page.button('acts', '99°'));
  page.run(4);
  assert.match(text(page, 'tale'), /עוצר ב־40°/);
  assert.equal(page.angle(), 40);
});

test('without WiFi the sun keeps moving and the screen follows', () => {
  const page = openHome({ hash: '#break', still: true });
  page.press(page.button('acts', 'WiFi'));
  assert.match(text(page, 'tale'), /מחכה לרשת 10 שניות/);
  const suns = new Set();
  const angles = new Set();
  for (let i = 0; i < 12; i++) {
    page.run(1);
    suns.add(page.$('elev').value);
    angles.add(page.angle());
  }
  assert.ok(suns.size > 8 && angles.size > 3);
  page.go('#room');
  page.run(3);
  assert.equal(page.$('elev').value, '10', 'leaving the view repairs it');
});

test('a reboot in the middle adds 15 degrees to a lean the software forgot', () => {
  const page = openHome({ hash: '#break', still: true });
  page.run(5);
  const before = page.angle();
  page.press(page.button('acts', 'אתחול'));
  page.run(0.5);
  assert.equal(page.angle(), before);
  page.run(3);
  assert.ok(Math.abs(page.angle() - before - 15) <= 1);
  assert.match(text(page, 'tale'), /כאן הוא טועה/);
  // repaired before the command came: nothing is added
  page.press(page.button('acts', 'אתחול'));
  page.run(4);
  const settled = page.angle();
  page.press(page.button('acts', 'אתחול'));
  page.press(page.button('acts', 'אתחול'));
  page.run(3);
  assert.ok(page.angle() < settled + 12);
});

test('a visit to the faults leaves the room as the visitor set it', () => {
  const page = openHome({ still: true });
  page.press(page.button('panel', '30°'));
  page.go('#break');
  page.press(page.button('acts', 'לנתק חיישן'));
  page.go('');
  assert.equal(page.shown(), 'v-room ctlRoom');
  assert.equal(page.pressed('panel'), 'QLEDעד 30°');
  assert.equal(page.$('auto').getAttribute('aria-checked'), 'true');
});

test('the arm: words, bars and drawing agree with sizeMount()', () => {
  const page = openHome({ hash: '#arm' });
  assert.equal(page.shown(), 'v-arm');
  assert.deepEqual(
    page
      .$('tabs')
      .querySelectorAll('a')
      .map((a) => a.getAttribute('aria-current')),
    [null, 'page', null]
  );
  // firmware gear 1:5 under a 55 inch screen: it falls and rests at the bottom
  assert.equal(text(page, 'armTitle'), 'נופל');
  assert.equal(page.$('armTitle').className, 'bad');
  assert.equal(text(page, 'gearL'), 'תמסורת 1:5');
  page.run(4);
  assert.equal(text(page, 'armDeg'), `${ARM.FALLEN}°`);
  const most = T.gearedHoldingNm({ motorHoldingNm: T.NEMA17_HOLD_NM, gearRatio: 5 });
  assert.match(text(page, 'pull'), new RegExp(`${most.toFixed(1)} Nm`));

  page.slide('gear', 8);
  assert.equal(text(page, 'gearL'), 'תמסורת 1:40');
  assert.equal(text(page, 'armTitle'), 'מחזיק בקושי');
  assert.match(text(page, 'why'), /פחות מפי 2/);
  page.run(2);
  assert.equal(text(page, 'armDeg'), `${ARM.LEAN}°`, 'it lifts the screen back');

  page.$('size').fire('click');
  page.press(page.button('size', '43'));
  assert.equal(page.pressed('size'), '43″8 ק״ג');
  assert.equal(text(page, 'armTitle'), 'מחזיק');
  assert.match(text(page, 'why'), /נסו לנתק חשמל/);

  page.press(page.$('cut'));
  assert.equal(text(page, 'cut'), 'להחזיר חשמל');
  assert.equal(text(page, 'armTitle'), 'נופל');
  assert.match(text(page, 'why'), /בלי חשמל המנוע לא מחזיק כלום/);
  assert.match(text(page, 'pull'), /0\.0 Nm/);

  page.slide('gear', 10);
  page.press(page.$('worm'));
  assert.equal(text(page, 'armTitle'), 'מחזיק');
  assert.match(text(page, 'why'), /התולעת ננעלת/);
  assert.match(text(page, 'pull'), /נעילת תולעת.*נעול/);
  assert.ok(page.$('wormThread').querySelectorAll('path').length > 3);
  page.slide('gear', 1);
  page.press(page.button('size', '75'));
  assert.match(text(page, 'why'), /תולעת הזרוע מחזיקה עד/);
});

test('a falling screen bounces once or twice and never passes the stop', () => {
  const arm = ARM.createArm();
  let bounced = false;
  for (let i = 0; i < 400; i++) {
    const was = arm.angle;
    arm.step(0.01);
    assert.ok(arm.angle <= ARM.FALLEN);
    if (arm.angle < was) bounced = true;
  }
  assert.ok(bounced);
  assert.ok(arm.angle > 80);
});

test('links inside the page do not reset the view', () => {
  const page = openHome({ hash: '#contactBox' });
  assert.equal(page.shown(), 'v-room ctlRoom');
  assert.equal(page.win.scrolled, undefined, 'the browser scrolls to the anchor itself');
  page.go('#arm');
  assert.deepEqual(page.win.scrolled, [0, 0]);
  page.go('#main');
  assert.equal(page.shown(), 'v-arm');
  page.win.fire('resize');
  page.go('#room');
  assert.equal(page.shown(), 'v-room ctlRoom');
});

test('ratioText and the fault texts use the shared numbers', () => {
  const room = { ratio: 3, auto: true, want: 0, panel: 'LED', limit: () => 20 };
  assert.match(ratioText(room), /פי 3\.0<\/b> מלמטה\. עד פי 3 לא זזים/);
  assert.equal(FAULTS.cap.title({ limit: () => 30 }), 'עוצר ב־30°');
  assert.equal(
    shade(
      [
        [0, '#000000'],
        [10, '#ffffff']
      ],
      5
    ),
    '128,128,128'
  );
});

test('home page: every page of the file is linked, honesty is on the first screen', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const dir of [
    'case',
    'spec',
    'geometry',
    'fsm',
    'runtime',
    'protocol',
    'hil',
    'lab',
    'power',
    'alts',
    'dashboard'
  ]) {
    assert.ok(html.includes(`href="./${dir}/"`), dir);
  }
  assert.ok(html.includes('href="./about.html"'));
  assert.match(html, /github\.com\/Swissystem7\/SmartMount"/);
  const scene = html.slice(html.indexOf('<div class="scene">'), html.indexOf('<div class="side">'));
  assert.match(scene, /הדמיה\. הקושחה לא רצה על לוח, הבוהק לא כויל\./);
  assert.match(html, /לא מבחן עומס\. לא לתלות טלוויזיה/);
  assert.match(html, /לא מוצר למכירה/);
  assert.match(html, /PARK/);
});

test('home page: only local files, relative paths, and all of them exist', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const files = [...html.matchAll(/<(?:script|link)[^>]*(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const css = fs.readFileSync(path.join(root, 'assets', 'fonts.css'), 'utf8');
  for (const [, file] of css.matchAll(/url\("([^"]+)"\)/g)) files.push(`./assets/${file}`);
  const local = files.filter((f) => f !== 'https://swissystem7.github.io/SmartMount/');
  assert.ok(local.length > 14);
  for (const f of local) {
    assert.match(f, /^\.\//);
    assert.ok(fs.existsSync(path.join(root, f)), f);
  }
  assert.ok(fs.existsSync(path.join(root, 'assets', 'fonts', 'OFL.txt')));
});

test('in a browser the scripts find each other in the order the page loads them', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const win = vm.createContext({ console });
  for (const src of scripts) {
    vm.runInContext(fs.readFileSync(path.join(root, src), 'utf8'), win, { filename: src });
    if (src.endsWith('/home.js')) break;
  }
  assert.equal(typeof win.SM_HOME.start, 'function');
  const room = win.SM_ROOM.createRoom({ sun: 10 });
  assert.equal(room.want, win.calcOptimalAngle(room.lux[0], room.lux[1], 'OLED', 0));
  assert.equal(win.SM_ARM.createArm().gear(), win.SM_TORQUE.DEFAULT_GEAR);
});
