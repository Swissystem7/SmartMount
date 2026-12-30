// SmartMount — the last minute of glareRatio() as SVG points, for the lab graph.
//
// A sample is a number or null. null means "no reading" (a failed BH1750), the
// same meaning glareRatio() gives it, and it is drawn as a gap: a drop to zero
// would claim that the room went dark.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SM_RATIO_HISTORY = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function pushSample(buf, value, max) {
    const next = buf.concat([Number.isFinite(value) ? value : null]);
    return next.length > max ? next.slice(next.length - max) : next;
  }

  const round = (n) => Math.round(n * 100) / 100;

  function yOf(value, height, yMax) {
    return round(height - (Math.min(Math.max(value, 0), yMax) / yMax) * height);
  }

  // One 'x,y x,y ...' string per unbroken run of readings.
  // Without `slots` the buffer is spread across the whole width. With it the
  // x axis is a fixed window of that many samples and the newest one sits on
  // the right edge, so a five-second-old buffer is not drawn as a minute.
  function toPolylines(buf, { width, height, yMax, slots }) {
    const span = Math.max(slots || buf.length, 2);
    const offset = slots ? slots - buf.length : 0;
    const lines = [];
    let run = [];
    buf.forEach((value, i) => {
      if (value === null) {
        if (run.length) lines.push(run.join(' '));
        run = [];
        return;
      }
      run.push(`${round(((i + offset) / (span - 1)) * width)},${yOf(value, height, yMax)}`);
    });
    if (run.length) lines.push(run.join(' '));
    return lines;
  }

  function thresholdY(threshold, { height, yMax }) {
    return yOf(threshold, height, yMax);
  }

  return { pushSample, toPolylines, thresholdY };
});
