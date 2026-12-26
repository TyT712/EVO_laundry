import { useEffect, useRef } from 'react';

const GALAXY_SPEED = 1.05; // Xoáy êm dịu hơn một chút cho nền sáng
const DUST_COLORS = ['#0369A1', '#0284C7', '#0EA5E9', '#38BDF8', '#2563EB', '#60A5FA'];
const NEBULA_OFFSETS = [0, 1.57, 3.14, 4.71];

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
  const motionQuery = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)')
    : null;
  let reducedMotion = Boolean(motionQuery?.matches);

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
      const ci = Math.floor(Math.random() * DUST_COLORS.length);

      gDust.push({
        radius,
        angle: baseAngle + swirl + scatter,
        size: 1.1 + Math.random() * (t < 0.25 ? 2.7 : 2),
        speedFactor: 0.42 + (1 - t) * 1.25,
        alpha: 0.35 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        color: DUST_COLORS[ci],
        blob: i % 15 === 0,
      });
    }

    const starTotal = window.innerWidth < 640 ? 60 : 110;
    for (let i = 0; i < starTotal; i++) {
      gStars.push({
        x: Math.random() * gWidth,
        y: Math.random() * gHeight,
        r: 0.7 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.018 + Math.random() * 0.032,
        bright: i % 5 === 0,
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
    if (reducedMotion) {
      drawGalaxyFrame(true);
    }
  }

  function drawGalaxyFrame(isStatic) {
    const mult = GALAXY_SPEED;

    if (!isStatic) {
      gPointer.x += (gPointer.tx - gPointer.x) * 0.05;
      gPointer.y += (gPointer.ty - gPointer.y) * 0.05;
    }

    const cx = gWidth * 0.5 + (isStatic ? 0 : gPointer.x * 36);
    const cy = gHeight * 0.46 + (isStatic ? 0 : gPointer.y * 24);
    const maxR = Math.hypot(gWidth, gHeight) * 0.64;

    // Lớp 1: Nền chuyển sắc xanh băng dịu mắt khớp màu trang EVO Laundry
    const bg = galaxyCtx.createRadialGradient(cx, cy, 10, cx, cy, maxR);
    bg.addColorStop(0, '#c2e7fb');
    bg.addColorStop(0.3, '#d5eefc');
    bg.addColorStop(0.64, '#e6f4fd');
    bg.addColorStop(1, '#f3f8fc');
    galaxyCtx.fillStyle = bg;
    galaxyCtx.fillRect(0, 0, gWidth, gHeight);

    // Lớp 2: Đĩa ngân hà nghiêng nhẹ 0.78
    galaxyCtx.save();
    galaxyCtx.translate(cx, cy);
    galaxyCtx.scale(1, 0.78);

    // 2a. 4 cụm tinh vân xanh nhạt xoay
    NEBULA_OFFSETS.forEach((offset, idx) => {
      const a = gAngle * 0.65 + offset;
      const dist = Math.min(gWidth, gHeight) * (idx % 2 === 0 ? 0.16 : 0.25);
      const bx = Math.cos(a) * dist;
      const by = Math.sin(a) * dist;
      const rad = Math.min(gWidth, gHeight) * 0.36;
      const grad = galaxyCtx.createRadialGradient(bx, by, 4, bx, by, rad);
      grad.addColorStop(
        0,
        idx % 2 === 0 ? 'rgba(14,165,233,0.22)' : 'rgba(3,105,161,0.13)'
      );
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      galaxyCtx.fillStyle = grad;
      galaxyCtx.beginPath();
      galaxyCtx.arc(bx, by, rad, 0, Math.PI * 2);
      galaxyCtx.fill();
    });

    // 2b. Lõi sáng trắng xanh dịu ở trung tâm
    const coreR = Math.min(gWidth, gHeight) * 0.23;
    const core = galaxyCtx.createRadialGradient(0, 0, 2, 0, 0, coreR);
    core.addColorStop(0, 'rgba(255,255,255,0.94)');
    core.addColorStop(0.32, 'rgba(125,211,252,0.44)');
    core.addColorStop(0.65, 'rgba(14,165,233,0.16)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    galaxyCtx.fillStyle = core;
    galaxyCtx.beginPath();
    galaxyCtx.arc(0, 0, coreR, 0, Math.PI * 2);
    galaxyCtx.fill();

    // 2c. 4 nhánh bụi sao xoắn mềm mại
    for (let i = 0; i < gDust.length; i++) {
      const p = gDust[i];
      if (!isStatic) {
        p.angle += 0.0018 * p.speedFactor * mult;
      }
      const px = Math.cos(p.angle) * p.radius;
      const py = Math.sin(p.angle) * p.radius;
      const twinkle = 0.65 + 0.35 * Math.sin(gAngle * 4 + p.phase);

      galaxyCtx.fillStyle = p.color;
      if (p.blob) {
        galaxyCtx.globalAlpha = 0.11 * twinkle;
        galaxyCtx.beginPath();
        galaxyCtx.arc(px, py, p.size * 7, 0, Math.PI * 2);
        galaxyCtx.fill();
      } else {
        galaxyCtx.globalAlpha = p.alpha * 0.62 * twinkle;
        galaxyCtx.beginPath();
        galaxyCtx.arc(px, py, p.size, 0, Math.PI * 2);
        galaxyCtx.fill();
      }
    }
    galaxyCtx.restore();

    // Lớp 3: Sao nền lấp lánh dịu mắt
    for (let i = 0; i < gStars.length; i++) {
      const s = gStars[i];
      if (!isStatic) {
        s.phase += s.speed;
      }
      const a = 0.25 + 0.75 * Math.abs(Math.sin(s.phase));
      if (s.bright) {
        galaxyCtx.globalAlpha = a * 0.72;
        galaxyCtx.fillStyle = '#FFFFFF';
      } else {
        galaxyCtx.globalAlpha = a * 0.38;
        galaxyCtx.fillStyle = '#0284C7';
      }
      galaxyCtx.beginPath();
      galaxyCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      galaxyCtx.fill();
    }

    // Lớp 4: Sao băng xanh biển lướt nhẹ
    if (!isStatic) {
      if (Math.random() < 0.004 * mult && gShooting.length < 2) {
        gShooting.push({
          x: Math.random() * gWidth * 0.75,
          y: Math.random() * gHeight * 0.35,
          vx: 5.2 + Math.random() * 4.2,
          vy: 2.1 + Math.random() * 2.2,
          life: 1,
          len: 70 + Math.random() * 55,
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
        sg.addColorStop(0, `rgba(3,105,161,${ss.life * 0.45})`);
        sg.addColorStop(1, 'rgba(56,189,248,0)');
        galaxyCtx.globalAlpha = 1;
        galaxyCtx.strokeStyle = sg;
        galaxyCtx.lineWidth = 2;
        galaxyCtx.beginPath();
        galaxyCtx.moveTo(ss.x, ss.y);
        galaxyCtx.lineTo(tx, ty);
        galaxyCtx.stroke();
      }
    }

    galaxyCtx.globalAlpha = 1;
    if (!isStatic) {
      gAngle += 0.005 * mult;
    }
  }

  function animateGalaxy() {
    if (disposed || reducedMotion) {
      rafId = null;
      return;
    }

    drawGalaxyFrame(false);
    if (!disposed && !reducedMotion) {
      rafId = requestAnimationFrame(animateGalaxy);
    }
  }

  const onPointerMove = (e) => {
    if (reducedMotion) return;
    gPointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    gPointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };

  const onTouchMove = (e) => {
    if (reducedMotion) return;
    if (e.touches && e.touches[0]) {
      gPointer.tx = (e.touches[0].clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      gPointer.ty = (e.touches[0].clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }
  };

  const onMotionChange = (e) => {
    reducedMotion = Boolean(e.matches);
    if (reducedMotion) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      gShooting.length = 0;
      drawGalaxyFrame(true);
    } else if (!disposed && rafId === null) {
      animateGalaxy();
    }
  };

  resizeGalaxy();
  window.addEventListener('resize', resizeGalaxy);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  if (motionQuery) {
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', onMotionChange);
    } else if (motionQuery.addListener) {
      motionQuery.addListener(onMotionChange);
    }
  }
  if (!reducedMotion) {
    animateGalaxy();
  }

  return () => {
    disposed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resizeGalaxy);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('touchmove', onTouchMove);
    if (motionQuery) {
      if (motionQuery.removeEventListener) {
        motionQuery.removeEventListener('change', onMotionChange);
      } else if (motionQuery.removeListener) {
        motionQuery.removeListener(onMotionChange);
      }
    }
  };
}

export default function GalaxyBackground() {
  const canvasRef = useRef(null);

  useEffect(() => initGalaxy(canvasRef.current), []);

  return (
    <div className="galaxy-bg-layer" aria-hidden="true">
      <canvas id="galaxyCanvas" ref={canvasRef} />
      <div className="cosmos-vignette" />
    </div>
  );
}
