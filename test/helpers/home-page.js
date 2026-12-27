// The home page on a document made for tests: no browser, no dependency.
// The markup is read from index.html and src/home/home.js runs on it, so a test
// presses what a visitor presses. Time moves only when a test says run().
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const HOME = require('../../src/home/home');

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const BODY = html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.indexOf('</body>'));
const VOID = new Set(['input', 'br', 'img']);
const TOKEN = /<\/(\w+)>|<(\w+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;

class El {
  constructor(tag, parent) {
    Object.assign(this, { tag, parent, attrs: {}, nodes: [], on: {}, style: {}, box: null });
  }
  get id() {
    return this.attrs.id;
  }
  get parentElement() {
    return this.parent;
  }
  get dataset() {
    const data = Object.entries(this.attrs).filter(([k]) => k.startsWith('data-'));
    return Object.fromEntries(data.map(([k, v]) => [k.slice(5), v]));
  }
  get hidden() {
    return 'hidden' in this.attrs;
  }
  set hidden(on) {
    if (on) this.attrs.hidden = '';
    else delete this.attrs.hidden;
  }
  get value() {
    return this.attrs.value;
  }
  set value(v) {
    this.attrs.value = String(v);
  }
  get className() {
    return this.attrs.class ?? '';
  }
  set className(v) {
    this.attrs.class = v;
  }
  get classList() {
    const now = new Set(this.className.split(' ').filter(Boolean));
    return {
      contains: (c) => now.has(c),
      toggle: (c, on) => {
        if (on) now.add(c);
        else now.delete(c);
        this.className = [...now].join(' ');
      }
    };
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  get textContent() {
    return this.nodes.map((n) => n.textContent ?? n).join('');
  }
  set textContent(v) {
    this.nodes = [String(v)];
  }
  set innerHTML(source) {
    this.nodes = [];
    let top = this;
    for (const [, close, open, attrs, single, text] of source.matchAll(TOKEN)) {
      if (text) top.nodes.push(text);
      else if (close) {
        assert.equal(close, top.tag, 'tags close in order');
        top = top.parent;
      } else {
        const el = new El(open, top);
        for (const [, k, v] of attrs.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) el.attrs[k] = v ?? '';
        top.nodes.push(el);
        if (!single && !VOID.has(open)) top = el;
      }
    }
    assert.equal(top, this, 'every tag is closed');
  }
  all() {
    return this.nodes.filter((n) => n instanceof El).flatMap((n) => [n, ...n.all()]);
  }
  path() {
    return this.parent ? [this, ...this.parent.path()] : [this];
  }
  querySelectorAll(tag) {
    return this.all().filter((el) => el.tag === tag);
  }
  closest(tag) {
    return this.path().find((el) => el.tag === tag) ?? null;
  }
  getElementById(id) {
    return this.all().find((el) => el.id === id) ?? null;
  }
  addEventListener(type, fn) {
    this.on[type] ??= [];
    this.on[type].push(fn);
  }
  fire(type, more) {
    const e = {
      type,
      target: this,
      prevented: false,
      preventDefault() {
        this.prevented = true;
      },
      ...more
    };
    for (const el of this.path()) for (const fn of el.on[type] ?? []) fn(e);
    return e;
  }
  setPointerCapture(id) {
    this.captured = id;
  }
  getBoundingClientRect() {
    const [width, height] = this.path().some((el) => el.hidden) ? [0, 0] : (this.box ?? [0, 0]);
    return { top: 0, left: 0, width, height };
  }
  // A canvas that writes down every call, with the paint that was set at the time.
  getContext() {
    this.calls ??= [];
    const { calls } = this;
    this.context ??= new Proxy(
      { fillStyle: '', strokeStyle: '' },
      {
        get: (paint, name) => {
          if (name in paint) return paint[name];
          return (...args) => {
            calls.push({ name, args, fill: paint.fillStyle, stroke: paint.strokeStyle });
            const stops = [];
            return { stops, addColorStop: (_at, colour) => stops.push(colour) };
          };
        }
      }
    );
    return this.context;
  }
}

/** Opens the page. `still` is a visitor who asked for less motion. */
function openHome({ hash = '', width = 390, still = false, density = 2, fonts = true } = {}) {
  const doc = new El('document', null);
  doc.body = new El('body', doc);
  doc.nodes = [doc.body];
  doc.body.innerHTML = BODY;
  doc.createElement = (tag) => new El(tag, null);
  const refit = [];
  if (fonts) {
    // biome-ignore lint/suspicious/noThenProperty: the page only calls fonts.ready.then()
    doc.fonts = { ready: { then: (fn) => refit.push(fn) } };
  }
  const $ = (id) => doc.getElementById(id);
  const scene = $('scene').parent;
  scene.box = width < 700 ? [width, 404] : [width - 450, 800];
  $('scene').box = scene.box;

  const win = new El('window', null);
  const timers = [];
  let frame = null;
  let now = 0;
  Object.assign(win, {
    document: doc,
    location: { hash },
    devicePixelRatio: density,
    matchMedia: (query) => ({ matches: still && query.includes('reduced-motion') }),
    requestAnimationFrame: (fn) => {
      frame = fn;
    },
    setTimeout: (fn, ms) => timers.push({ fn, at: now + ms }),
    scrollTo: (x, y) => {
      win.scrolled = [x, y];
    }
  });
  HOME.start(win);
  for (const fn of refit) fn();

  const page = { win, doc, $ };
  page.run = (seconds) => {
    for (let i = 0; i < seconds * 50; i++) {
      now += 20;
      for (const t of timers.filter((one) => one.at <= now)) {
        timers.splice(timers.indexOf(t), 1);
        t.fn();
      }
      frame(now);
    }
  };
  const visible = (el) => el.path().every((up) => !up.hidden);
  page.press = (el) => {
    assert.ok(el && visible(el), 'only what is on the screen can be pressed');
    el.fire('click');
  };
  page.button = (id, text) =>
    $(id)
      .querySelectorAll('button')
      .find((b) => b.textContent.includes(text));
  page.pressed = (id) =>
    $(id)
      .querySelectorAll('button')
      .filter((b) => b.attrs['aria-pressed'] === 'true')
      .map((b) => b.textContent)
      .join();
  page.go = (to) => {
    win.location.hash = to;
    win.fire('hashchange');
  };
  page.slide = (id, value) => {
    assert.ok(visible($(id)));
    $(id).value = value;
    $(id).fire('input');
  };
  page.angle = () => parseInt($('tagDeg').textContent, 10);
  page.shown = () => ['v-room', 'v-arm', 'ctlRoom', 'ctlBreak'].filter((id) => visible($(id))).join(' ');
  page.drawnWith = (colour) => $('scene').calls.some((c) => c.fill === colour || c.stroke === colour);
  return page;
}

module.exports = { openHome };
