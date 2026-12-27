// SmartMount home page: the screen as seen from the couch. A night film with
// whatever the glass mirrors on top of it, row by row, from room.fromCouch().
((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./scene'));
  else root.SM_COUCH = factory(root.SM_SCENE);
})(typeof globalThis !== 'undefined' ? globalThis : this, ({ shade }) => {
  const W = 640;
  const H = 360;
  const REFLECTED_SKY = [
    [1, '#c0586a'],
    [8, '#ffc98a'],
    [22, '#bfdcee'],
    [40, '#a9d4ee']
  ];

  function fill(c, colour, points) {
    c.fillStyle = colour;
    c.beginPath();
    for (const p of points) {
      if (p.length === 4) c.quadraticCurveTo(...p);
      else if (p === points[0]) c.moveTo(...p);
      else c.lineTo(...p);
    }
    c.fill();
  }
  function circle(c, colour, x, y, r) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  function gradient(c, x0, y0, x1, y1, from, to) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  }

  // The film's one shot: a moon, a sailing boat and a lighthouse.
  function paintFilm(c) {
    c.fillStyle = gradient(c, 0, 0, 0, 230, '#070b22', '#2a3a78');
    c.fillRect(0, 0, W, H);
    let seed = 7; // the same stars on every visit
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${0.2 + random() * 0.7})`;
      const r = random() * 1.5 + 0.3;
      c.fillRect(random() * W, random() * 190, r, r);
    }
    circle(c, '#e9ecff', 150, 74, 25);
    circle(c, '#0d1535', 161, 67, 23);
    c.fillStyle = gradient(c, 0, 228, 0, H, '#31427f', '#060a1c');
    c.fillRect(0, 228, W, 132);
    c.fillStyle = 'rgba(200,210,255,.35)';
    for (let i = 0; i < 26; i++) {
      c.fillRect(150 + (random() - 0.5) * (30 + i * 4), 232 + i * 4.6, 12 + random() * 26, 1.6);
    }
    fill(c, '#040713', [
      [410, 360],
      [450, 250, 520, 244],
      [600, 236, 640, 210],
      [640, 360]
    ]);
    fill(c, gradient(c, 556, 0, 180, 0, 'rgba(255,220,140,.75)', 'rgba(255,220,140,0)'), [
      [556, 111],
      [150, 128],
      [150, 196],
      [556, 121]
    ]);
    fill(c, '#d9cfc8', [
      [538, 244],
      [546, 128],
      [566, 128],
      [574, 244]
    ]);
    fill(c, '#a8352a', [
      [541, 206],
      [571, 206],
      [573, 230],
      [539, 230]
    ]);
    fill(c, '#a8352a', [
      [543.5, 160],
      [568.5, 160],
      [570, 182],
      [542, 182]
    ]);
    c.fillStyle = '#ffe9a3';
    c.fillRect(547, 107, 18, 18);
    c.fillStyle = '#1a1420';
    c.fillRect(543, 124, 26, 5);
    fill(c, '#1a1420', [
      [544, 108],
      [556, 95],
      [568, 108]
    ]);
    fill(c, '#05081a', [
      [244, 262],
      [330, 262],
      [322, 282, 304, 283],
      [262, 283],
      [250, 278, 244, 262]
    ]);
    fill(c, '#c9cfe8', [
      [287, 256],
      [287, 190],
      [322, 220, 325, 256]
    ]);
    fill(c, '#8d97c4', [
      [282, 256],
      [282, 200],
      [262, 228, 256, 256]
    ]);
    c.fillStyle = '#ffcf6a';
    c.fillRect(300, 266, 6, 5);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, 24);
    c.fillRect(0, 336, W, 24);
  }

  /** `film` is a canvas holding paintFilm(); it is drawn once and reused. */
  function drawCouchView(ctx, film, view, sun) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(film, 0, 0);
    ctx.globalCompositeOperation = 'screen';
    const sky = shade(REFLECTED_SKY, sun);
    for (const strip of view.strips) {
      ctx.fillStyle = `rgba(${sky},${0.5 + 0.16 * strip.window})`;
      // two panes of the window, with its bar between them
      ctx.fillRect(150, strip.at * H, 166, 4);
      ctx.fillRect(326, strip.at * H, 166, 4);
    }
    if (view.sunAt === null) return;
    const x = 404;
    const y = view.sunAt * H + 2;
    const glare = ctx.createRadialGradient(x, y, 0, x, y, 330);
    glare.addColorStop(0, 'rgba(255,244,205,1)');
    glare.addColorStop(0.1, 'rgba(255,236,170,.95)');
    glare.addColorStop(0.3, 'rgba(255,196,96,.62)');
    glare.addColorStop(1, 'rgba(255,150,60,.12)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,246,214,.9)';
    ctx.beginPath();
    ctx.ellipse(x, y, 230, 3.5, 0, 0, 7);
    ctx.fill();
  }

  return { WIDTH: W, HEIGHT: H, paintFilm, drawCouchView };
});
