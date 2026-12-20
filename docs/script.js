(() => {
  "use strict";

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const eseg = (p, a, b) => ease(seg(p, a, b));
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mixColor = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 820px)");

  const C = {
    ink: [242, 239, 232],
    muted: [163, 167, 177],
    faint: [107, 112, 124],
    tile: [20, 23, 30],
    card: [27, 31, 39],
    grey: [74, 79, 90],
    amber: [255, 181, 71],
    amberDeep: [255, 138, 61],
    coral: [255, 107, 91],
  };

  /* ------------------------------------------------------------------
     The journey: one canvas scene driven by scroll progress (0 → 1).
     Before: scattered, duplicated, out of date, moved by hand.
     After: aligned around one hub, one record everywhere, people + AI.
     ------------------------------------------------------------------ */
  const story = document.querySelector(".story");
  const stage = story.querySelector(".stage");
  const canvas = story.querySelector(".journey");
  const ctx = canvas.getContext("2d");
  const phase = story.querySelector(".phase");
  const phaseLabel = phase.querySelector(".phase-label");
  const beats = [...story.querySelectorAll(".beat")].map((el, i, all) => ({
    el,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    first: i === 0,
    last: i === all.length - 1,
  }));

  const CX = 500, CY = 310, R = 225;
  const BOUNDS = { x: 80, y: 30, w: 840, h: 660 };

  const SYSTEMS = [
    { name: "Email", icon: "mail", chaos: [210, 140, -12], stale: "Last synced: never" },
    { name: "Spreadsheets", icon: "grid", chaos: [820, 150, 9], stale: "v7_FINAL_final.xlsx" },
    { name: "CRM", icon: "crm", chaos: [860, 520, -8], stale: "Updated 18 days ago" },
    { name: "Accounts", icon: "money", chaos: [420, 620, 6], stale: "Month-end only" },
    { name: "Files", icon: "folder", chaos: [130, 430, 10], stale: "Copy (2) of Copy" },
  ];
  SYSTEMS.forEach((s, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    s.ring = [CX + R * Math.cos(a), CY + R * Math.sin(a)];
    s.sideBefore = s.chaos[0] > 600 ? -1 : 1;
    s.sideAfter = s.ring[0] >= CX ? 1 : -1;
  });

  const NAMES = ["J. Smith", "John Smith", "Jon Smith", "Smith, J", "J Smyth"];

  // Seeded random so the "mess" looks the same on every visit.
  let seed = 7;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const CARDS = Array.from({ length: 15 }, (_, i) => ({
    sys: i % 5,
    j: Math.floor(i / 5),
    chaos: [lerp(150, 850, rand()), lerp(90, 630, rand())],
    rot: lerp(-24, 24, rand()),
    phase: rand() * 10,
  }));

  const PEOPLE = [
    { home: [380, 320], row: [390, 640], route: [0, 1] },
    { home: [640, 290], row: [500, 640], route: [4, 3] },
    { home: [560, 470], row: [610, 640], route: [2, 1] },
  ];
  PEOPLE.forEach((person) => { person.card = 5 + person.route[0]; });

  const BROKEN = [[0, 1], [4, 3], [1, 2]];

  let W = 0, H = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
  let target = 0, prog = 0, running = false, visible = false, startTime = performance.now();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const header = narrow.matches ? 64 : 72;
    const region = narrow.matches
      ? { x0: W * 0.03, x1: W * 0.97, y0: header + 44, y1: H * 0.64 }
      : { x0: W * 0.45, x1: W * 0.975, y0: header + 8, y1: H - 24 };
    const rw = region.x1 - region.x0, rh = region.y1 - region.y0;
    scale = Math.min(rw / BOUNDS.w, rh / BOUNDS.h);
    ox = region.x0 + (rw - BOUNDS.w * scale) / 2 - BOUNDS.x * scale;
    oy = region.y0 + (rh - BOUNDS.h * scale) / 2 - BOUNDS.y * scale;
    draw();
  }

  function storyProgress() {
    const rect = story.getBoundingClientRect();
    const total = story.offsetHeight - window.innerHeight;
    return total > 0 ? clamp(-rect.top / total) : 0;
  }

  // ---------- drawing helpers (virtual 1000 × 700 space) ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawIcon(icon, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (icon === "mail") {
      ctx.roundRect(-13, -9, 26, 18, 3);
      ctx.moveTo(-12, -7); ctx.lineTo(0, 2); ctx.lineTo(12, -7);
      ctx.stroke();
    } else if (icon === "grid") {
      ctx.roundRect(-12, -12, 24, 24, 3);
      ctx.moveTo(-4, -12); ctx.lineTo(-4, 12);
      ctx.moveTo(4, -12); ctx.lineTo(4, 12);
      ctx.moveTo(-12, -4); ctx.lineTo(12, -4);
      ctx.moveTo(-12, 4); ctx.lineTo(12, 4);
      ctx.stroke();
    } else if (icon === "crm") {
      ctx.arc(0, -5, 5.5, 0, Math.PI * 2);
      ctx.moveTo(-10, 12); ctx.arc(0, 12, 10, Math.PI, 0);
      ctx.stroke();
    } else if (icon === "money") {
      ctx.font = "600 26px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("£", 0, 1);
    } else if (icon === "folder") {
      ctx.moveTo(-13, -9); ctx.lineTo(-4, -9); ctx.lineTo(-1, -5); ctx.lineTo(13, -5);
      ctx.lineTo(13, 10); ctx.lineTo(-13, 10); ctx.closePath();
      ctx.stroke();
    }
  }

  function drawBadge(x, y, kind, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    const col = kind === "check" ? C.amber : C.coral;
    ctx.fillStyle = rgba(col, 1);
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0a0b0f";
    ctx.fillStyle = "#0a0b0f";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (kind === "neq") {
      ctx.moveTo(-4, -2); ctx.lineTo(4, -2);
      ctx.moveTo(-4, 2.5); ctx.lineTo(4, 2.5);
      ctx.moveTo(2, -6); ctx.lineTo(-2, 6);
    } else if (kind === "clock") {
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.moveTo(0, -2.5); ctx.lineTo(0, 0.5); ctx.lineTo(2, 1.5);
    } else {
      ctx.moveTo(-4, 0); ctx.lineTo(-1, 3); ctx.lineTo(4, -3);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawCard(x, y, rot, size, alpha, o) {
    if (alpha <= 0.01 || size <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(size, size);
    ctx.globalAlpha *= alpha;
    const w = 80, h = 40;
    roundRect(-w / 2, -h / 2, w, h, 8);
    ctx.fillStyle = rgba(C.card, 1);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = o.synced > 0 ? rgba(mixColor([60, 64, 74], C.amber, o.synced), 1) : "rgba(255,255,255,.1)";
    ctx.stroke();
    if (o.synced > 0) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = rgba(C.amber, 0.12 * o.synced);
      ctx.stroke();
    }
    const avatar = mixColor(C.grey, C.amber, o.synced);
    ctx.fillStyle = rgba(avatar, 1);
    ctx.beginPath();
    ctx.arc(-w / 2 + 13, -3, 6, 0, Math.PI * 2);
    ctx.fill();
    const textCol = mixColor(mixColor(C.muted, C.faint, o.stale), C.ink, o.synced);
    if (o.text && scale > 0.55) {
      ctx.fillStyle = rgba(textCol, 1);
      ctx.font = "600 9.5px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(o.text, -w / 2 + 23, -4);
    } else {
      ctx.fillStyle = rgba(textCol, 0.55);
      roundRect(-w / 2 + 23, -7, 30, 4, 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,.12)";
    roundRect(-w / 2 + 23, 4, 22, 3.5, 2);
    ctx.fill();
    ctx.restore();
    if (o.badge) drawBadge(x + (o.badge === "clock" ? -1 : 1) * (w / 2 - 2) * size, y - (h / 2 - 2) * size, o.badge, o.badgeAlpha);
  }

  function drawSystem(s, x, y, rot, conn, stale) {
    const size = 84;
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.rotate((rot * Math.PI) / 180);
    if (conn > 0) {
      const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 90);
      glow.addColorStop(0, rgba(C.amber, 0.16 * conn));
      glow.addColorStop(1, rgba(C.amber, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(-90, -90, 180, 180);
    }
    roundRect(-size / 2, -size / 2, size, size, 22);
    const fill = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    fill.addColorStop(0, "#1b1e27");
    fill.addColorStop(1, "#12141a");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = conn > 0 ? rgba(mixColor([58, 62, 72], C.amber, conn), 1) : "rgba(255,255,255,.1)";
    ctx.stroke();
    const iconCol = mixColor(mixColor(C.muted, C.faint, stale), C.ink, conn);
    drawIcon(s.icon, rgba(iconCol, 1));
    ctx.restore();
    if (scale > 0.5) {
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = "550 13px Inter, sans-serif";
      ctx.fillStyle = rgba(mixColor(C.muted, C.ink, conn), 1);
      ctx.fillText(s.name, 0, size / 2 + 12);
      if (stale > 0.01) {
        ctx.font = "500 11px Inter, sans-serif";
        ctx.fillStyle = rgba(C.coral, 0.85 * stale);
        ctx.fillText(s.stale, 0, size / 2 + 31);
      }
    }
    ctx.restore();
  }

  function drawPerson(x, y, stress, bright) {
    ctx.save();
    ctx.translate(x, y);
    if (bright > 0) {
      const halo = ctx.createRadialGradient(0, -8, 4, 0, -8, 52);
      halo.addColorStop(0, rgba(C.amber, 0.22 * bright));
      halo.addColorStop(1, rgba(C.amber, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(-56, -64, 112, 112);
    }
    let col = mixColor(C.grey, C.coral, stress * 0.55);
    col = mixColor(col, C.ink, bright);
    ctx.fillStyle = rgba(col, 1);
    ctx.beginPath();
    ctx.arc(0, -24, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-15, 12);
    ctx.lineTo(-15, 2);
    ctx.arc(0, 2, 15, Math.PI, 0);
    ctx.lineTo(15, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHub(x, y, h, time) {
    if (h <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(h, h);
    const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 120);
    glow.addColorStop(0, rgba(C.amber, 0.22));
    glow.addColorStop(1, rgba(C.amber, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-120, -120, 240, 240);
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#15171e";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(C.amber, 0.9);
    ctx.stroke();
    // slow rotating orbit to make the hub feel alive
    ctx.save();
    ctx.rotate(time * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 0.6);
    ctx.strokeStyle = rgba(C.amber, 0.45);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // brand mark
    const g = ctx.createLinearGradient(-13, 13, 13, -13);
    g.addColorStop(0, rgba(C.ink, 1));
    g.addColorStop(1, rgba(C.amber, 1));
    ctx.strokeStyle = g;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(12, -12);
    ctx.stroke();
    ctx.fillStyle = rgba(C.ink, 1);
    ctx.beginPath(); ctx.arc(-12, 12, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(C.amber, 1);
    ctx.beginPath(); ctx.arc(12, -12, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawOrb(x, y, a, time, k) {
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= a;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    glow.addColorStop(0, "rgba(255,246,225,1)");
    glow.addColorStop(0.25, rgba(C.amber, 0.9));
    glow.addColorStop(1, rgba(C.amber, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(time * 1.6 + k);
    ctx.strokeStyle = rgba(C.amber, 0.8);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 0.9);
    ctx.stroke();
    ctx.restore();
  }

  function line(a, b, from, to) {
    ctx.moveTo(lerp(a[0], b[0], from), lerp(a[1], b[1], from));
    ctx.lineTo(lerp(a[0], b[0], to), lerp(a[1], b[1], to));
  }

  // Shorten a segment so it starts/ends at the edge of the shapes it joins.
  function trimmed(a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    return [[a[0] + (dx / d) * ra, a[1] + (dy / d) * ra], [b[0] - (dx / d) * rb, b[1] - (dy / d) * rb]];
  }

  // ---------- the scene ----------
  function draw(now = performance.now()) {
    const p = prog;
    const time = reduceMotion.matches ? 0 : (now - startTime) / 1000;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);

    const gather = eseg(p, 0.12, 0.22);
    const dupBadge = eseg(p, 0.16, 0.22) * (1 - eseg(p, 0.66, 0.72));
    const stale = eseg(p, 0.3, 0.37) * (1 - eseg(p, 0.64, 0.72));
    const carry = eseg(p, 0.43, 0.47) * (1 - eseg(p, 0.55, 0.6));
    const order = eseg(p, 0.57, 0.67);
    const toRow = eseg(p, 0.58, 0.68);
    const hub = eseg(p, 0.64, 0.7);
    const merge = eseg(p, 0.69, 0.78);
    const ringConn = eseg(p, 0.72, 0.79);
    const ai = eseg(p, 0.82, 0.92);
    const bright = eseg(p, 0.86, 0.95);
    const broken = 1 - eseg(p, 0.12, 0.2);

    // systems (positions first, everything else hangs off them)
    const sysPos = SYSTEMS.map((s, i) => {
      const drift = 7 * (1 - order);
      const base = mix(s.chaos, s.ring, order);
      return [base[0] + Math.sin(time * 0.6 + i * 1.7) * drift, base[1] + Math.cos(time * 0.5 + i * 2.3) * drift];
    });
    const conns = SYSTEMS.map((_, i) => eseg(p, 0.66 + i * 0.012, 0.715 + i * 0.012));

    // broken links between systems at the start
    if (broken > 0.01) {
      ctx.save();
      ctx.setLineDash([4, 7]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = rgba(C.faint, 0.6 * broken);
      BROKEN.forEach(([a, b]) => {
        const [s, e] = trimmed(sysPos[a], sysPos[b], 56, 56);
        ctx.beginPath();
        line(s, e, 0, 0.42);
        line(s, e, 0.58, 1);
        ctx.stroke();
        const mid = mix(s, e, 0.5);
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(C.coral, 0.8 * broken);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mid[0] - 5, mid[1] - 5); ctx.lineTo(mid[0] + 5, mid[1] + 5);
        ctx.moveTo(mid[0] + 5, mid[1] - 5); ctx.lineTo(mid[0] - 5, mid[1] + 5);
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore();
    }

    // connections: ring between neighbours, spokes to the hub
    if (ringConn > 0.01) {
      ctx.save();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = rgba(C.amber, 0.28);
      ctx.beginPath();
      SYSTEMS.forEach((_, i) => {
        const [s, e] = trimmed(sysPos[i], sysPos[(i + 1) % 5], 50, 50);
        line(s, e, 0, ringConn);
      });
      ctx.stroke();
      ctx.restore();
    }
    const spokes = SYSTEMS.map((_, i) => trimmed([CX, CY], sysPos[i], 50, 48));
    spokes.forEach(([s, e], i) => {
      const c = conns[i];
      if (c <= 0.01) return;
      ctx.beginPath();
      line(s, e, 0, c);
      ctx.lineCap = "round";
      ctx.lineWidth = 9;
      ctx.strokeStyle = rgba(C.amber, 0.1);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(C.amber, 0.85);
      ctx.stroke();
    });
    // data flowing along the spokes
    if (!reduceMotion.matches) {
      spokes.forEach(([s, e], i) => {
        const full = seg(conns[i], 0.95, 1);
        if (full <= 0) return;
        for (let k = 0; k < 2; k++) {
          const f = (time * 0.32 + i * 0.21 + k * 0.5) % 1;
          const pos = mix(s, e, k ? 1 - f : f);
          const a = full * Math.sin(Math.PI * f);
          const g = ctx.createRadialGradient(pos[0], pos[1], 0, pos[0], pos[1], 9);
          g.addColorStop(0, rgba([255, 240, 210], a));
          g.addColorStop(0.4, rgba(C.amber, 0.7 * a));
          g.addColorStop(1, rgba(C.amber, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pos[0], pos[1], 9, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // AI links from the hub to the helpers
    const orbPos = PEOPLE.map((person, k) => {
      const end = [person.row[0] + 40, person.row[1] - 34];
      const t = eseg(p, 0.82 + k * 0.02, 0.9 + k * 0.02);
      const pos = mix([CX, CY], end, t);
      pos[1] += Math.sin(Math.PI * t) * 40;
      pos[1] += Math.sin(time * 1.3 + k) * 3 * t;
      return { pos, t };
    });
    if (ai > 0.01) {
      ctx.save();
      ctx.setLineDash([3, 7]);
      ctx.lineDashOffset = -time * 18;
      ctx.lineWidth = 1.4;
      orbPos.forEach(({ pos, t }) => {
        if (t <= 0.01) return;
        ctx.strokeStyle = rgba(C.amber, 0.45 * t);
        const [s, e] = trimmed([CX, CY], pos, 52, 14);
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]);
        ctx.lineTo(e[0], e[1]);
        ctx.stroke();
      });
      ctx.restore();
    }

    drawHub(CX, CY, hub, time);
    SYSTEMS.forEach((s, i) => drawSystem(s, sysPos[i][0], sysPos[i][1], s.chaos[2] * (1 - order), conns[i], stale));

    // people
    const personPos = PEOPLE.map((person, k) => {
      const drift = 5 * (1 - order);
      const home = [person.home[0] + Math.sin(time * 0.7 + k * 3) * drift, person.home[1] + Math.cos(time * 0.6 + k) * drift];
      const u = reduceMotion.matches ? 0.5 : (Math.sin(time * 1.3 + k * 2.1) + 1) / 2;
      const a = sysPos[person.route[0]], b = sysPos[person.route[1]];
      const [ra, rb] = trimmed(a, b, 92, 92);
      const onRoute = mix([ra[0], ra[1] + 30], [rb[0], rb[1] + 30], u);
      onRoute[1] -= Math.sin(Math.PI * u) * 40;
      return mix(mix(home, onRoute, carry), person.row, toRow);
    });

    // data cards
    CARDS.forEach((card, i) => {
      const s = SYSTEMS[card.sys];
      const sp = sysPos[card.sys];
      const side = lerp(s.sideBefore, s.sideAfter, order);
      const amp = 12 * (1 - gather) + 3 * (1 - order);
      const chaos = [card.chaos[0] + Math.sin(time * 0.55 + card.phase) * amp, card.chaos[1] + Math.cos(time * 0.45 + card.phase) * amp];
      const stack = [sp[0] + side * (88 + card.j * 10), sp[1] - 18 + card.j * 16];
      let pos = mix(chaos, stack, gather);
      let rot = lerp(card.rot, side * (card.j * 6 - 4), gather) * (1 - merge);
      let size = 1, alpha = 1 - 0.45 * stale;

      const carrier = PEOPLE.findIndex((person) => person.card === i);
      if (carrier >= 0 && carry > 0) {
        pos = mix(pos, [personPos[carrier][0], personPos[carrier][1] - 56], carry);
        rot = lerp(rot, 0, carry);
        size = lerp(1, 0.82, carry);
      }

      let synced = 0;
      if (card.j === 0) {
        pos = mix(pos, [s.ring[0] + s.sideAfter * 92, s.ring[1]], merge);
        synced = merge;
      } else {
        pos = mix(pos, [CX, CY], merge);
        size *= lerp(1, 0.3, merge);
        alpha *= 1 - seg(merge, 0.6, 1);
      }

      const text = card.j === 0 ? (merge > 0.5 ? "John Smith" : NAMES[card.sys]) : null;
      let badge = null, badgeAlpha = 0;
      if (card.j === 0 && merge > 0.6) { badge = "check"; badgeAlpha = seg(merge, 0.6, 1); }
      else if (card.j === 0 && dupBadge > 0) { badge = "neq"; badgeAlpha = dupBadge; }
      else if (card.j === 1 && stale > 0) { badge = "clock"; badgeAlpha = stale; }

      drawCard(pos[0], pos[1], rot, size, alpha, { text, synced, stale, badge, badgeAlpha });
    });

    PEOPLE.forEach((_, k) => drawPerson(personPos[k][0], personPos[k][1], carry, bright));
    orbPos.forEach(({ pos, t }, k) => drawOrb(pos[0], pos[1], t, time, k));
  }

  function updateBeats(p) {
    const fade = 0.022;
    beats.forEach((b) => {
      let o = 1;
      if (!b.first) o = Math.min(o, clamp((p - b.from) / fade));
      if (!b.last) o = Math.min(o, clamp((b.to - p) / fade));
      const dir = p < (b.from + b.to) / 2 ? 1 : -1;
      const shift = (1 - o) * 26 * dir;
      b.el.style.opacity = o.toFixed(3);
      b.el.style.transform = narrow.matches ? `translateY(${shift}px)` : `translateY(calc(-50% + ${shift}px))`;
      b.el.style.visibility = o < 0.01 ? "hidden" : "visible";
    });
    phase.classList.toggle("show", p > 0.1 && p < 0.995);
    const after = p >= 0.66;
    phase.classList.toggle("after", after);
    phaseLabel.textContent = after ? "After" : "Before";
    stage.style.setProperty("--warm", eseg(p, 0.6, 0.78).toFixed(3));
  }

  function frame(now) {
    target = storyProgress();
    const smooth = reduceMotion.matches ? 1 : 0.14;
    prog += (target - prog) * smooth;
    if (Math.abs(target - prog) < 0.0002) prog = target;
    updateBeats(prog);
    draw(now);
    if (visible) requestAnimationFrame(frame);
    else running = false;
  }

  function start() {
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  }).observe(story);

  prog = target = storyProgress();
  resize();
  updateBeats(prog);
  window.addEventListener("resize", resize);
  narrow.addEventListener("change", resize);
  if (document.fonts) document.fonts.ready.then(() => draw());

  /* ------------------------------------------------------------------
     Scroll effects for the rest of the page
     ------------------------------------------------------------------ */
  const header = document.querySelector(".site-header");

  const purpose = document.querySelector(".purpose");
  const purposeText = purpose.querySelector("[data-words]");
  const niche = purpose.querySelector(".purpose-niche");
  const words = purposeText.textContent.trim().split(/\s+/);
  purposeText.innerHTML = "";
  purposeText.setAttribute("aria-label", words.join(" "));
  const wordEls = words.map((word, i) => {
    const span = document.createElement("span");
    span.className = "w";
    span.setAttribute("aria-hidden", "true");
    span.textContent = word;
    purposeText.append(span, i < words.length - 1 ? " " : "");
    return span;
  });

  const path = document.querySelector(".path");
  const steps = [...path.querySelectorAll(".step")];
  const values = [...document.querySelectorAll(".value")];

  function onScroll() {
    header.classList.toggle("scrolled", window.scrollY > 24);

    const pr = purpose.getBoundingClientRect();
    const pp = clamp(-pr.top / Math.max(1, pr.height - window.innerHeight));
    const lit = pp * 1.35 * wordEls.length;
    wordEls.forEach((el, i) => { el.style.opacity = lerp(0.16, 1, clamp(lit - i)).toFixed(3); });
    niche.classList.toggle("in", pp > 0.78);

    const line = window.innerHeight * 0.58;
    const rect = path.getBoundingClientRect();
    path.style.setProperty("--fill", clamp((line - rect.top) / rect.height).toFixed(3));
    steps.forEach((step) => step.classList.toggle("on", step.getBoundingClientRect().top + 30 < line));

    const mid = window.innerHeight / 2;
    let best = null, bestDist = Infinity;
    values.forEach((v) => {
      const r = v.getBoundingClientRect();
      const dist = Math.abs(r.top + r.height / 2 - mid);
      if (r.bottom > 0 && r.top < window.innerHeight && dist < bestDist) { best = v; bestDist = dist; }
    });
    values.forEach((v) => v.classList.toggle("active", v === best && bestDist < window.innerHeight * 0.38));
  }

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  const reveal = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        reveal.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
  document.querySelectorAll("[data-reveal]").forEach((el) => reveal.observe(el));

  document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ------------------------------------------------------------------
     Review form (Formspree)
     ------------------------------------------------------------------ */
  const form = document.getElementById("review-form");
  const confirmation = document.querySelector(".confirmation");
  const errorText = form.querySelector(".form-error");
  const submitButton = form.querySelector("button[type=submit]");
  const spinner = submitButton.querySelector(".spinner");
  const submitLabel = submitButton.querySelector(".label");
  let busy = false;

  const setError = (message) => { errorText.textContent = message; errorText.hidden = !message; };
  const setBusy = (value) => {
    busy = value;
    submitButton.disabled = value;
    spinner.hidden = !value;
    submitLabel.textContent = value ? "Sending…" : "Send request";
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) {
        form.hidden = true;
        confirmation.hidden = false;
        confirmation.setAttribute("tabindex", "-1");
        confirmation.focus();
      } else if (response.status === 422) {
        setError("Check your email address and fill in each required field.");
      } else if (response.status === 429) {
        setError("We’ve received several requests. Please try again in ten minutes.");
      } else {
        setError("We couldn’t send your request. Please try again in a moment.");
      }
    } catch {
      setError("We couldn’t confirm your request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  });
})();
