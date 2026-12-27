// SmartMount: the living room the home page draws.
//
// A side view of a room in centimetres: the screen on its arm at the left wall,
// a couch, a window at the right wall and the sun behind it. This file only
// computes. What the arm does comes from the shared control law (control.js):
// one compute() per sample, moveToAngle() for a command, the stepper limits
// from control-params. Nothing here was measured in a real room: the lux
// numbers are made up so that the law has something to answer.
((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./control-params'), require('./control'));
  } else root.SM_ROOM = factory(root.CONTROL_PARAMS, root);
})(typeof globalThis !== 'undefined' ? globalThis : this, (P, control) => {
  const RAD = Math.PI / 180;
  const PIVOT = Object.freeze({ x: 30, y: 116 });
  const HALF_SCREEN = 44;
  const EYE = Object.freeze({ x: 214, y: 103 });
  const ROOM_WIDTH = 300;
  const CEILING = 252;
  const WINDOW = Object.freeze([150, 230]);
  const SUN_MIN = 1;
  const SUN_MAX = 40;
  // Same room light as the lab page, and the panel-side sensor sees 5% of the
  // direct light, the default botCoupling of optics.js.
  const AMBIENT_TOP = 40;
  const AMBIENT_BOT = 35;
  const BOT_COUPLING = 0.05;
  // A sun this close (in degrees) to the reflected line of sight is in the eyes.
  const SUN_HALF_WIDTH = 1.3;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (lo, hi, v) => {
    const t = clamp((v - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Where the screen is when it leans `deg` from vertical.
  function pose(deg) {
    const sin = Math.sin(deg * RAD);
    const cos = Math.cos(deg * RAD);
    return {
      sin,
      cos,
      top: { x: PIVOT.x + HALF_SCREEN * sin, y: PIVOT.y + HALF_SCREEN * cos },
      bot: { x: PIVOT.x - HALF_SCREEN * sin, y: PIVOT.y - HALF_SCREEN * cos },
      normal: { x: cos, y: -sin }
    };
  }

  // Each row of the screen is a mirror. `u` runs from -HALF_SCREEN (bottom) to
  // +HALF_SCREEN (top). Answers where the couch's line of sight lands: the
  // height in the window (0..1, or null when it misses) and its elevation.
  function mirrorRow(u, deg) {
    const p = pose(deg);
    const x = PIVOT.x + u * p.sin;
    const y = PIVOT.y + u * p.cos;
    const length = Math.hypot(x - EYE.x, y - EYE.y);
    const dx = (x - EYE.x) / length;
    const dy = (y - EYE.y) / length;
    const k = 2 * (dx * p.normal.x + dy * p.normal.y);
    const rx = dx - k * p.normal.x;
    const ry = dy - k * p.normal.y;
    if (rx <= 0.05) return null;
    const hit = y + ((ROOM_WIDTH - x) * ry) / rx;
    const inside = hit > WINDOW[0] && hit < WINDOW[1];
    return {
      window: inside ? (hit - WINDOW[0]) / (WINDOW[1] - WINDOW[0]) : null,
      elevation: Math.atan2(ry, rx) / RAD
    };
  }

  function createRoom({ sun = 10 } = {}) {
    const room = {
      sun,
      panel: 'OLED',
      auto: true,
      target: 0, // degrees the software commanded
      steps: 0, // the same, in motor steps
      position: 0, // where the software thinks the motor is, in steps
      speed: 0, // steps per second
      drift: 0, // degrees the software does not know about (a reboot mid-tilt)
      topDead: false,
      botDead: false,
      lux: [0, 0],
      ratio: null,
      want: 0,
      oldWant: 0,
      fault: null
    };
    let before = null;

    room.tilt = () => room.position / control.STEPS_PER_DEGREE_F32 + room.drift;
    room.limit = () => P.limits[room.panel];

    // What the two BH1750 would read. A dead sensor reads -1, as in the library.
    room.readLux = () => {
      const { top } = pose(room.tilt());
      const atWindow = top.y + (ROOM_WIDTH - top.x) * Math.tan(room.sun * RAD);
      const cover =
        smooth(WINDOW[0] - 6, WINDOW[0] + 8, atWindow) * (1 - smooth(WINDOW[1] - 8, WINDOW[1] + 6, atWindow));
      const facing = Math.max(0, Math.cos((room.sun + room.tilt()) * RAD));
      const direct = (340 + 520 * smooth(1, 14, room.sun)) * facing * cover;
      return [room.topDead ? -1 : AMBIENT_TOP + direct, room.botDead ? -1 : AMBIENT_BOT + direct * BOT_COUPLING];
    };

    // One pass of the firmware's 2 s sample.
    room.sample = () => {
      room.lux = room.readLux();
      const [luxTop, luxBot] = room.lux;
      room.ratio = control.glareRatio(luxTop, luxBot);
      const next = control.compute({ luxTop, luxBot, panel: room.panel, targetAngle: room.target });
      room.want = next.angle;
      // The bug that was fixed in review: a failed read (-1) went into the ratio
      // as if it were darkness. Kept only to draw where the arm used to slam.
      const raw = luxTop / Math.max(luxBot, P.minLux);
      room.oldWant = raw > P.glareThreshold ? Math.min((raw - P.glareThreshold) * P.gainDegPerRatio, room.limit()) : 0;
      if (room.auto && next.move) {
        room.target = next.targetAngle;
        room.steps = next.steps;
      }
    };

    room.command = (deg) => {
      const move = control.moveToAngle(deg, room.panel);
      room.target = move.target;
      room.steps = move.steps;
    };

    // The envelope of AccelStepper: speed and acceleration from control-params.
    room.runMotor = (dt) => {
      const left = room.steps - room.position;
      if (Math.abs(left) < 0.6 && Math.abs(room.speed) < 14) {
        room.position = room.steps;
        room.speed = 0;
        return;
      }
      const stopping = (room.speed * room.speed) / (2 * P.accelSps2);
      const direction = Math.sign(left);
      const mustBrake = Math.sign(room.speed) === direction && stopping >= Math.abs(left);
      const push = mustBrake ? -direction : direction;
      room.speed = clamp(room.speed + push * P.accelSps2 * dt, -P.maxSpeedSps, P.maxSpeedSps);
      room.position += room.speed * dt;
    };

    room.setSun = (deg) => {
      room.sun = clamp(deg, SUN_MIN, SUN_MAX);
    };

    room.setPanel = (panel) => {
      room.panel = panel;
      if (room.target > room.limit()) room.command(room.target);
    };

    // Off means off: the screen goes back upright and stays there.
    room.setAuto = (on) => {
      room.auto = on;
      if (!on) room.command(0);
    };

    // The picture as seen from the couch, cut into `rows` strips from the top:
    // which strips mirror the window, and where the sun sits (0..1) if at all.
    room.fromCouch = (rows = 90) => {
      const strips = [];
      let sunAt = null;
      for (let i = 0; i < rows; i++) {
        const row = mirrorRow(HALF_SCREEN - ((i + 0.5) * 2 * HALF_SCREEN) / rows, room.tilt());
        if (!row || row.window === null) continue;
        strips.push({ at: i / rows, window: row.window });
        if (Math.abs(row.elevation - room.sun) < SUN_HALF_WIDTH) {
          sunAt = sunAt === null ? i / rows : (sunAt + i / rows) / 2;
        }
      }
      const mirrored = strips.length ? strips[strips.length - 1].at + 1 / rows - strips[0].at : 0;
      const state = sunAt !== null ? 'sun' : mirrored > 1 / 12 ? 'window' : 'clean';
      return { strips, sunAt, state };
    };

    // Is the sun itself mirrored into the eyes on the couch?
    room.sunInEyes = () => room.fromCouch().sunAt !== null;

    // Put the room back in order after a fault. The software learns the real
    // angle again and the visitor's own panel and switch come back.
    room.repair = () => {
      room.topDead = false;
      room.botDead = false;
      if (room.drift) {
        room.steps = control.lroundf(room.tilt() * control.STEPS_PER_DEGREE_F32);
        room.position = room.steps;
        room.target = Math.fround(room.steps / control.STEPS_PER_DEGREE_F32);
        room.drift = 0;
      }
      if (before) {
        room.auto = before.auto;
        room.setPanel(before.panel);
        before = null;
      }
      room.fault = null;
    };

    // One fault at a time, on a screen that is already leaning.
    room.breakIt = (fault) => {
      room.repair();
      before = { auto: room.auto, panel: room.panel };
      room.auto = true;
      if (fault === 'sensor') room.setPanel('OLED');
      room.setSun(fault === 'sensor' ? 5 : 10);
      if (fault === 'sensor' || Math.abs(room.position) < 3) {
        // Two samples of the law, without waiting for the motor in between.
        for (let i = 0; i < 2; i++) {
          room.lux = room.readLux();
          room.command(control.calcOptimalAngle(room.lux[0], room.lux[1], room.panel, 0));
          room.position = room.steps;
        }
      }
      room.fault = fault;
      if (fault === 'sensor') room.botDead = true;
      if (fault === 'cap') {
        room.auto = false;
        room.command(99);
      }
      if (fault === 'boot') {
        // setCurrentPosition(0): the firmware calls the leaning arm "zero".
        room.drift = room.tilt();
        room.position = 0;
        room.steps = 0;
        room.target = 0;
        room.speed = 0;
        room.auto = false;
      }
    };

    room.sample();
    return room;
  }

  return {
    PIVOT,
    HALF_SCREEN,
    EYE,
    ROOM_WIDTH,
    CEILING,
    WINDOW,
    SUN_MIN,
    SUN_MAX,
    clamp,
    smooth,
    pose,
    mirrorRow,
    createRoom
  };
});
