import React, { useRef, useState } from 'react';
import { usePlayerStore } from '../store/usePlayerStore';
import { isNoBloomTheme } from '../utils/themeColors';

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  maxTilt?: number;
  glowColor?: string;
  borderGlowColor?: string;
  lift?: number;
  alwaysEnabled?: boolean;
}

/**
 * Reusable 3D Perspective Tilt Card with:
 * - Smooth cursor-tracked 3D rotation
 * - Subtle interior cursor bloom
 * - Crisp 1px illuminated border rim following the cursor!
 * Respects global `settings.enable3dTilt` (unless `alwaysEnabled` is true).
 */
export const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className = '',
  style,
  onClick,
  maxTilt = 12,
  glowColor = 'rgba(255,255,255,0.16)',
  borderGlowColor = 'rgba(255,255,255,0.78)',
  lift = 4,
  alwaysEnabled = false
}) => {
  const enable3dTilt = usePlayerStore((s) => s.settings.enable3dTilt ?? true);
  const gameMode = usePlayerStore((s) => s.settings.gameMode ?? false);
  const isMinimalTheme = usePlayerStore((s) => isNoBloomTheme(s.settings.theme));
  const active = !gameMode && !isMinimalTheme && (alwaysEnabled || enable3dTilt);
  const ref = useRef<HTMLDivElement>(null);
  const baseRectRef = useRef<DOMRect | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  const handleEnter = () => {
    if (!active) return;
    const el = ref.current;
    if (el) baseRectRef.current = el.getBoundingClientRect();
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;
    const rect = baseRectRef.current || el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const isLargePanel = rect.width > 540 && rect.height > 320;
    const effTilt = isLargePanel || maxTilt <= 0 ? 0 : maxTilt;
    setTilt({
      rx: (0.5 - py) * effTilt,
      ry: (px - 0.5) * effTilt * 1.15,
      gx: px * 100,
      gy: py * 100,
      hovered: true
    });
  };

  const handleLeave = () => {
    baseRectRef.current = null;
    if (tilt.hovered) {
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
    }
  };

  const isHovered = active && tilt.hovered;
  const hasDeform = Math.abs(tilt.rx) > 0.001 || Math.abs(tilt.ry) > 0.001;
  const effectiveLift = hasDeform ? lift : 0;

  return (
    <div
      ref={ref}
      data-tilt-card="true"
      onMouseEnter={active ? handleEnter : undefined}
      onMouseMove={active ? handleMove : undefined}
      onMouseLeave={active ? handleLeave : undefined}
      onClick={onClick}
      style={{
        ...style,
        transform:
          isHovered && hasDeform
            ? `perspective(950px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-${effectiveLift}px)`
            : active
              ? 'perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px)'
              : undefined,
        transition: isHovered
          ? 'transform 0.09s ease-out, box-shadow 0.25s ease'
          : active
            ? 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.4s ease'
            : undefined,
        transformStyle: active ? 'preserve-3d' : undefined
      }}
      className={`relative will-change-transform ${className}`}
    >
      {/* Crisp 1px Cursor-Illuminated Border Rim */}
      {active && (
        <div
          aria-hidden="true"
          style={{
            opacity: isHovered ? 1 : 0,
            padding: '1px',
            background: `radial-gradient(circle 220px at ${tilt.gx}% ${tilt.gy}%, ${borderGlowColor}, transparent 72%)`,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
            transition: 'opacity 0.28s ease'
          }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] z-30"
        />
      )}

      {/* Soft Cursor Specular Sheen */}
      {active && (
        <div
          aria-hidden="true"
          style={{
            opacity: isHovered ? 1 : 0,
            background: `radial-gradient(circle 210px at ${tilt.gx}% ${tilt.gy}%, ${glowColor}, transparent 72%)`,
            transition: 'opacity 0.3s ease'
          }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] z-20"
        />
      )}

      {children}
    </div>
  );
};
