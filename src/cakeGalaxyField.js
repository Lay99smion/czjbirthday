// Project a rotating disk at a shallow angle. The same orbit fills more pixels
// as a grain approaches the viewer, giving the foreground its faster drift.
const COLORS = ["#a8d7f6", "#dfecff", "#b8aedd", "#f0d39e"];

export function createCakeGalaxyField(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { rotate() {}, destroy() {} };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, groups, motes;
  const glowSprites = COLORS.map(color => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 48;
    const brush = sprite.getContext("2d");
    const halo = brush.createRadialGradient(24, 24, 0, 24, 24, 24);
    halo.addColorStop(0, "#fff9ec");
    halo.addColorStop(.12, color);
    halo.addColorStop(.31, color + "90");
    halo.addColorStop(1, color + "00");
    brush.fillStyle = halo;
    brush.fillRect(0, 0, 48, 48);
    return sprite;
  });
  let previous = null;
  let elapsed = 0;
  let viewAngle = 0;
  let frame = 0;

  function populate() {
    let seed = 1973;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    groups = COLORS.map(() => []);
    const count = Math.min(21000, Math.max(11500, width * height / 36));
    for (let i = 0; i < count; i++) {
      const radius = 0.26 + Math.sqrt(random()) * 2.1;
      const arm = (i % 4) * Math.PI / 2;
      const scatter = (random() + random() - 1) * 0.82;
      const azimuth = i % 3 ? radius * 2.5 + arm + scatter : random() * Math.PI * 2;
      const tone = random();
      groups[tone < 0.41 ? 0 : tone < 0.68 ? 1 : tone < 0.84 ? 2 : 3].push({
        radius, azimuth,
        elevation: (random() + random() - 1) * 0.14,
        size: 0.48 + random() ** 4 * 2.15,
        glint: random() > 0.989,
      });
    }
    motes = Array.from({ length: Math.min(180, Math.max(68, Math.round(width * height / 4100))) }, (_, i) => ({
      x: random(), y: random(), phase: random() * Math.PI * 2,
      size: 2.2 + random() ** 3 * 8,
      speed: 0.3 + random(), tone: i % COLORS.length,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const span = Math.max(width * 0.88, height * 0.55);
    groups.forEach((group, index) => {
      ctx.fillStyle = COLORS[index];
      for (const grain of group) {
        const angle = grain.azimuth + viewAngle + elapsed * (0.032 + 0.075 / (grain.radius + 0.45));
        const depth = 1 / (2.85 - grain.radius * Math.sin(angle));
        const x = width / 2 + Math.cos(angle) * grain.radius * span * depth;
        const y = height * (0.44 + (0.74 + grain.elevation) * depth);
        if (x < -5 || x > width + 5 || y > height + 5) continue;
        const size = Math.min(3.2, grain.size * (0.45 + depth * 1.75));
        ctx.globalAlpha = Math.min(0.95, 0.27 + size * 0.25);
        ctx.fillRect(x, y, size, size);
        if (grain.glint && size > 1.2) {
          const halo = size * 4.2;
          ctx.drawImage(glowSprites[index], x - halo / 2, y - halo / 2, halo, halo);
          ctx.globalAlpha = 0.45;
          ctx.fillRect(x - size, y + size / 3, size * 3, size / 3);
          ctx.fillRect(x + size / 3, y - size, size / 3, size * 3);
        }
      }
    });
    for (const mote of motes) {
      const { size, phase, speed } = mote;
      const drift = Math.sin(elapsed * .12 + phase) * 9 + Math.sin(viewAngle + phase) * size * 2;
      const x = mote.x * width + drift;
      const y = (mote.y * height + elapsed * speed * 2.8) % (height + 22) - 11;
      ctx.globalAlpha = .62 + .26 * Math.sin(phase + elapsed * speed);
      ctx.drawImage(glowSprites[mote.tone], x - size / 2, y - size / 2, size, size);
      if (size > 8.8) {
        ctx.globalAlpha *= .58;
        ctx.fillStyle = COLORS[mote.tone];
        ctx.fillRect(x - size * .47, y - .35, size * .94, .7);
        ctx.fillRect(x - .35, y - size * .55, .7, size * 1.1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    // Cap the dust layer at 30 fps to leave time for the 3D cake.
    if (previous === null || now - previous >= 32) {
      if (previous !== null) elapsed += Math.min(now - previous, 100) / 1000;
      previous = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = null;
    if (!document.hidden && !motion.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    populate();
    draw();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  sync();
  return {
    rotate(angle) {
      viewAngle = angle;
      if (motion.matches) draw();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    },
  };
}
