import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SplashScreenProps {
  visible: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="norzify-splash"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.06,
            filter: 'blur(14px)',
            transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
          }}
          style={{ backgroundColor: 'var(--bg-base)' }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none"
        >
          {/* Ambient Subtle Grid */}
          <div className="absolute inset-0 mono-grid-bg opacity-45 pointer-events-none" />

          {/* Glowing Bloom Orbs */}
          <motion.div
            animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.55, 0.95, 0.55] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ backgroundColor: 'var(--bloom-a)' }}
            className="absolute w-[460px] h-[460px] rounded-full blur-[120px] pointer-events-none"
          />
          <motion.div
            animate={{ scale: [1.08, 0.9, 1.08], opacity: [0.35, 0.7, 0.35] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            style={{ backgroundColor: 'var(--bloom-b)' }}
            className="absolute w-[340px] h-[340px] rounded-full blur-[110px] translate-x-24 translate-y-16 pointer-events-none"
          />

          {/* Center Brand Lockup */}
          <div className="relative z-10 flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: 10, letterSpacing: '0.26em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.18em' }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
              className="text-4xl sm:text-5xl font-bold uppercase text-white drop-shadow-[0_0_28px_rgba(255,255,255,0.28)]"
            >
              NORZIFY
            </motion.div>

            {/* Equalizer Wave Bars */}
            <div className="flex items-end gap-1.5 h-6 mt-6">
              {[0, 0.14, 0.28, 0.42, 0.2].map((delay, idx) => (
                <motion.span
                  key={idx}
                  animate={{ height: ['25%', '100%', '30%'], opacity: [0.4, 1, 0.4] }}
                  transition={{
                    duration: 0.85,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay
                  }}
                  className="w-[3px] rounded-full bg-white"
                />
              ))}
            </div>

            {/* Sleek Shimmer Loading Bar */}
            <div className="w-44 h-[2px] rounded-full bg-white/15 overflow-hidden mt-7">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '220%' }}
                transition={{ duration: 1.15, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
                className="w-1/2 h-full rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
