import { useEffect, useRef } from 'react';

const GALAXY_SPEED = 1.15;
const DARK_COLORS = ['#0EA5E9', '#38BDF8', '#60A5FA', '#2563EB', '#93C5FD', '#BAE6FD'];
const LIGHT_COLORS = ['#0284C7', '#0EA5E9', '#2563EB', '#3B82F6', '#38BDF8', '#60A5FA'];
const NEBULA_OFFSETS = [0, 1.57, 3.14, 4.71];

function isDarkMode() {
  // Mặc định hiển thị Ngân Hà Đêm nếu project chưa có hệ thống toggle .dark
  return (
    document.documentElement.classList.contains('dark') ||
    !document.documentElement.classList.contains('light')
  );
}

function initGalaxy(canvasEl) {
  if (!canvasEl) return () => {};
  const galaxyCtx = canvasEl.getContext('2d');
  if (!galaxyCtx) return () => {};

  let gWidth = 0;
  let gHeight = 0;
  let gAngle = 0;
  const gPointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let gStars = [];
  let gDust = [];
  const gShooting = [];
  let rafId = null;
  let disposed = false;

  function createGalaxyParticles() {
    const maxR = Math.hypot(gWidth, gHeight) * 0.6;
    const armCount = 4;
    gDust = [];
    gStars = [];

    const dustTotal = window.innerWidth < 640 ? 260 : 460;

    for (let i = 0; i < dustTotal; i++) {
      const arm = i % armCount;
      const t = Math.pow(Math.random(), 0.72);
      const radius = 14 + t * maxR;
      const baseAngle = (arm / armCount) * Math.PI * 2;
      const swirl = t * 5.2;
      const scatter = (Math.random() - 0.5) * (0.4 + t * 0.66);
      const ci = Math.floor(Math.random() * DARK_COLORS.length);

      gDust.push({
        radius,
        angle: baseAngle + swirl + scatter,
        size: 1.1 + Math.random() * (t < 0.25 ? 2.8 : 2),
        speedFactor: 0.42 + (1 - t) * 1.25,
        alpha: 0.35 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        darkColor: DARK_COLORS[ci],
        lightColor: LIGHT_COLORS[ci],
        blob: i % 15 === 0,
      });
    }

    const starTotal = window.innerWidth < 640 ? 60 : 110;
    for (let i = 0; i < starTotal; i++) {
      gStars.push({
        x: Math.random() * gWidth,
        y: Math.random() * gHeight,
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.018 + Math.random() * 0.032,
      });
    }
  }

  function resizeGalaxy() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    gWidth = Math.max(320, window.innerWidth || document.documentElement.clientWidth);
    gHeight = Math.max(320, window.innerHeight || document.documentElement.clientHeight);
    canvasEl.width = Math.floor(gWidth * dpr);
    canvasEl.height = Math.floor(gHeight * dpr);
    galaxyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createGalaxyParticles();
  }

  function animateGalaxy() {
    if (disposed) return;

    const isDark = isDarkMode();
    const mult = GALAXY_SPEED;

    gPointer.x += (gPointer.tx - gPointer.x) * 0.05;
    gPointer.y += (gPointer.ty - gPointer.y) * 0.05;

    const cx = gWidth * 0.5 + gPointer.x * 38;
    const cy = gHeight * 0.45 + gPointer.y * 26;
    const maxR = Math.hypot(gWidth, gHeight) * 0.62;

    // Lớp 1: Nền chuyển sắc tỏa tròn
    const bg = galaxyCtx.createRadialGradient(cx, cy, 10, cx, cy, maxR);
    if (isDark) {
      bg.addColorStop(0, '#123b7a');
      bg.addColorStop(0.28, '#0a224e');
      bg.addColorStop(0.62, '#04122c');
      bg.addColorStop(1, '#010614');
    } else {
      bg.addColorStop(0, '#f0f9ff');
      bg.addColorStop(0.35, '#e0f2fe');
      bg.addColorStop(0.7, '#dbeafe');
      bg.addColorStop(1, '#eff6ff');
    }
    galaxyCtx.fillStyle = bg;
    galaxyCtx.fillRect(0, 0, gWidth, gHeight);

    // Lớp 2: Đĩa ngân hà nghiêng 0.78
    galaxyCtx.save();
    galaxyCtx.translate(cx, cy);
    galaxyCtx.scale(1, 0.78);

    // 2a. 4 cụm tinh vân xoay
    NEBULA_OFFSETS.forEach((offset, idx) => {
      const a = gAngle * 0.65 + offset;
      const dist = Math.min(gWidth, gHeight) * (idx % 2 === 0 ? 0.16 : 0.25);
      const bx = Math.cos(a) * dist;
      const by = Math.sin(a) * dist;
      const rad = Math.min(gWidth, gHeight) * 0.36;
      const grad = galaxyCtx.createRadialGradient(bx, by, 4, bx, by, rad);
      const color = isDark
        ? idx % 2 === 0
          ? 'rgba(56,189,248,0.2)'
          : 'rgba(37,99,235,0.2)'
        : idx % 2 === 0
          ? 'rgba(56,189,248,0.22)'
          : 'rgba(59,130,246,0.16)';
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      galaxyCtx.fillStyle = grad;
      galaxyCtx.beginPath();
      galaxyCtx.arc(bx, by, rad, 0, Math.PI * 2);
      galaxyCtx.fill();
    });

    // 2b. Lõi sáng trung tâm
    const coreR = Math.min(gWidth, gHeight) * 0.21;
    const core = galaxyCtx.createRadialGradient(0, 0, 2, 0, 0, coreR);
    if (isDark) {
      core.addColorStop(0, 'rgba(240,249,255,0.52)');
      core.addColorStop(0.28, 'rgba(125,211,252,0.34)');
      core.addColorStop(0.6, 'rgba(37,99,235,0.18)');
      core.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      core.addColorStop(0, 'rgba(255,255,255,0.85)');
      core.addColorStop(0.35, 'rgba(56,189,248,0.28)');
      core.addColorStop(0.7, 'rgba(59,130,246,0.15)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
    }
    galaxyCtx.fillStyle = core;
    galaxyCtx.beginPath();
    galaxyCtx.arc(0, 0, coreR, 0, Math.PI * 2);
    galaxyCtx.fill();

    // 2c. 4 nhánh bụi sao xoắn
    for (let i = 0; i < gDust.length; i++) {
      const p = gDust[i];
      p.angle += 0.0018 * p.speedFactor * mult;
      const px = Math.cos(p.angle) * p.radius;
      const py = Math.sin(p.angle) * p.radius;
      const twinkle = 0.65 + 0.35 * Math.sin(gAngle * 4 + p.phase);

      galaxyCtx.fillStyle = isDark ? p.darkColor : p.lightColor;
      if (p.blob) {
        galaxyCtx.globalAlpha = 0.13 * twinkle;
        galaxyCtx.beginPath();
        galaxyCtx.arc(px, py, p.size * 8, 0, Math.PI * 2);
        galaxyCtx.fill();
      } else {
        galaxyCtx.globalAlpha = (isDark ? p.alpha : p.alpha * 0.56) * twinkle;
        galaxyCtx.beginPath();
        galaxyCtx.arc(px, py, p.size, 0, Math.PI * 2);
        galaxyCtx.fill();
      }
    }
    galaxyCtx.restore();

    // Lớp 3: Sao nền lấp lánh
    for (let i = 0; i < gStars.length; i++) {
      const s = gStars[i];
      s.phase += s.speed;
      const a = 0.25 + 0.75 * Math.abs(Math.sin(s.phase));
      galaxyCtx.globalAlpha = isDark ? a * 0.8 : a * 0.36;
      galaxyCtx.fillStyle = isDark ? '#F0F9FF' : '#0284C7';
      galaxyCtx.beginPath();
      galaxyCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      galaxyCtx.fill();
    }

    // Lớp 4: Sao băng
    if (Math.random() < 0.0045 * mult && gShooting.length < 2) {
      gShooting.push({
        x: Math.random() * gWidth * 0.75,
        y: Math.random() * gHeight * 0.35,
        vx: 5.5 + Math.random() * 4.5,
        vy: 2.2 + Math.random() * 2.4,
        life: 1,
        len: 75 + Math.random() * 60,
      });
    }
    for (let i = gShooting.length - 1; i >= 0; i--) {
      const ss = gShooting[i];
      ss.x += ss.vx;
      ss.y += ss.vy;
      ss.life -= 0.017;
      if (ss.life <= 0) {
        gShooting.splice(i, 1);
        continue;
      }
      const tx = ss.x - ss.vx * (ss.len / 6);
      const ty = ss.y - ss.vy * (ss.len / 6);
      const sg = galaxyCtx.createLinearGradient(ss.x, ss.y, tx, ty);
      sg.addColorStop(
        0,
        isDark ? `rgba(224,242,254,${ss.life})` : `rgba(14,165,233,${ss.life * 0.7})`
      );
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      galaxyCtx.globalAlpha = 1;
      galaxyCtx.strokeStyle = sg;
      galaxyCtx.lineWidth = 2;
      galaxyCtx.beginPath();
      galaxyCtx.moveTo(ss.x, ss.y);
      galaxyCtx.lineTo(tx, ty);
      galaxyCtx.stroke();
    }

    galaxyCtx.globalAlpha = 1;
    gAngle += 0.0052 * mult;
    if (!disposed) {
      rafId = requestAnimationFrame(animateGalaxy);
    }
  }

  const onPointerMove = (e) => {
    gPointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    gPointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };

  const onTouchMove = (e) => {
    if (e.touches && e.touches[0]) {
      gPointer.tx = (e.touches[0].clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      gPointer.ty = (e.touches[0].clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }
  };

  resizeGalaxy();
  window.addEventListener('resize', resizeGalaxy);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  animateGalaxy();

  return () => {
    disposed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resizeGalaxy);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('touchmove', onTouchMove);
  };
}

export default function GalaxyBackground() {
  const canvasRef = useRef(null);

  useEffect(() => initGalaxy(canvasRef.current), []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <canvas
        id="galaxyCanvas"
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
      <div className="cosmos-vignette" style={{ position: 'absolute', inset: 0 }} />
    </div>
  );
}

