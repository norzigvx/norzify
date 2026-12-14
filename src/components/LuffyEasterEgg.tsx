import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import luffyImg from '../assets/easter/luffy.png';

const STEAM_PUFFS = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  left: 18 + ((i * 19) % 64),
  bottom: 24 + ((i * 23) % 48),
  size: 26 + ((i * 13) % 34),
  delay: 0.45 + (i % 7) * 0.32,
  driftX: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 7),
  duration: 1.5 + (i % 3) * 0.35
}));

export const LuffyEasterEgg: React.FC = () => {
  const [runId, setRunId] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let hideTimer: number | null = null;
    const onTrigger = () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      setRunId((n) => n + 1);
      setVisible(true);
      hideTimer = window.setTimeout(() => {
        setVisible(false);
      }, 4200);
    };
    window.addEventListener('norzify:easter-luffy', onTrigger);
    return () => {
      window.removeEventListener('norzify:easter-luffy', onTrigger);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <div
          key={runId}
          aria-hidden="true"
          className="fixed left-3 bottom-24 z-[85] pointer-events-none select-none w-[290px] h-[340px] flex items-end justify-start overflow-visible"
        >
          {/* Manga Speed-Lines Burst Behind Luffy */}
          <motion.svg
            viewBox="0 0 320 320"
            initial={{ opacity: 0, scale: 0.5, rotate: -14 }}
            animate={{ opacity: [0, 0.85, 0.35, 0], scale: [0.5, 1.15, 1.25, 1.4], rotate: [-14, 0, 4, 10] }}
            transition={{ duration: 1.35, times: [0, 0.25, 0.65, 1], ease: 'easeOut' }}
            className="absolute -left-6 bottom-6 w-[310px] h-[310px] overflow-visible"
          >
            {[
              'M 155 145 L 15 55',
              'M 155 145 L 5 110',
              'M 155 145 L 10 185',
              'M 155 145 L 55 260',
              'M 155 145 L 130 295',
              'M 155 145 L 235 280',
              'M 155 145 L 305 220',
              'M 155 145 L 312 135',
              'M 155 145 L 285 55',
              'M 155 145 L 210 12',
              'M 155 145 L 110 10'
            ].map((d, idx) => (
              <path
                key={idx}
                d={d}
                stroke={idx % 2 === 0 ? 'rgba(255, 72, 92, 0.85)' : 'rgba(255, 255, 255, 0.72)'}
                strokeWidth={idx % 3 === 0 ? 3 : 1.6}
                strokeLinecap="round"
                fill="none"
              />
            ))}
          </motion.svg>

          {/* Gear 2 Red-Pink Aura Glow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: [0, 0.85, 0.55, 0.65, 0], scale: [0.4, 1.1, 1.0, 1.08, 0.7] }}
            transition={{ duration: 4.1, times: [0, 0.14, 0.45, 0.82, 1] }}
            style={{
              background:
                'radial-gradient(circle at 48% 54%, rgba(255, 64, 96, 0.52) 0%, rgba(244, 63, 94, 0.22) 45%, transparent 72%)'
            }}
            className="absolute inset-0 blur-2xl"
          />

          {/* Conqueror's Haki Shockwave Rings from Punch Fist */}
          {[0, 0.14].map((delay, i) => (
            <motion.div
              key={`ring-${i}`}
              initial={{ opacity: 0, scale: 0.15 }}
              animate={{ opacity: [0, 0.95, 0], scale: [0.15, 1.55 + i * 0.35, 2.2 + i * 0.4] }}
              transition={{ duration: 0.78, delay: 0.32 + delay, ease: [0.16, 1, 0.3, 1] }}
              style={{
                borderColor: i === 0 ? 'rgba(255, 70, 95, 0.95)' : 'rgba(255, 255, 255, 0.82)',
                boxShadow:
                  i === 0
                    ? '0 0 26px rgba(244, 63, 94, 0.85), inset 0 0 18px rgba(15, 0, 5, 0.9)'
                    : '0 0 18px rgba(255,255,255,0.6)'
              }}
              className="absolute left-[132px] top-[98px] w-24 h-24 -ml-12 -mt-12 rounded-full border-[3px]"
            />
          ))}

          {/* Jagged Red-Black Haki Lightning Bolts */}
          <motion.svg
            viewBox="0 0 280 300"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.2, 1, 0.4, 0] }}
            transition={{ duration: 1.5, delay: 0.28, times: [0, 0.15, 0.32, 0.5, 0.75, 1] }}
            className="absolute inset-0 w-full h-full overflow-visible z-30"
          >
            <path
              d="M 145 102 L 178 72 L 166 96 L 214 58 L 192 92 L 245 78"
              stroke="#111115"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 145 102 L 178 72 L 166 96 L 214 58 L 192 92 L 245 78"
              stroke="#ff3b5c"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 122 118 L 78 90 L 92 116 L 44 102 L 68 134 L 28 146"
              stroke="#111115"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 122 118 L 78 90 L 92 116 L 44 102 L 68 134 L 28 146"
              stroke="#ff3b5c"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </motion.svg>

          {/* Rising Gear 2 Steam Clouds */}
          {STEAM_PUFFS.map((p) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 0, x: 0, scale: 0.4 }}
              animate={{
                opacity: [0, 0.52, 0.32, 0],
                y: [0, -55, -115, -165],
                x: [0, p.driftX * 0.5, p.driftX, p.driftX * 1.25],
                scale: [0.4, 1.05, 1.45, 1.8]
              }}
              transition={{
                duration: p.duration,
                delay: p.delay,
                repeat: 1,
                ease: 'easeOut'
              }}
              style={{
                left: `${p.left}%`,
                bottom: `${p.bottom}%`,
                width: p.size,
                height: p.size,
                background:
                  'radial-gradient(circle, rgba(255, 228, 235, 0.78) 0%, rgba(255, 182, 198, 0.35) 55%, transparent 78%)'
              }}
              className="absolute rounded-full blur-[6px] z-20"
            />
          ))}

          {/* Manga Impact Stamp «ドン!!» (DON!!) */}
          <motion.div
            initial={{ opacity: 0, scale: 2.1, rotate: -18, x: 20 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [2.1, 0.94, 1.04, 0.9],
              rotate: [-18, -9, -11, -14],
              x: [20, 0, 0, -10]
            }}
            transition={{ duration: 1.65, delay: 0.34, times: [0, 0.16, 0.72, 1], ease: [0.16, 1, 0.3, 1] }}
            style={{
              textShadow: '0 4px 0 #140409, 0 0 24px rgba(255, 59, 92, 0.9)',
              WebkitTextStroke: '1.5px #140409'
            }}
            className="absolute right-2 top-3 z-40 font-black italic text-3xl tracking-tighter text-white"
          >
            ドン!!
          </motion.div>

          {/* Animated Character Rig: Rubber Dash-In -> Jet Pistol Lunge -> Breathing Stance -> Soru Vanish */}
          <motion.div
            initial={{ x: -240, y: 26, scaleX: 1.38, scaleY: 0.82, skewX: -18, opacity: 0 }}
            animate={{
              x: [-240, 16, 32, 8, 8, 12, 8, -260],
              y: [26, -10, -18, 0, -7, 0, -5, 18],
              scaleX: [1.38, 0.9, 1.14, 1.0, 1.02, 0.99, 1.04, 1.36],
              scaleY: [0.82, 1.08, 0.95, 1.0, 1.03, 0.98, 0.95, 0.84],
              skewX: [-18, 5, 7, 0, -1.5, 1, -4, 18],
              rotate: [-8, 3, 5, 0, -1.2, 1.2, -2, -10],
              opacity: [0, 1, 1, 1, 1, 1, 1, 0]
            }}
            transition={{
              duration: 4.1,
              times: [0, 0.1, 0.17, 0.28, 0.5, 0.7, 0.86, 1],
              ease: [0.22, 1, 0.36, 1]
            }}
            className="relative z-10 w-[215px] h-[315px] flex items-end justify-center origin-bottom-left"
          >
            <img
              src={luffyImg}
              alt="Luffy"
              style={{
                filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.75)) drop-shadow(0 0 18px rgba(255, 64, 96, 0.38))'
              }}
              className="w-full h-full object-contain block"
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
