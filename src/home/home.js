// SmartMount home page: three views on one screen, wired to the shared models.
//   #room   the room: drag the sun, the screen leans away from it
//   #break  the same room with one of four faults
//   #arm    the arm from the side: does it hold this screen?
// index.html calls start(window). Any other #hash is left to the browser.
((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory({
      params: require('../lib/control-params'),
      torque: require('../lib/torque'),
      timing: require('../lib/timing'),
      room: require('../lib/room'),
      scene: require('./scene'),
      couch: require('./couch'),
      arm: require('./arm')
    });
  } else {
    root.SM_HOME = factory({
      params: root.CONTROL_PARAMS,
      torque: root.SM_TORQUE,
      timing: root.SM_TIMING,
      room: root.SM_ROOM,
      scene: root.SM_SCENE,
      couch: root.SM_COUCH,
      arm: root.SM_ARM
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, (lib) => {
  const { smooth } = lib.room;
  const VIEWS = ['room', 'arm', 'break'];
  const RULER_END = 12; // the ratio at the end of the ruler
  const START_SUN = 34;
  const REST_SUN = 10;
  const SEEN = { sun: 'השמש בעיניים', window: 'חלון משתקף בתמונה', clean: 'תמונה נקייה' };
  const SEEN_TONE = { sun: 'bad', window: '', clean: 'good' };
  const HEADING = { room: 'המסך בורח מהשמש', break: 'ואם משהו נשבר?' };

  const icon = (path) => `<svg viewBox="0 0 28 28" aria-hidden="true">${path}</svg>`;
  const FAULTS = {
    sensor: {
      label: 'לנתק חיישן',
      icon: icon(
        '<rect x="6" y="9" width="16" height="12" rx="2"/><circle cx="14" cy="15" r="3"/><path d="M3 25L25 3"/>'
      ),
      title: () => 'מחזיק מקום',
      text: 'קריאה שנכשלה פעם נראתה כמו בוהק ענק, והמסך הוטח עד הקצה (הקו המקווקו). בקוד המתוקן הוא נשאר בזווית האחרונה.'
    },
    wifi: {
      label: 'להפיל WiFi',
      icon: icon('<path d="M4 12q10-9 20 0M8 16.5q6-5 12 0M14 22h.1M3 25L25 3"/>'),
      title: () => 'ממשיך לזוז לבד',
      text: `הקושחה מחכה לרשת ${lib.timing.WIFI_CONNECT_TIMEOUT_MS / 1000} שניות וממשיכה בלעדיה. ההחלטה נעשית על הלוח, אז השמש זזה והמסך אחריה.`
    },
    cap: {
      label: 'לבקש 99°',
      icon: icon('<path d="M5 23V5M5 23l17-10M11 23a8 8 0 0 0 1-4M20 4v5h5"/>'),
      title: (room) => `עוצר ב־${room.limit()}°`,
      text: 'פקודה מרחוק מכבה את התנועה האוטומטית, אבל הגבול של המסך חזק ממנה.'
    },
    boot: {
      label: 'אתחול באמצע',
      icon: icon('<path d="M22 9a10 10 0 1 0 2 7M23 3v7h-7"/>'),
      title: () => 'כאן הוא טועה',
      text: 'אחרי אתחול הקושחה בטוחה שהיא באפס, אבל הזרוע נשארה מוטה. הפקודה הבאה מוסיפה עוד מעלות. חסר מפסק קצה, וזה עדיין פתוח.'
    }
  };
  const INTRO = '<h2>תקלקלו לו משהו</h2><p>כל כפתור מפעיל תקלה אחת על אותו קוד. לחיצה שנייה מתקנת.</p>';

  /** One line under the ruler: what the sensors say and what the law does with it. */
  function ratioText(room) {
    const threshold = lib.params.glareThreshold;
    if (room.ratio === null) return 'אין קריאה מהחיישן. המסך נשאר במקום.';
    const compare = `למעלה מואר <b>פי ${room.ratio.toFixed(1)}</b> מלמטה`;
    if (room.ratio <= threshold) return `${compare}. עד פי ${threshold} לא זזים.`;
    if (!room.auto) return `${compare}, אבל התנועה כבויה.`;
    if (room.want >= room.limit()) return `${compare}. נעצר בגבול של ${room.panel}.`;
    return `${compare}. מעל פי ${threshold} המסך נוטה.`;
  }

  function start(win) {
    const doc = win.document;
    const $ = (id) => doc.getElementById(id);
    const press = (list, key, value) => {
      for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset[key] === value);
    };
    const still = win.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const room = lib.room.createRoom({ sun: still ? REST_SUN : START_SUN });
    const arm = lib.arm.createArm();
    const canvas = $('scene');
    const scene = lib.scene.createScene(canvas.getContext('2d'));
    const film = doc.createElement('canvas');
    film.width = lib.couch.WIDTH;
    film.height = lib.couch.HEIGHT;
    lib.couch.paintFilm(film.getContext('2d'));

    let view = '';
    let pulse = 0; // the ring around a sensor right after it was read
    let drawn = ''; // what the canvases show now
    // The sun may move by itself: down on the first visit, up and down when WiFi is out.
    let journey = still ? null : (t) => (t > 3.4 ? null : START_SUN + (REST_SUN - START_SUN) * smooth(0, 1, t / 3.4));
    let journeyTime = 0;
    let last = 0;
    let nextSample = 0;

    /* ---- the room ---- */
    function paint() {
      const labels = [
        ['tagTop', room.lux[0]],
        ['tagBot', room.lux[1]]
      ];
      for (const [id, lux] of labels) {
        $(id).textContent = lux < 0 ? 'מנותק' : `${Math.round(lux)} lux`;
        $(id).classList.toggle('off', lux < 0);
      }
      press($('panel'), 'panel', room.panel);
      $('auto').setAttribute('aria-checked', room.auto);
      $('elevL').textContent = room.sun < 3 ? 'שקיעה' : `שמש בגובה ${Math.round(room.sun)}°`;
      $('elev').value = room.sun;
      const over = room.ratio > lib.params.glareThreshold;
      $('ratioBar').style.width = `${Math.min((room.ratio || 0) / RULER_END, 1) * 100}%`;
      $('ratioBar').style.background = over ? '' : 'var(--ink)';
      $('ratioT').innerHTML = ratioText(room);
    }

    function sample() {
      room.sample();
      pulse = still ? 0 : 1;
      paint();
    }

    function moveSun(deg) {
      journey = null;
      room.setSun(deg);
      paint();
    }

    function place(id, at) {
      $(id).style.left = `${at.x}px`;
      $(id).style.top = `${at.y}px`;
    }

    function drawRoom() {
      const now = [room.sun, room.tilt(), pulse, room.fault, room.oldWant, room.lux].join();
      if (now === drawn) return;
      drawn = now;
      const at = scene.draw(room, pulse);
      place('sun', at.sun);
      place('tagTop', at.top);
      place('tagBot', at.bot);
      place('tagDeg', at.angle);
      $('tagDeg').textContent = `${Math.round(room.tilt())}°`;
      const seen = room.fromCouch();
      lib.couch.drawCouchView($('film').getContext('2d'), film, seen, room.sun);
      $('tv').style.transform = `rotateX(${(-room.tilt() * 0.8).toFixed(2)}deg)`;
      $('seen').textContent = SEEN[seen.state];
      $('seen').className = SEEN_TONE[seen.state];
    }

    function fit() {
      const { width, height } = canvas.parentElement.getBoundingClientRect();
      if (!width) return;
      const density = Math.min(win.devicePixelRatio || 1, 2);
      canvas.width = width * density;
      canvas.height = height * density;
      canvas.getContext('2d').setTransform(density, 0, 0, density, 0, 0);
      scene.resize(width, height);
      drawn = '';
    }

    $('panel').innerHTML = lib.params.panels
      .map(
        (p) =>
          `<button type="button" data-panel="${p.id}" dir="ltr">${p.id}<small dir="rtl">עד ${p.limitDeg}°</small></button>`
      )
      .join('');
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      room.setPanel(b.dataset.panel);
      sample();
    });
    $('auto').addEventListener('click', () => {
      room.setAuto(!room.auto);
      sample();
    });
    $('elev').addEventListener('input', () => moveSun(Number($('elev').value)));

    const sun = $('sun');
    let dragging = false;
    const drop = () => {
      dragging = false;
    };
    sun.addEventListener('pointerdown', (e) => {
      dragging = true;
      sun.setPointerCapture(e.pointerId);
      journey = null;
    });
    sun.addEventListener('pointerup', drop);
    sun.addEventListener('pointercancel', drop);
    sun.addEventListener('pointermove', (e) => {
      if (dragging) moveSun(scene.sunFrom(e.clientY - canvas.getBoundingClientRect().top));
    });
    sun.addEventListener('keydown', (e) => {
      const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      moveSun(room.sun + by);
    });

    /* ---- the faults ---- */
    $('acts').innerHTML = Object.entries(FAULTS)
      .map(([id, f]) => `<button type="button" data-fault="${id}" aria-pressed="false">${f.icon}${f.label}</button>`)
      .join('');

    function showFault() {
      const f = FAULTS[room.fault];
      press($('acts'), 'fault', room.fault);
      $('tale').innerHTML = f ? `<h2>${f.title(room)}</h2><p>${f.text}</p>` : INTRO;
      sample();
    }

    function repair() {
      journey = null;
      room.repair();
      room.setSun(REST_SUN);
    }

    $('acts').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.fault;
      const again = room.fault === id;
      repair();
      if (!again) {
        room.breakIt(id);
        if (id === 'wifi') {
          journeyTime = 0;
          journey = (t) => REST_SUN + 5 * Math.sin(t * 1.1);
        }
        // The next command after a reboot, 15° from a zero that is not zero.
        if (id === 'boot') win.setTimeout(() => room.fault === 'boot' && room.command(15), 900);
      }
      showFault();
    });

    /* ---- the arm ---- */
    function showArm() {
      const check = arm.check();
      const { title, why, tone } = lib.arm.tell(arm, check);
      $('armTitle').textContent = title;
      $('armTitle').className = tone;
      $('why').textContent = why;
      $('pull').innerHTML = lib.arm.bars(arm, check);
      $('gearL').textContent = `תמסורת 1:${arm.gear()}`;
      $('gear').value = arm.stages;
      $('worm').setAttribute('aria-checked', arm.worm);
      $('cut').setAttribute('aria-pressed', arm.cut);
      $('cut').textContent = arm.cut ? 'להחזיר חשמל' : 'לנתק חשמל';
      press($('size'), 'size', arm.size);
      $('rig').innerHTML = lib.arm.drawing(arm);
      lib.arm.turn(arm, $);
    }
    $('size').innerHTML = lib.torque.PRESETS.map(
      (p) => `<button type="button" data-size="${p.id}">${p.label}<small>${p.massKg} ק״ג</small></button>`
    ).join('');
    $('size').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      arm.size = b.dataset.size;
      showArm();
    });
    $('gear').addEventListener('input', () => {
      arm.stages = Number($('gear').value);
      showArm();
    });
    for (const id of ['worm', 'cut']) {
      $(id).addEventListener('click', () => {
        arm[id] = !arm[id];
        showArm();
      });
    }

    /* ---- the clock ---- */
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (view === 'arm') {
        const was = arm.angle;
        arm.step(dt);
        if (arm.angle !== was) lib.arm.turn(arm, $);
      } else {
        if (journey) {
          journeyTime += dt;
          const to = journey(journeyTime);
          if (to === null) {
            journey = null;
            nextSample = Math.min(nextSample, now + 1100);
          } else {
            room.setSun(to);
            paint();
          }
        }
        if (now >= nextSample) {
          sample();
          nextSample = now + lib.params.samplePeriodMs;
        }
        room.runMotor(dt);
        pulse = Math.max(0, pulse - 1.8 * dt);
        drawRoom();
      }
      win.requestAnimationFrame(frame);
    }

    /* ---- the views ---- */
    function open(next) {
      if (view === 'break') repair();
      view = next;
      doc.body.className = `is-${view}`;
      $('v-room').hidden = view === 'arm';
      $('v-arm').hidden = view !== 'arm';
      $('ctlRoom').hidden = view !== 'room';
      $('ctlBreak').hidden = view !== 'break';
      for (const a of $('tabs').querySelectorAll('a')) {
        if (a.getAttribute('href') === `#${view}`) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      if (view === 'arm') {
        arm.reset();
        showArm();
        return;
      }
      $('h1').textContent = HEADING[view];
      fit();
      if (view === 'break') {
        repair();
        showFault();
      }
      paint();
    }
    function route() {
      const asked = win.location.hash.slice(1);
      if (VIEWS.includes(asked) || asked === '') {
        open(asked || 'room');
        win.scrollTo(0, 0);
      } else if (!view) open('room'); // #main, #contactBox: the browser scrolls there
    }

    win.addEventListener('hashchange', route);
    win.addEventListener('resize', fit);
    if (doc.fonts) doc.fonts.ready.then(fit);
    route();
    win.requestAnimationFrame(frame);
  }

  return { FAULTS, ratioText, start };
});
