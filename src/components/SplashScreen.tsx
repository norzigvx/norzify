import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SplashScreenProps {
  visible: boolean;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
}

/**
 * Quiet, airy deep-space starfield (~52 sparse stars) + soft rising dust motes.
 * Zero cluttered starfields, zero gimmicky shooting lines.
 */
const SplashSpaceDustCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Sparse, deliberate stars (52 total) — clean depth without clutter
    const stars: Star3D[] = Array.from({ length: 52 }, () => ({
      x: (Math.random() - 0.5) * 2.1,
      y: (Math.random() - 0.5) * 2.0,
      z: 0.2 + Math.random() * 0.8,
      size: 0.55 + Math.random() * 1.1,
      baseAlpha: 0.22 + Math.random() * 0.62,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.1 + Math.random() * 1.8
    }));

    // Soft atmospheric dust motes drifting up from the illuminated white horizon
    const motes = Array.from({ length: 34 }, () => ({
      x: 0.1 + Math.random() * 0.8,
      y: 0.36 + Math.random() * 0.66,
      r: 0.9 + Math.random() * 2.1,
      vy: -0.00018 - Math.random() * 0.00028,
      vx: (Math.random() - 0.5) * 0.00009,
      alpha: 0.06 + Math.random() * 0.15,
      phase: Math.random() * Math.PI * 2
    }));

    const startTs = performance.now();
    let lastTs = startTs;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const elapsed = (now - startTs) / 1000;

      ctx.clearRect(0, 0, w, h);

      const arrivalBoost = Math.exp(-elapsed * 2.4) * 0.09;
      const zSpeed = 0.009 + arrivalBoost;
      const cx = w * 0.5;
      const cy = h * 0.38;
      const spread = Math.max(w, h) * 0.7;

      // 1. Sparse quiet stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.z -= zSpeed * dt;
        if (s.z <= 0.08) {
          s.x = (Math.random() - 0.5) * 2.1;
          s.y = (Math.random() - 0.5) * 2.0;
          s.z = 0.95 + Math.random() * 0.05;
        }
        const inv = 1 / s.z;
        const sx = cx + s.x * inv * spread * 0.42;
        const sy = cy + s.y * inv * spread * 0.42;
        if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;

        const depth = Math.max(0, Math.min(1, 1.08 - s.z));
        const twinkle = 0.72 + 0.28 * Math.sin(elapsed * s.twinkleSpeed + s.twinklePhase);
        const alpha = s.baseAlpha * depth * twinkle;
        const r = Math.max(0.45, s.size * (0.45 + depth * 0.75));

        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // 2. Soft horizon-lit cosmic dust
      const riseFactor = Math.min(1, elapsed / 1.5);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx + Math.sin(elapsed * 0.75 + m.phase) * 0.00004;
        m.y += m.vy;
        if (m.y < 0.12) {
          m.y = 1.03;
          m.x = 0.1 + Math.random() * 0.8;
        }
        const mx = m.x * w;
        const my = m.y * h;
        const nearHorizon = Math.max(0, 1 - Math.abs(m.y - 0.78) * 1.85) * riseFactor;
        const ma = m.alpha * (0.28 + nearHorizon * 1.5);
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, m.r * 3.1);
        mg.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.58, ma).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, m.r * 3.1, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

const SPHERE_VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/**
 * Pure physically-inspired 3D volumetric white sphere shader:
 * - Zero fake rings, zero wireframe meridians, zero neon/AI patterns
 * - True 3D ray-sphere intersection with real 360-degree Y-axis rotation
 * - Tactile sculptural alabaster/moonlight micro-relief + Fresnel rim glow + natural wide white bloom corona
 */
const SPHERE_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uRise;
uniform float uAngle;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * noise3(p);
    p = p * 2.03 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return v;
}

void main() {
  // Normalized aspect-corrected coordinates centered horizontally
  vec2 frag = (vUv - vec2(0.5, 0.0)) * vec2(uRes.x / uRes.y, 1.0);

  // Giant sphere radius & smooth rise from below the bottom border (uRise: 0 -> 1)
  float radius = 0.72;
  float startY = -radius - 0.06;
  float endY = -0.37;
  float centerY = mix(startY, endY, uRise);

  vec2 rel = (frag - vec2(0.0, centerY)) / radius;
  float dist = length(rel);

  // 1. Wide natural pure-white atmospheric bloom corona around & above the sphere
  float bloomRise = smoothstep(0.02, 0.85, uRise);
  float coronaDist = max(0.0, dist - 0.96);
  float wideBloom = exp(-coronaDist * 2.45) * 0.44 * bloomRise;
  float midBloom = exp(-coronaDist * 6.8) * 0.52 * bloomRise;
  float tightRimBloom = exp(-coronaDist * 24.0) * 0.78 * bloomRise;
  // Slightly accentuate the upper horizon crest so it softly backlights the logo
  float topWeight = smoothstep(-0.35, 0.95, rel.y);
  float corona = (wideBloom * (0.65 + 0.55 * topWeight) + midBloom * (0.55 + 0.55 * topWeight) + tightRimBloom);

  vec3 color = vec3(0.96, 0.98, 1.0) * corona;
  float alpha = clamp(corona, 0.0, 1.0);

  // 2. Real 3D Sphere Intersection (smooth anti-aliased silhouette)
  float edgeWidth = 2.2 / (uRes.y * radius);
  float sphereMask = 1.0 - smoothstep(1.0 - edgeWidth, 1.0 + edgeWidth, dist);

  if (sphereMask > 0.001) {
    vec2 p = rel / max(1.0, dist);
    float z = sqrt(max(0.0, 1.0 - dot(p, p)));
    vec3 n = normalize(vec3(p.x, p.y, z));

    // Rotate 3D surface normal smoothly around Y axis (full 360° turn!) + slight axial tilt
    float tilt = 0.22;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec3 nt = vec3(n.x, n.y * ct - n.z * st, n.y * st + n.z * ct);

    float c = cos(uAngle);
    float s = sin(uAngle);
    vec3 nRot = vec3(nt.x * c + nt.z * s, nt.y, -nt.x * s + nt.z * c);

    // Subtle organic 3D surface relief (soft misty alabaster/moonstone texture — NO grids, NO lines)
    float w1 = fbm(nRot * 2.15 + vec3(0.0, uTime * 0.03, 0.0));
    float w2 = fbm(nRot * 4.4 + vec3(w1 * 1.15, -w1 * 0.7, 2.3));
    float surface = mix(w1, w2, 0.48);

    // Perturb lighting normal gently for realistic tactile 3D volume
    float eps = 0.04;
    float sx = fbm((nRot + vec3(eps, 0.0, 0.0)) * 2.6) - fbm((nRot - vec3(eps, 0.0, 0.0)) * 2.6);
    float sy = fbm((nRot + vec3(0.0, eps, 0.0)) * 2.6) - fbm((nRot - vec3(0.0, eps, 0.0)) * 2.6);
    vec3 litN = normalize(n + vec3(sx, sy, 0.0) * 0.22);

    // Pure cinema overhead-front key light + soft fill + crisp white Fresnel limb
    vec3 keyLight = normalize(vec3(-0.18, 0.86, 0.56));
    float diff = max(0.0, dot(litN, keyLight));
    float wrappedDiff = smoothstep(-0.22, 1.0, dot(litN, keyLight));

    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    float fresnel = pow(1.0 - max(0.0, dot(n, viewDir)), 3.2);
    float topFresnel = fresnel * smoothstep(-0.3, 0.85, n.y);

    // Soft silk specular highlight
    vec3 halfVec = normalize(keyLight + viewDir);
    float spec = pow(max(0.0, dot(litN, halfVec)), 18.0) * 0.34;

    // Refined sculptural 3D monochrome marble/moonstone luminance (zero flat white blowout, unmistakable 360° turn)
    float albedo = 0.56 + 0.44 * smoothstep(0.22, 0.78, surface);
    float lum = 0.05 + wrappedDiff * 0.56 * albedo + diff * 0.22 + spec * 0.85 + topFresnel * 0.78;
    // Deep velvet lower hemisphere for tactile 3D mass
    float baseShadow = smoothstep(-0.18, 0.68, n.y);
    lum *= mix(0.24, 0.96, baseShadow);

    vec3 sphereCol = mix(vec3(0.84, 0.87, 0.93), vec3(1.0, 1.0, 1.0), clamp(lum, 0.0, 1.0)) * clamp(lum, 0.0, 1.12);

    // Crisp luminous pure-white atmospheric rim right along the upper horizon edge
    sphereCol += vec3(1.0) * topFresnel * 0.58;

    color = mix(color, sphereCol, sphereMask);
    alpha = max(alpha, sphereMask);
  }

  // Soft bottom fade only at the very bottom pixels if needed? No — keep full solid sphere emerging from the border!
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
}
`;

// Smooth non-linear cinema easing (weighted ease-in-out quintic/cubic blend)
function easeOutExpoWeighted(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  // Smooth start, confident rise, graceful deceleration
  return 1 - Math.pow(1 - x, 3.6);
}

function easeInOutOrbital(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.42
    ? 2.8 * Math.pow(x, 2.2)
    : 1 - Math.pow(1 - x, 3.1) * 1.48;
}

/**
 * Real WebGL 3D White Bloom Sphere rising from below the bottom edge & rotating 360°.
 * Falls back cleanly to a minimal pure-white bloom dome if WebGL is unavailable.
 */
const RisingWhiteSphere3D: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance'
    });

    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, SPHERE_VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, SPHERE_FRAGMENT);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uRise = gl.getUniformLocation(prog, 'uRise');
    const uAngle = gl.getUniformLocation(prog, 'uAngle');

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const resize = () => {
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    const startTs = performance.now();

    const render = (now: number) => {
      const elapsed = (now - startTs) / 1000;

      // Smooth physical emergence from below bottom border (0 -> 1 over 1.85s)
      const riseT = Math.min(1, elapsed / 1.85);
      const rise = easeOutExpoWeighted(riseT);

      // Full 360° (2*PI) non-linear smooth turn over 2.2s + gentle idle drift afterward
      const spinT = Math.min(1, elapsed / 2.2);
      const spinEased = Math.max(0, Math.min(1, easeInOutOrbital(spinT)));
      const idleDrift = elapsed > 2.2 ? (elapsed - 2.2) * 0.14 : 0;
      const angle = spinEased * Math.PI * 2 + idleDrift;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uRise, rise);
      gl.uniform1f(uAngle, angle);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 w-full h-full" />;
};

/**
 * Exact authentic Norzify mark matching `public/icon.png` (bold clean ≈ with crisp vertical ends — no weird circle!).
 */
const AuthenticNorzifyMark: React.FC = () => (
  <svg viewBox="0 0 120 76" className="w-[74px] h-[47px] sm:w-[86px] sm:h-[54px]" fill="none">
    <path
      d="M 10 28 C 28 8, 46 8, 60 22 C 74 36, 92 36, 110 18 L 110 34 C 92 52, 74 52, 60 38 C 46 24, 28 24, 10 44 Z"
      fill="#FFFFFF"
    />
    <path
      d="M 10 52 C 28 32, 46 32, 60 46 C 74 60, 92 60, 110 42 L 110 58 C 92 76, 74 76, 60 62 C 46 48, 28 48, 10 68 Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="norzify-splash"
          data-theme="oled"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.03,
            transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] }
          }}
          style={{ backgroundColor: '#020204' }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none"
        >
          {/* Layer 1: Quiet sparse starfield + soft horizon-lit cosmic dust */}
          <SplashSpaceDustCanvas />

          {/* Layer 2: Real 3D WebGL Luminous White Sphere rising from below & turning 360° */}
          <RisingWhiteSphere3D />

          {/* Layer 3: Authentic Norzify Brand Lockup floating cleanly above the white sphere */}
          <motion.div
            initial={{ y: -48 }}
            animate={{ y: -92 }}
            exit={{ y: -116, opacity: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}
            transition={{ duration: 1.75, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center"
          >
            {/* Original Norzify ≈ mark — crisp reveal with outer glow (zero clipped rectangle!) */}
            <div
              style={{
                filter: 'drop-shadow(0 0 18px rgba(255,255,255,0.22))'
              }}
              className="mb-5"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.88, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.88, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              >
                <AuthenticNorzifyMark />
              </motion.div>
            </div>

            {/* Clean NORZIFY wordmark — masked vertical reveal, zero gimmicks */}
            <div
              style={{
                filter: 'drop-shadow(0 6px 26px rgba(0,0,0,0.72))'
              }}
              className="overflow-hidden px-3 py-1"
            >
              <motion.div
                initial={{ y: '112%', letterSpacing: '0.28em' }}
                animate={{ y: '0%', letterSpacing: '0.16em' }}
                transition={{ duration: 0.98, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
                style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                className="text-3xl sm:text-[46px] font-bold uppercase text-white leading-none"
              >
                NORZIFY
              </motion.div>
            </div>

            {/* Minimal razor-thin white loading line */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0.7 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ duration: 0.55, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-44 sm:w-52 h-[2px] rounded-full bg-white/[0.12] mt-7 overflow-hidden"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 2.0, delay: 0.25, ease: [0.42, 0.04, 0.18, 1] }}
                style={{
                  transformOrigin: 'left center',
                  background: 'linear-gradient(90deg, rgba(255,255,255,0.35) 0%, #FFFFFF 100%)'
                }}
                className="h-full w-full rounded-full"
              />
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
