import React, { useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

export const BB_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/* -------------------------------------------------------------------------- */
/* 1. Top Scroll Progress Indicator                                           */
/* -------------------------------------------------------------------------- */

interface ScrollProgressBarProps {
  tone?: 'light' | 'dark';
}

export function ScrollProgressBar({ tone = 'light' }: ScrollProgressBarProps) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  if (prefersReduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={`fixed top-0 left-0 right-0 h-[2.5px] z-50 origin-left pointer-events-none ${
        tone === 'dark'
          ? 'bg-gradient-to-r from-red-700 via-red-500 to-rose-400 shadow-[0_0_12px_rgba(239,68,68,0.55)]'
          : 'bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] shadow-[0_0_12px_rgba(234,88,12,0.4)]'
      }`}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Smooth Scroll Reveal Entrance                                           */
/* -------------------------------------------------------------------------- */

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  amount?: number;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 22,
  amount = 0.14,
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.55, delay, ease: BB_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Scroll-Linked Parallax Layer                                            */
/* -------------------------------------------------------------------------- */

interface ParallaxLayerProps {
  children: React.ReactNode;
  className?: string;
  offset?: number;
}

export function ParallaxLayer({ children, className = '', offset = 28 }: ParallaxLayerProps) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Staggered Word-by-Word Reveal Heading                                   */
/* -------------------------------------------------------------------------- */

interface RevealHeadingProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  delay?: number;
  highlightLastWords?: number;
  highlightClassName?: string;
}

export function RevealHeading({
  text,
  as = 'h2',
  className = '',
  delay = 0,
  highlightLastWords = 0,
  highlightClassName = 'bb-crimson-text-gradient',
}: RevealHeadingProps) {
  const prefersReduced = useReducedMotion();
  const words = text.split(' ');
  const splitIdx =
    highlightLastWords > 0 ? Math.max(0, words.length - highlightLastWords) : words.length;
  const Tag = as;

  if (prefersReduced) {
    return (
      <Tag className={className}>
        {words.map((word, idx) => (
          <span
            key={`${word}-${idx}`}
            className={`inline-block mr-[0.26em] last:mr-0 ${
              idx >= splitIdx ? highlightClassName : ''
            }`}
          >
            {word}
          </span>
        ))}
      </Tag>
    );
  }

  return (
    <Tag className={className}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden mr-[0.26em] last:mr-0 align-bottom">
          <motion.span
            initial={{ opacity: 0, y: '65%' }}
            whileInView={{ opacity: 1, y: '0%' }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{
              duration: 0.52,
              delay: delay + idx * 0.04,
              ease: BB_EASE,
            }}
            className={`inline-block ${idx >= splitIdx ? highlightClassName : ''}`}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Tactile Magnetic Button (Spring Micro-Physics)                          */
/* -------------------------------------------------------------------------- */

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  strength?: number;
}

export function MagneticButton({
  children,
  className = '',
  strength = 0.22,
  type = 'button',
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const prefersReduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 22 });
  const springY = useSpring(y, { stiffness: 320, damping: 22 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!prefersReduced) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      x.set(dx * strength);
      y.set(dy * strength);
    }
    onMouseMove?.(e);
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    x.set(0);
    y.set(0);
    onMouseLeave?.(e);
  };

  return (
    <motion.button
      type={type}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      whileTap={prefersReduced ? undefined : { scale: 0.97 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`transition-[background-color,border-color,color,box-shadow] duration-150 ${className}`}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Interactive Dot-Matrix Surface with Cursor Spotlight Glow               */
/* -------------------------------------------------------------------------- */

interface DotMatrixSurfaceProps {
  children: React.ReactNode;
  className?: string;
  theme?: 'dark' | 'light';
  accent?: 'crimson' | 'neutral' | 'emerald' | 'purple' | 'teal';
}

export function DotMatrixSurface({
  children,
  className = '',
  theme = 'light',
  accent = 'crimson',
}: DotMatrixSurfaceProps) {
  const prefersReduced = useReducedMotion();
  const [cursor, setCursor] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const isDark = theme === 'dark';

  const glowColor = isDark
    ? accent === 'emerald'
      ? 'rgba(16, 185, 129, 0.16)'
      : accent === 'neutral'
        ? 'rgba(255, 255, 255, 0.08)'
        : 'rgba(220, 38, 38, 0.18)'
    : accent === 'emerald'
      ? 'rgba(21, 128, 61, 0.11)'
      : accent === 'neutral'
        ? 'rgba(234, 88, 12, 0.08)'
        : 'rgba(234, 88, 12, 0.14)';

  const dotPatternColor = isDark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(234, 88, 12, 0.12)';

  return (
    <div
      onMouseMove={(e) => {
        if (prefersReduced) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
      }}
      onMouseLeave={() => setCursor((prev) => ({ ...prev, active: false }))}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{
          backgroundImage: `radial-gradient(${dotPatternColor} 1px, transparent 1px)`,
          backgroundSize: '18px 18px',
        }}
      />
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: cursor.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${cursor.x}px ${cursor.y}px, ${glowColor}, transparent 72%)`,
          }}
        />
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Animated Floating Ambient Backdrop (Both Light Orange & Dark Crimson)   */
/* -------------------------------------------------------------------------- */

interface GlassAmbientBackdropProps {
  theme: 'dark' | 'light';
}

export function GlassAmbientBackdrop({ theme }: GlassAmbientBackdropProps) {
  if (theme === 'dark') {
    return (
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div
          className="bb-ambient-drift-a absolute -top-32 left-1/2 -translate-x-1/2 w-[920px] h-[460px] rounded-full opacity-25 blur-[130px]"
          style={{
            background:
              'radial-gradient(circle, rgba(220,38,38,0.42) 0%, rgba(185,28,28,0.14) 55%, transparent 78%)',
          }}
        />
        <div
          className="bb-ambient-drift-b absolute bottom-[-180px] right-[-120px] w-[520px] h-[520px] rounded-full opacity-15 blur-[120px]"
          style={{
            background:
              'radial-gradient(circle, rgba(244,63,94,0.34) 0%, rgba(127,29,29,0.1) 60%, transparent 80%)',
          }}
        />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
      <div
        className="bb-ambient-drift-a absolute -top-36 left-1/2 -translate-x-1/2 w-[960px] h-[460px] rounded-full opacity-35 blur-[125px]"
        style={{
          background:
            'radial-gradient(circle, rgba(234,88,12,0.22) 0%, rgba(249,115,22,0.12) 48%, transparent 78%)',
        }}
      />
      <div
        className="bb-ambient-drift-b absolute top-[38%] -left-32 w-[480px] h-[480px] rounded-full opacity-30 blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(251,146,60,0.2) 0%, rgba(255,247,237,0.08) 55%, transparent 80%)',
        }}
      />
      <div
        className="bb-ambient-drift-b absolute bottom-[-180px] right-[-100px] w-[540px] h-[540px] rounded-full opacity-25 blur-[125px]"
        style={{
          background:
            'radial-gradient(circle, rgba(234,88,12,0.18) 0%, rgba(253,186,116,0.1) 58%, transparent 80%)',
        }}
      />
    </div>
  );
}
