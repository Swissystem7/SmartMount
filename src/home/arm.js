// SmartMount home page: the arm from the side, holding a screen or dropping it.
// Every number comes from sizeMount() in torque.js; this file turns the answer
// into words, two bars and a drawing. A static calculation, not a load test.
((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../lib/torque'));
  else root.SM_ARM = factory(root.SM_TORQUE);
})(typeof globalThis !== 'undefined' ? globalThis : this, (T) => {
  const RAD = Math.PI / 180;
  const LEAN = 12; // the angle the arm is asked to hold, degrees
  const FALLEN = 82; // where the drawing stops a falling screen
  const WORM_EFFICIENCY = 0.5; // torque.js: a worm is ~0.4 to 0.6
  const CM = 8.4; // drawing units per centimetre of screen offset
  const HALF_HEIGHT = { 43: 84, 55: 106, 65: 126, 75: 146 }; // drawing units

  const presetOf = (id) => T.PRESETS.find((p) => p.id === id);

  function createArm() {
    const arm = { size: '55', stages: 1, worm: false, cut: false, angle: LEAN, speed: 0 };

    arm.gear = () => T.DEFAULT_GEAR * arm.stages;

    /** What sizeMount() says about this arm right now. */
    arm.check = () => {
      const screen = presetOf(arm.size);
      const result = T.sizeMount({
        massKg: screen.massKg,
        cogOffsetM: screen.cogCm / 100,
        tiltFromVerticalDeg: LEAN,
        gearRatio: arm.gear(),
        efficiency: arm.worm ? WORM_EFFICIENCY : T.DEFAULT_EFFICIENCY,
        selfLocking: arm.worm
      });
      const verdict = arm.cut ? result.unpowered : result.powered;
      return { ...result, screen, verdict, holds: verdict === 'holds' || verdict === 'marginal' };
    };

    arm.step = (dt) => {
      if (arm.check().holds) {
        const left = LEAN - arm.angle;
        arm.speed = 0;
        arm.angle += Math.sign(left) * Math.min(Math.abs(left), 70 * dt);
        return;
      }
      arm.speed += (560 * Math.cos(arm.angle * RAD) + 30) * dt;
      arm.angle += arm.speed * dt;
      if (arm.angle > FALLEN) {
        arm.angle = FALLEN;
        arm.speed = Math.abs(arm.speed) < 40 ? 0 : -arm.speed * 0.34;
      }
    };

    arm.reset = () => {
      arm.angle = LEAN;
      arm.speed = 0;
    };
    return arm;
  }

  const TITLE = { holds: 'מחזיק', marginal: 'מחזיק בקושי' };

  /** The verdict in words. */
  function tell(arm, r = arm.check()) {
    const title = TITLE[r.verdict] || 'נופל';
    const times = r.safetyFactor.toFixed(1);
    const most = Math.floor(r.maxMassKg * 10) / 10;
    let why = `הכוח גדול מהמשקל פי ${times}. עכשיו נסו לנתק חשמל.`;
    if (r.verdict === 'drop-on-power-loss') {
      why = 'בלי חשמל המנוע לא מחזיק כלום. רק תולעת או בלם נועלים את המסך.';
    } else if (r.verdict === 'cannot-hold') {
      why = `עם תמסורת 1:${arm.gear()}${arm.worm ? ' ותולעת' : ''} הזרוע מחזיקה עד ${most} ק״ג. המסך שוקל ${r.screen.massKg}.`;
    } else if (r.verdict === 'marginal') {
      why = `הכוח גדול מהמשקל רק פי ${times}. פחות מפי 2 זה בלי מרווח.`;
    } else if (arm.cut) {
      why = 'התולעת ננעלת מעצמה, והמסך נשאר גם בלי חשמל.';
    }
    return { title, why, tone: r.verdict === 'holds' ? 'good' : r.holds ? '' : 'bad' };
  }

  /** The two bars: what the screen pulls against what the arm gives. */
  function bars(arm, r = arm.check()) {
    const locked = arm.cut && arm.worm;
    const gives = arm.cut && !arm.worm ? 0 : r.availableNm;
    const scale = Math.max(r.requiredNm, r.availableNm, 20) * 1.42;
    const bar = (kind, name, value, text) =>
      `<div class="${kind}">${name}<span><i style="width:${(value / scale) * 100}%"></i><bdi dir="ltr">${text}</bdi></span></div>`;
    return (
      bar('need', 'משקל המסך', r.requiredNm, `${r.requiredNm.toFixed(1)} Nm`) +
      bar('have', locked ? 'נעילת תולעת' : 'כוח המנוע', gives, locked && r.holds ? 'נעול' : `${gives.toFixed(1)} Nm`)
    );
  }

  function gearPath(radius, teeth, depth) {
    const pitch = Math.PI / teeth;
    const points = [];
    for (let i = 0; i < teeth; i++) {
      const at = i * 2 * pitch;
      for (const [r, a] of [
        [radius - depth, at - pitch * 0.62],
        [radius + depth, at - pitch * 0.28],
        [radius + depth, at + pitch * 0.28],
        [radius - depth, at + pitch * 0.62]
      ]) {
        points.push(`${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`);
      }
    }
    return `M${points.join('L')}Z`;
  }

  /** The drawing for this size and gear, everything still at zero degrees. */
  function drawing(arm) {
    const boxes = Math.min(arm.stages - 1, 9);
    let gearbox = '';
    for (let i = 0; i < boxes; i++) {
      gearbox += `<rect x="52" y="${288 + i * 4.8}" width="36" height="4" rx="1.2" fill="${i % 2 ? '#8b93ad' : '#a7aec4'}"/>`;
    }
    const motor = 290 + boxes * 4.8;
    const drive = arm.worm
      ? '<rect x="58" y="176" width="24" height="76" rx="5" fill="#ffc02e"/><g id="wormThread" stroke="#8a5b00" stroke-width="4"></g>'
      : `<g transform="translate(70 214)"><g id="pinion"><path d="${gearPath(13.2, 9, 3)}" fill="#ffc02e"/><circle r="4" fill="#1c1a2b"/></g></g>`;
    const h = HALF_HEIGHT[arm.size];
    const d = presetOf(arm.size).cogCm * CM;
    const sensor = (y) =>
      `<circle cx="${d + 1}" cy="${y}" r="6.5" fill="#1c1a2b"/><circle cx="${d + 1}" cy="${y}" r="3" fill="#7df0b4"/>`;
    return `<defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#1c1a2b"/><path d="M0 0v9" stroke="#454160" stroke-width="3"/></pattern><linearGradient id="metal" x2="1"><stop stop-color="#3a3750"/><stop offset=".35" stop-color="#6f6b8a"/><stop offset="1" stop-color="#25223a"/></linearGradient></defs>
<rect x="-300" width="332" height="420" fill="url(#hatch)"/><rect x="32" y="70" width="12" height="300" rx="2" fill="#8d93a8"/><g fill="#4b4f66"><circle cx="38" cy="86" r="3.5"/><circle cx="38" cy="354" r="3.5"/><circle cx="38" cy="150" r="3.5"/></g>
<path d="M44 128L150 196 150 232 44 262Z" fill="#ff5a1f"/><path d="M58 150L128 197 128 221 58 240Z" fill="#dfe5f3"/>
<g>${gearbox}<rect x="46" y="${motor}" width="48" height="52" rx="4" fill="url(#metal)"/><path d="M46 ${motor + 11}h48M46 ${motor + 41}h48" stroke="#1c1a2b" stroke-width="2"/><rect x="66" y="246" width="8" height="44" fill="#6f6b8a"/><text x="70" y="${motor + 31}" fill="#fff" font-size="11.5" text-anchor="middle" letter-spacing="-.4">NEMA17</text></g>
${drive}
<g transform="translate(150 214)"><g id="wheel"><path d="${gearPath(66, 45, 3)}" fill="#4a5a8c"/><circle r="55" fill="#6c7db3"/><g fill="#4a5a8c"><circle cx="34" r="10"/><circle cx="-34" r="10"/><circle cy="34" r="10"/><circle cy="-34" r="10"/></g><circle r="17" fill="#1c1a2b"/><circle r="7" fill="#ffc02e"/></g>
<g id="armScreen"><path d="M0 -13L${d - 14} -20V20L0 13Z" fill="#b8340a"/><rect x="${d - 14}" y="-46" width="8" height="92" rx="2" fill="#8d93a8"/><rect x="${d - 6}" y="${-h}" width="15" height="${h * 2}" rx="4" fill="#12121c"/><rect x="${d + 7}" y="${-h + 5}" width="3" height="${h * 2 - 10}" fill="#7fa6ff"/>${sensor(-h - 6)}${sensor(h + 6)}<circle cx="${d}" r="9" fill="#fff" stroke="#1c1a2b" stroke-width="2.5"/><path d="M${d} -9A9 9 0 0 1 ${d + 9} 0H${d}zM${d} 9A9 9 0 0 1 ${d - 9} 0H${d}z" fill="#1c1a2b"/></g></g>
<g id="pullArrow"></g><text id="armDeg" x="316" y="86" font-size="30" fill="#1c1a2b" text-anchor="end" direction="ltr"></text>`;
  }

  // The weight arrow hangs from the screen's centre of mass, longer when heavier.
  function arrow(arm) {
    const { cogCm, massKg } = presetOf(arm.size);
    const x = 150 + cogCm * CM * Math.cos(arm.angle * RAD);
    const y = 214 + cogCm * CM * Math.sin(arm.angle * RAD);
    const end = y + 34 + massKg * 1.1;
    const path = `M${x} ${y + 11}V${end}M${x - 8} ${end - 9}L${x} ${end + 2}L${x + 8} ${end - 9}`;
    return `<path d="${path}" fill="none" stroke="#fff" stroke-width="8"/><path d="${path}" fill="none" stroke="#1c1a2b" stroke-width="4"/>`;
  }

  function wormThread(angle) {
    const offset = (((angle * 1.6) % 12) + 12) % 12;
    let threads = '';
    for (let y = 172 + offset; y < 250; y += 12) {
      if (y > 178) threads += `<path d="M59 ${y + 3}L81 ${y - 5}"/>`;
    }
    return threads;
  }

  /** Turns the parts of drawing() to the arm's angle. */
  function turn(arm, $) {
    $('wheel').setAttribute('transform', `rotate(${arm.angle})`);
    $('armScreen').setAttribute('transform', `rotate(${arm.angle})`);
    if (arm.worm) $('wormThread').innerHTML = wormThread(arm.angle);
    else $('pinion').setAttribute('transform', `rotate(${-arm.angle * 5 + 12})`);
    $('pullArrow').innerHTML = arrow(arm);
    $('armDeg').textContent = `${Math.round(arm.angle)}°`;
  }

  return { LEAN, FALLEN, createArm, tell, bars, drawing, turn };
});
