// SmartMount — quiet hours (night mode), a proposal shown in the lab only.
//
// The firmware has no clock and no schedule. This module is not part of the
// control law and control.js does not know about it: the lab asks it whether
// its own simulated clock is inside the window.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SM_QUIET = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const STORAGE_KEY = 'smartmount_lab_quiet_v1';
  const DEFAULTS = Object.freeze({ on: false, start: '23:00', end: '07:00' });
  const DAY_MIN = 24 * 60;

  // '23:00' -> 1380. Anything that is not HH:MM on a 24-hour clock -> null.
  function parseHHMM(text) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof text === 'string' ? text : '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function formatHHMM(minuteOfDay) {
    const two = (n) => String(n).padStart(2, '0');
    return `${two(Math.floor(minuteOfDay / 60))}:${two(minuteOfDay % 60)}`;
  }

  const isMinute = (n) => Number.isFinite(n) && n >= 0 && n < DAY_MIN;

  // The start minute is inside, the end minute is outside. start > end crosses
  // midnight. start === end is an empty window, not a whole day of silence.
  function inQuiet(minuteOfDay, startMin, endMin) {
    if (![minuteOfDay, startMin, endMin].every(isMinute)) return false;
    if (startMin <= endMin) return minuteOfDay >= startMin && minuteOfDay < endMin;
    return minuteOfDay >= startMin || minuteOfDay < endMin;
  }

  function clean(settings) {
    const time = (key) => (parseHHMM(settings?.[key]) === null ? DEFAULTS[key] : settings[key]);
    return { on: settings?.on === true, start: time('start'), end: time('end') };
  }

  function load(storage) {
    try {
      return clean(JSON.parse(storage.getItem(STORAGE_KEY)));
    } catch (_) {
      return clean(null);
    }
  }

  function save(storage, settings) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(clean(settings)));
      return true;
    } catch (_) {
      return false;
    }
  }

  return { STORAGE_KEY, DEFAULTS, parseHHMM, formatHHMM, inQuiet, load, save };
});
