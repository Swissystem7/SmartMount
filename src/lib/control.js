// SmartMount — reference implementation of the tilt control law.
//
// This mirrors calcOptimalAngle() and the deadband in firmware/smart_mount.ino
// so the control law can be exercised on a laptop instead of only on a board
// with two light sensors taped to a television. If the firmware changes, this
// file and its tests change with it — that is the point.
//
// The law itself:
//   glareRatio = luxTop / max(luxBot, 1)      how much brighter the room side
//                                             is than the screen side
//   below GLARE_THRESHOLD  -> no tilt at all
//   above it               -> tilt GAIN degrees per unit of excess ratio,
//                             capped by what the panel can take
//
// OLED ~178° viewing angle; VA/LED wash out off-axis so they get a tighter tilt cap.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const P = (typeof module === 'object' && module.exports)
    ? require('./control-params')
    : globalThis.CONTROL_PARAMS;
  const PANEL_LIMITS = P.limits;
  const GLARE_THRESHOLD = P.glareThreshold;
  const GAIN_DEG_PER_RATIO = P.gainDegPerRatio;
  const DEADBAND_DEG = P.deadbandDeg;

  // Labels for one cooperative loop() pass — shared with timing.loopPhases ids.
  const LOOP_PHASE_LABELS = Object.freeze({
    waitSample: 'המתנה לדגימה',
    handleClient: 'handleClient()',
    i2c: 'BH1750 ×2',
    law: 'calcOptimalAngle',
    moveTo: 'moveToAngle',
    run: 'stepper.run()',
    motor: 'מעטפת מנוע',
  });

  function loopPhaseGanttStatus(phaseId, fsmStatus) {
    if (fsmStatus === 'hold' && (phaseId === 'law' || phaseId === 'moveTo' || phaseId === 'motor')) {
      return 'hold';
    }
    if (phaseId === 'waitSample') return 'delay';
    if (phaseId === 'law' || phaseId === 'moveTo') return 'control';
    if (phaseId === 'motor') return 'moving';
    return 'busy';
  }

  function getPanelLimit(panel, customLimit) {
    if (typeof panel === 'object' && panel !== null) {
      if (customLimit === undefined) {
        customLimit = panel.limit ?? panel.maxAngle ?? panel.max;
      }
      panel = panel.type ?? panel.panel ?? panel.name ?? 'CUSTOM';
    }
    if (typeof customLimit === 'object' && customLimit !== null) {
      customLimit = customLimit.limit ?? customLimit.maxAngle ?? customLimit.max;
    }
    // A custom limit is a tilt cap in degrees: finite and not negative. NaN,
    // a string or ±Infinity used to come back as the limit itself, so the law
    // returned NaN (a NaN step count) or an uncapped 235°; a negative cap
    // pinned every angle to that negative value. Reject them instead.
    if (customLimit !== undefined) {
      if (typeof customLimit === 'number' && Number.isFinite(customLimit) && customLimit >= 0) {
        return { panel, limit: customLimit };
      }
      return { panel, limit: undefined };
    }
    // PANEL_LIMITS is a plain object, so PANEL_LIMITS['toString'] is an inherited FUNCTION, not
    // undefined: the guard used to wave it through and the control law then returned NaN - a
    // NaN angle is a NaN step count at the stepper. Look the key up on the object itself only.
    const own = PANEL_LIMITS && Object.hasOwn(PANEL_LIMITS, panel)
      ? PANEL_LIMITS[panel]
      : undefined;
    const limit = typeof own === 'number' && Number.isFinite(own) ? own : undefined;
    return { panel, limit };
  }

  function clampToPanel(angle, panel = 'LED', customLimit) {
    const { panel: panelType, limit } = getPanelLimit(panel, customLimit);
    if (limit === undefined) throw new Error('unknown panel type: ' + panelType);
    if (!Number.isFinite(angle)) {
      throw new TypeError('angle must be a finite number');
    }
    return Math.min(Math.max(angle, -limit), limit);
  }

  // The board does this arithmetic in float, not double: clamped is a float,
  // STEPS_PER_DEGREE is `const float`, so the product is a float32 before
  // lroundf sees it. Math.fround on both operands and on the product is the
  // same arithmetic. 0.9° is 2.5 steps in double but 2.4999998 on the board,
  // so the board commands 2 steps where a double would have rounded to 3.
  const STEPS_PER_DEGREE_F32 = Math.fround(P.stepsPerDegree);

  // lroundf rounds half away from zero: -4.5 → -5. Math.round rounds half
  // toward +∞: Math.round(-4.5) is -4. Every negative half-step (−1.62° is
  // −4.5 steps) landed one step short of the board until this was spelled out.
  function lroundf(x) {
    return Math.sign(x) * Math.floor(Math.abs(x) + 0.5);
  }

  // stepsFor — ino: (long)lroundf(clamped * STEPS_PER_DEGREE), float math.
  function stepsFor(deg) {
    return lroundf(Math.fround(Math.fround(deg) * STEPS_PER_DEGREE_F32));
  }

  // moveToAngle — ino: constrain then stepsFor, then read the target back.
  // target is what the board stores in targetAngle and reports in /status:
  // the commanded step divided by the float STEPS_PER_DEGREE (long / float is
  // a float), so a request of 12.3° on a 1000-step rev reports 12.24 (as a
  // float32) and equals currentAngle, computed the same way, once the move ends.
  function moveToAngle(deg, panel = 'LED', customLimit) {
    const clamped = clampToPanel(deg, panel, customLimit);
    const steps = stepsFor(clamped);
    return { clamped: clamped, steps: steps, target: Math.fround(steps / STEPS_PER_DEGREE_F32) };
  }

  function validateControlParams(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params)) {
      throw new TypeError('params must be an object');
    }
    const { luxTop, luxBot, panel, targetAngle, customLimit } = params;
    if (!Number.isFinite(luxTop) || !Number.isFinite(luxBot)) {
      return false;
    }
    if (targetAngle !== undefined && !Number.isFinite(targetAngle)) {
      return false;
    }
    if (customLimit !== undefined && !Number.isFinite(customLimit)) {
      return false;
    }
    if (panel !== undefined) {
      const { limit } = getPanelLimit(panel, customLimit);
      if (limit === undefined) return false;
    }
    return true;
  }

  // The control law over one set of thresholds. The firmware has exactly one
  // set, so the exports below are this law over CONTROL_PARAMS; withParams()
  // runs the same code over other values, for a simulation only.
  function bindLaw({ glareThreshold, gainDegPerRatio, deadbandDeg, minLux }) {
    function glareRatio(luxTop, luxBot) {
      if (!Number.isFinite(luxTop) || !Number.isFinite(luxBot)) return null;
      // A BH1750 reports a negative value when a read fails; treat that as
      // "no reading" rather than as darkness, which would look like glare.
      if (luxTop < 0 || luxBot < 0) return null;
      // Both sensors at zero lux is absolute darkness, not "infinite glare" via
      // MIN_LUX — callers must not treat 0/1 as a meaningful ratio.
      if (luxTop === 0 && luxBot === 0) return null;
      return luxTop / Math.max(luxBot, minLux);
    }

    function calcOptimalAngle(luxTop, luxBot, panel = 'LED', targetAngle = 0, customLimit) {
      const { panel: panelType, limit } = getPanelLimit(panel, customLimit);
      if (limit === undefined) throw new Error('unknown panel type: ' + panelType);

      const ratio = glareRatio(luxTop, luxBot);
      // Firmware returns targetAngle — the commanded target — on a failed BH1750
      // read (hold, never slam). Mid-move currentAngle lags the target, and
      // returning it would make loop() reverse the stepper under load (#41).
      if (ratio === null) {
        if (luxTop === 0 && luxBot === 0) return 0;
        return targetAngle;
      }
      if (ratio <= glareThreshold) return 0;

      return Math.min((ratio - glareThreshold) * gainDegPerRatio, limit);
    }

    // The mount only moves when the correction is worth the noise and wear.
    function shouldMove(currentAngle, targetAngle) {
      return Math.abs(targetAngle - currentAngle) > deadbandDeg;
    }

    // One auto-loop decision: law + deadband + step quantisation. Non-finite lux
    // (noise, parse glitches, failed reads surfaced as Inf/NaN) must not move the
    // mount or propagate bad angles — mirror calcOptimalAngle's isnan/isinf guard.
    function compute({ luxTop, luxBot, panel = 'LED', targetAngle = 0 }) {
      if (!Number.isFinite(luxTop) || !Number.isFinite(luxBot)) {
        return { error: true, move: false, angle: 0, targetAngle, steps: 0 };
      }
      const next = calcOptimalAngle(luxTop, luxBot, panel, targetAngle);
      if (!shouldMove(targetAngle, next)) {
        return { error: false, move: false, angle: next, targetAngle, steps: 0 };
      }
      const moved = moveToAngle(next, panel);
      return {
        error: false,
        move: true,
        angle: moved.clamped,
        targetAngle: moved.target,
        steps: moved.steps,
      };
    }

    return { glareRatio, calcOptimalAngle, shouldMove, compute };
  }

  const { glareRatio, calcOptimalAngle, shouldMove, compute } = bindLaw(P);

  // A key that is missing, or is not a finite number, keeps the firmware value.
  function withParams(params) {
    const pick = (key) => (Number.isFinite(params?.[key]) ? params[key] : P[key]);
    return bindLaw({
      glareThreshold: pick('glareThreshold'),
      gainDegPerRatio: pick('gainDegPerRatio'),
      deadbandDeg: pick('deadbandDeg'),
      minLux: pick('minLux'),
    });
  }

  // No schedule, cloud, or calibration — those are not in the .ino.
  return {
    calcOptimalAngle,
    validateControlParams,
    compute,
    glareRatio,
    shouldMove,
    clampToPanel,
    lroundf,
    stepsFor,
    moveToAngle,
    withParams,
    STEPS_PER_DEGREE_F32,
    PANEL_LIMITS,
    GLARE_THRESHOLD,
    GAIN_DEG_PER_RATIO,
    DEADBAND_DEG,
    LOOP_PHASE_LABELS,
    loopPhaseGanttStatus,
  };
});
