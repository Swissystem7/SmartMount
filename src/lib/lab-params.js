// SmartMount — the lab's trial thresholds. Simulation only.
//
// The board keeps the constants in config/control-params.json. The lab lets a
// visitor try other values through control.js withParams(); this module holds
// the ranges, cleans what comes in and remembers the last choice in the
// browser. Nothing here reaches the firmware.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SM_LAB_PARAMS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const FIRMWARE =
    typeof module === 'object' && module.exports ? require('./control-params') : globalThis.CONTROL_PARAMS;

  const STORAGE_KEY = 'smartmount_lab_params_v1';

  const RANGES = Object.freeze({
    glareThreshold: Object.freeze({ min: 1.5, max: 6, step: 0.1 }),
    gainDegPerRatio: Object.freeze({ min: 1, max: 10, step: 0.5 }),
    deadbandDeg: Object.freeze({ min: 0.5, max: 5, step: 0.5 })
  });
  const KEYS = Object.keys(RANGES);

  function clampOne(key, value) {
    if (!Number.isFinite(value)) return FIRMWARE[key];
    const { min, max, step } = RANGES[key];
    const inRange = Math.min(Math.max(value, min), max);
    // toFixed drops the float dust of 1.5 + 15 × 0.1, so 3.0 is exactly 3.
    return Number((min + Math.round((inRange - min) / step) * step).toFixed(2));
  }

  // Always a full, valid set: every value on its slider's step, firmware value
  // for anything missing or not a number.
  function clampParams(params) {
    return Object.fromEntries(KEYS.map((key) => [key, clampOne(key, params?.[key])]));
  }

  function isDefault(params) {
    const clean = clampParams(params);
    return KEYS.every((key) => clean[key] === FIRMWARE[key]);
  }

  // Storage can be missing, blocked or full, and what it holds can be broken.
  // None of that may stop the lab: it starts from the firmware values.
  function load(storage) {
    try {
      return clampParams(JSON.parse(storage.getItem(STORAGE_KEY)));
    } catch (_) {
      return clampParams(null);
    }
  }

  function save(storage, params) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(clampParams(params)));
      return true;
    } catch (_) {
      return false;
    }
  }

  return { STORAGE_KEY, RANGES, clampParams, isDefault, load, save };
});
