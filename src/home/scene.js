// SmartMount home page: draws the room of room.js, cut open from the side.
// Only drawing. Every angle, ray and lux number comes from the room.
((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../lib/room'));
  else root.SM_SCENE = factory(root.SM_ROOM);
})(typeof globalThis !== 'undefined' ? globalThis : this, (R) => {
  const RAD = Math.PI / 180;
  const INK = '#1c1a2b';
  const { PIVOT, ROOM_WIDTH, CEILING, WINDOW, HALF_SCREEN, clamp, smooth } = R;
  const ROOF = CEILING + 14;
  const OUTER_WALL = ROOM_WIDTH + 12;
  const HORIZON = 88;
  const lerp = (a, b, t) => a + (b - a) * t;

  // Colours are lists of [sun height, hex]: the whole picture follows the sun.
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  function shade(stops, sun) {
    let i = 1;
    while (i < stops.length - 1 && sun > stops[i][0]) i++;
    const t = clamp((sun - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), 0, 1);
    const to = channels(stops[i][1]);
    return channels(stops[i - 1][1])
      .map((v, c) => Math.round(lerp(v, to[c], t)))
      .join();
  }
  const rgb = (stops, sun) => `rgb(${shade(stops, sun)})`;
  const C = {
    skyTop: [
      [1, '#35255f'],
      [8, '#2f4d95'],
      [22, '#2468b4'],
      [40, '#2069b8']
    ],
    skyMiddle: [
      [1, '#a0497a'],
      [8, '#c98a86'],
      [22, '#7db7dc'],
      [40, '#8cc8ea']
    ],
    skyLow: [
      [1, '#ff7b3d'],
      [8, '#ffc274'],
      [22, '#dcebe4'],
      [40, '#d6eef5']
    ],
    sun: [
      [1, '#ff8a3a'],
      [10, '#ffd24a'],
      [30, '#fff3bd']
    ],
    sea: [
      [1, '#4b2f66'],
      [10, '#2d5b8f'],
      [30, '#1f73a6']
    ],
    sand: [
      [1, '#6d4452'],
      [12, '#c79a63'],
      [30, '#e2c58f']
    ],
    wallFar: [
      [1, '#7a6078'],
      [10, '#d9b795'],
      [30, '#e2d5c4']
    ],
    wallNear: [
      [1, '#694f6d'],
      [10, '#c39a80'],
      [30, '#cfc1b1']
    ],
    frame: [
      [1, '#5a4562'],
      [10, '#a77f6c'],
      [30, '#b8a795']
    ],
    picture: [
      [1, '#8a6d84'],
      [10, '#e8cfae'],
      [30, '#f1e8da']
    ],
    light: [
      [1, '#ff9a4d'],
      [10, '#ffd873'],
      [30, '#fff2c0']
    ],
    floor: [
      [1, '#4d3850'],
      [10, '#96644c'],
      [30, '#a98463']
    ],
    couch: [
      [1, '#3a3f78'],
      [10, '#3d5cc0'],
      [30, '#3f63cf']
    ],
    couchDark: [
      [1, '#2c3063'],
      [10, '#2744a8'],
      [30, '#2c4cb5']
    ]
  };

  /** `ctx` is the 2D context of the scene canvas. */
  function createScene(ctx) {
    let width = 0;
    let height = 0;
    let k = 1; // pixels per centimetre
    let left = 0;
    let ground = 0;
    let wide = false; // the room stands free, with sky on both sides
    const X = (x) => left + x * k;
    const Y = (y) => ground - y * k;
    const narrow = () => width < 500;

    function trace(points) {
      ctx.beginPath();
      points.forEach(([x, y], i) => {
        if (i) ctx.lineTo(X(x), Y(y));
        else ctx.moveTo(X(x), Y(y));
      });
    }
    function poly(points, fill) {
      trace(points);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function line(points, stroke, thickness) {
      trace(points);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = thickness * k;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(X(x), Y(y), r * k, 0, 7);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function box(x, y, w, h, fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(X(x), Y(y), w * k, h * k);
    }
    function pillow(x, y, w, h, r, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(X(x), Y(y), w * k, h * k, r * k);
      ctx.fill();
    }

    function resize(w, h) {
      width = w;
      height = h;
      const outside = narrow() ? 74 : 78;
      k = Math.min(w / (16 + OUTER_WALL + outside), (h - 92) / 300);
      left = w - (OUTER_WALL + outside) * k;
      wide = w / k > 480;
      if (wide) left = 26 * k + (w / k - 430) * k * 0.22;
      ground = h - (narrow() ? 20 : 26 * k);
      if (h - 300 * k > 260) ground -= (h - 300 * k - 200) * 0.35;
    }

    // The sun travels on a straight line beside the window.
    const sunHigh = () => (narrow() ? 142 : 92);
    function sunAt(deg) {
      const x = Math.min(width - 34, X(OUTER_WALL) + (width - X(OUTER_WALL)) * 0.56);
      return { x, y: lerp(Y(92), sunHigh(), ((deg - 1) / 39) ** 0.8) };
    }
    function sunFrom(y) {
      return 1 + 39 * clamp((Y(92) - y) / (Y(92) - sunHigh()), 0, 1) ** 1.25;
    }

    function drawOutside(sun) {
      const sky = ctx.createLinearGradient(0, 0, 0, Y(HORIZON));
      sky.addColorStop(0, rgb(C.skyTop, sun));
      sky.addColorStop(0.62, rgb(C.skyMiddle, sun));
      sky.addColorStop(1, rgb(C.skyLow, sun));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const at = sunAt(sun);
      const halo = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, 150);
      halo.addColorStop(0, 'rgba(255,226,140,.85)');
      halo.addColorStop(0.2, 'rgba(255,205,105,.42)');
      halo.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);
      ctx.beginPath();
      ctx.arc(at.x, at.y, 17, 0, 7);
      ctx.fillStyle = rgb(C.sun, sun);
      ctx.fill();
      const horizon = Y(HORIZON);
      ctx.fillStyle = rgb(C.sea, sun);
      ctx.fillRect(0, horizon, width, height - horizon);
      ctx.fillStyle = `rgba(255,214,130,${0.25 + 0.5 * (1 - smooth(6, 26, sun))})`;
      for (let i = 0; i < 9; i++) {
        const w = (30 - i * 1.6) * (1 + 0.3 * Math.sin(i * 2.3));
        ctx.fillRect(at.x - w / 2 + Math.sin(i * 1.7) * 4, horizon + 4 + i * 8, w, 2.2);
      }
      const far = ROOM_WIDTH + 300;
      poly(
        [
          [OUTER_WALL, 40],
          [ROOM_WIDTH + 60, 44],
          [far, 20],
          [far, -80],
          [OUTER_WALL, -80]
        ],
        rgb(C.sand, sun)
      );
    }

    // A water boiler and a solar panel, as on every roof here.
    function drawRoof() {
      const s = narrow() ? 0.55 : 1;
      const on = (points) => points.map(([x, y]) => [40 + x * s, ROOF + y * s]);
      const cap = (x, fill) => {
        const [[cx, cy]] = on([[x, 28]]);
        disc(cx, cy, 8 * s, fill);
      };
      const rect = (x0, y0, x1, y1) =>
        on([
          [x0, y0],
          [x0, y1],
          [x1, y1],
          [x1, y0]
        ]);
      poly(rect(12, 0, 16, 20), INK);
      poly(rect(0, 20, 50, 36), '#efe9df');
      cap(0, '#efe9df');
      cap(50, '#d9d0c2');
      poly(
        on([
          [58, 0],
          [94, 27],
          [97, 24],
          [64, 0]
        ]),
        '#23365f'
      );
    }

    function drawBackWall(sun) {
      const wall = ctx.createLinearGradient(X(0), 0, X(ROOM_WIDTH), 0);
      wall.addColorStop(0, rgb(C.wallFar, sun));
      wall.addColorStop(1, rgb(C.wallNear, sun));
      box(0, CEILING, ROOM_WIDTH, CEILING, wall);
      box(112, 188, 26, 34, rgb(C.frame, sun));
      box(144, 196, 20, 26, rgb(C.frame, sun));
      box(115, 185, 20, 28, rgb(C.picture, sun));
      box(147, 193, 14, 20, rgb(C.picture, sun));
      disc(125, 166, 5, '#ff5a1f');
      poly(
        [
          [147, 173],
          [161, 173],
          [161, 181],
          [154, 187],
          [147, 179]
        ],
        '#2744a8'
      );
    }

    // Sunlight between two heights of the window, down to the wall or floor.
    function beam(low, high, slope) {
      const land = (y) => {
        const atWall = y - ROOM_WIDTH * slope;
        return atWall >= 0 ? [0, atWall] : [ROOM_WIDTH - y / slope, 0];
      };
      const a = land(high);
      const b = land(low);
      const corner = a[1] > 0 && b[1] === 0 && b[0] > 0 ? [[0, 0]] : [];
      return [[ROOM_WIDTH, high], a, ...corner, b, [ROOM_WIDTH, low]];
    }

    // Light through the window: past the screen, onto it, and mirrored off it.
    // Answers whether any light lands on the screen.
    function drawLight(room, pose) {
      const { sun } = room;
      const slope = Math.tan(sun * RAD);
      const shadow = [pose.top, pose.bot].map((p) => p.y + (ROOM_WIDTH - p.x) * slope);
      const shadowHigh = Math.max(...shadow);
      const shadowLow = Math.min(...shadow);
      const [low, high] = WINDOW;
      const power = 0.26 + 0.34 * (1 - smooth(8, 34, sun)) * smooth(0, 4, sun);
      const tint = shade(C.light, sun);
      const inRoom = ctx.createLinearGradient(X(ROOM_WIDTH), 0, X(0), 0);
      inRoom.addColorStop(0, `rgba(${tint},${power + 0.28})`);
      inRoom.addColorStop(1, `rgba(${tint},${power})`);
      const blocked = shadowLow < high && shadowHigh > low;
      if (!blocked) {
        poly(beam(low, high, slope), inRoom);
        return false;
      }
      const from = Math.max(shadowLow, low);
      const to = Math.min(shadowHigh, high);
      if (from - low > 0.5) poly(beam(low, from, slope), inRoom);
      if (high - to > 0.5) poly(beam(to, high, slope), inRoom);
      const onScreen = (y) => {
        const part = clamp((y - shadowLow) / (shadowHigh - shadowLow), 0, 1);
        const up = shadow[0] >= shadow[1] ? part : 1 - part;
        return [lerp(pose.bot.x, pose.top.x, up), lerp(pose.bot.y, pose.top.y, up)];
      };
      const a = onScreen(to);
      const b = onScreen(from);
      poly([[ROOM_WIDTH, to], a, b, [ROOM_WIDTH, from]], inRoom);
      const down = sun + 2 * room.tilt();
      const fall = Math.tan(down * RAD);
      const mirrored = ([x, y]) => {
        if (down >= 88) return [x, 0];
        const length = Math.min(ROOM_WIDTH - x, y / fall);
        return [x + length, y - length * fall];
      };
      const a2 = mirrored(a);
      const b2 = mirrored(b);
      const inEyes = room.sunInEyes();
      const back = ctx.createLinearGradient(X(a[0]), Y(a[1]), X(a2[0]), Y(a2[1]));
      const backTint = inEyes ? '255,74,24' : tint;
      back.addColorStop(0, `rgba(${backTint},${inEyes ? 0.62 : 0.42})`);
      back.addColorStop(1, `rgba(${backTint},.1)`);
      poly([a, a2, b2, b], back);
      return true;
    }

    function drawCouch(sun) {
      box(0, 7, ROOM_WIDTH, 7, rgb(C.floor, sun));
      poly(
        [
          [70, 7],
          [200, 7],
          [196, 10],
          [74, 10]
        ],
        '#2744a8'
      );
      pillow(196, 58, 92, 40, 7, rgb(C.couchDark, sun));
      pillow(262, 104, 28, 90, 9, rgb(C.couch, sun));
      pillow(192, 52, 76, 15, 6, rgb(C.couch, sun));
      poly(
        [
          [204, 14],
          [209, 14],
          [207, 5],
          [203, 5]
        ],
        INK
      );
      poly(
        [
          [277, 14],
          [282, 14],
          [283, 5],
          [279, 5]
        ],
        INK
      );
    }

    function drawViewer() {
      const skin = '#c98962';
      const hair = '#2a1a22';
      line(
        [
          [246, 56],
          [203, 58],
          [192, 14]
        ],
        '#2a2740',
        15
      );
      line(
        [
          [190, 10],
          [180, 10]
        ],
        INK,
        9
      );
      line(
        [
          [250, 60],
          [240, 90]
        ],
        '#f2b233',
        27
      );
      line(
        [
          [239, 88],
          [222, 68],
          [206, 72]
        ],
        '#d99a20',
        9
      );
      disc(203, 73, 4.6, skin);
      line(
        [
          [238, 98],
          [234, 104]
        ],
        skin,
        9
      );
      disc(232, 113, 14.5, hair);
      disc(238, 104, 7, hair);
      disc(226, 108.5, 12, skin);
      poly(
        [
          [216, 109],
          [211, 104.5],
          [217, 102.5]
        ],
        skin
      );
      poly(
        [
          [214, 119],
          [240, 119],
          [232, 127],
          [220, 125]
        ],
        hair
      );
      disc(234, 107, 3, '#b87a53');
      disc(220, 110, 1.7, INK);
    }

    function drawPlant() {
      poly(
        [
          [150, 7],
          [170, 7],
          [173, 28],
          [147, 28]
        ],
        '#ff5a1f'
      );
      const leaves = [
        [-18, 34],
        [-9, 44],
        [2, 50],
        [12, 42],
        [20, 31]
      ];
      leaves.forEach(([dx, dy], i) => {
        ctx.beginPath();
        ctx.moveTo(X(160), Y(26));
        ctx.quadraticCurveTo(X(160 + dx * 0.3), Y(26 + dy * 0.9), X(160 + dx), Y(26 + dy));
        ctx.quadraticCurveTo(X(160 + dx * 0.9), Y(26 + dy * 0.4), X(160), Y(26));
        ctx.fillStyle = i % 2 ? '#1f6b4c' : '#2c8a5f';
        ctx.fill();
      });
    }

    // Everything the section cuts through: walls, slab, roof.
    function drawSection() {
      ctx.fillStyle = INK;
      const edge = wide ? X(-18) : 0;
      ctx.fillRect(edge, Y(ROOF), X(0) - edge, ROOF * k);
      ctx.fillRect(edge, Y(ROOF), X(ROOM_WIDTH + 26) - edge, 14 * k);
      ctx.fillRect(0, Y(0), width, height);
      box(ROOM_WIDTH, WINDOW[0], 12, WINDOW[0], INK);
      box(ROOM_WIDTH, ROOF, 12, ROOF - WINDOW[1], INK);
      ctx.fillStyle = 'rgba(190,225,245,.55)';
      ctx.fillRect(X(ROOM_WIDTH + 5), Y(WINDOW[1]), 2.4 * k, (WINDOW[1] - WINDOW[0]) * k);
      box(ROOM_WIDTH - 4, WINDOW[0], 20, 4, '#f4ede2');
    }

    // The screen on its arm. `along` runs up the screen, `out` towards the room.
    function drawMount(room, pose, lit, pulse) {
      const tilt = room.tilt();
      if (room.fault === 'sensor' && room.oldWant - tilt > 2) {
        const old = R.pose(room.oldWant);
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.setLineDash([6, 5]);
        line(
          [
            [old.bot.x, old.bot.y],
            [old.top.x, old.top.y]
          ],
          '#b3261e',
          4
        );
        ctx.restore();
      }
      box(0, PIVOT.y + 19, 5, 38, '#8d93a8');
      line(
        [
          [4, PIVOT.y - 13],
          [PIVOT.x - 5, PIVOT.y]
        ],
        '#b8340a',
        6
      );
      line(
        [
          [4, PIVOT.y + 6],
          [PIVOT.x - 5, PIVOT.y]
        ],
        '#ff5a1f',
        8
      );
      const at = (along, out) => [
        PIVOT.x + along * pose.sin + pose.normal.x * out,
        PIVOT.y + along * pose.cos + pose.normal.y * out
      ];
      const plate = (half, back, front, fill) =>
        poly([at(-half, back), at(half, back), at(half, front), at(-half, front)], fill);
      plate(16, -5, -1, '#8d93a8');
      plate(HALF_SCREEN, -1, 4, '#12121c');
      line([at(-HALF_SCREEN + 2, 4), at(HALF_SCREEN - 2, 4)], lit ? '#ffe9a8' : '#7fa6ff', 1.4);
      disc(PIVOT.x - 5, PIVOT.y, 7.5, INK);
      disc(PIVOT.x - 5, PIVOT.y, 4, '#ffc02e');
      const sensors = { top: at(HALF_SCREEN + 3, 2), bot: at(-HALF_SCREEN - 3, 0) };
      for (const [[x, y], dead] of [
        [sensors.top, room.topDead],
        [sensors.bot, room.botDead]
      ]) {
        if (pulse > 0 && !dead) {
          ctx.beginPath();
          ctx.arc(X(x), Y(y), (5 + 16 * (1 - pulse)) * k, 0, 7);
          ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        disc(x, y, 5, INK);
        disc(x, y, 3, dead ? '#e5372b' : '#7df0b4');
      }
      return sensors;
    }

    function drawScreenGlow(sun) {
      const x = X(PIVOT.x + 20);
      const y = Y(PIVOT.y);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 90 * k);
      glow.addColorStop(0, `rgba(120,150,255,${0.12 + 0.2 * (1 - smooth(1, 7, sun))})`);
      glow.addColorStop(1, 'rgba(120,150,255,0)');
      box(0, CEILING, ROOM_WIDTH, CEILING, glow);
    }

    function drawAngle(tilt) {
      const arc = () => ctx.arc(X(PIVOT.x), Y(PIVOT.y), 63 * k, -Math.PI / 2, -Math.PI / 2 + tilt * RAD);
      ctx.beginPath();
      ctx.moveTo(X(PIVOT.x), Y(PIVOT.y));
      arc();
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,90,31,.3)';
      ctx.fill();
      ctx.beginPath();
      arc();
      ctx.strokeStyle = '#b8340a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    /** Draws one frame and answers where the labels go, in canvas pixels. */
    function draw(room, pulse = 0) {
      const tilt = room.tilt();
      const pose = R.pose(tilt);
      drawOutside(room.sun);
      drawRoof();
      drawBackWall(room.sun);
      const lit = drawLight(room, pose);
      drawCouch(room.sun);
      drawViewer();
      drawPlant();
      drawSection();
      const { top, bot } = drawMount(room, pose, lit, pulse);
      drawScreenGlow(room.sun);
      const leaning = tilt > 1.5;
      if (leaning) drawAngle(tilt);
      return {
        sun: sunAt(room.sun),
        top: { x: X(top[0]) + 11 * k + 2, y: Y(top[1]) - (leaning ? 10 : 6) * k },
        bot: { x: X(Math.max(bot[0], 18)) + 9 * k + 2, y: Y(bot[1]) + 7 * k },
        angle: { x: X(PIVOT.x + 44 + 12 * Math.sin(tilt * RAD)), y: Y(PIVOT.y - 4) }
      };
    }

    return { resize, draw, sunAt, sunFrom };
  }

  return { createScene, shade };
});
