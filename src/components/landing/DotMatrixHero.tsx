import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronRight,
  Compass,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { AgnesMascot } from '../agnes';
import { BB_EASE } from '../ui/MotionPrimitives';
import { useTheme } from '../../hooks/useTheme';

export interface DotMatrixFeatureItem {
  label: string;
  targetSectionId: string;
  simulated?: boolean;
}

export interface DotMatrixFeatureGroup {
  id: 'workforce' | 'attendance' | 'payments' | 'operations' | 'intelligence';
  index: string;
  title: string;
  subtitle: string;
  accentHex: string;
  targetSectionId: string;
  features: DotMatrixFeatureItem[];
}

export const DOT_MATRIX_FEATURE_GROUPS: DotMatrixFeatureGroup[] = [
  {
    id: 'workforce',
    index: '01',
    title: 'WORKFORCE MANAGEMENT',
    subtitle: 'Role-scoped profiles, contractor assignments, and site rosters.',
    accentHex: '#ef4444',
    targetSectionId: 'roles',
    features: [
      { label: 'Worker Management', targetSectionId: 'roles' },
      { label: 'Labour Management', targetSectionId: 'roles' },
      { label: 'Builder Management', targetSectionId: 'roles' },
      { label: 'Contractor Management', targetSectionId: 'roles' },
      { label: 'Workforce Allocation', targetSectionId: 'ecosystem' },
      { label: 'Site Management', targetSectionId: 'capabilities' },
    ],
  },
  {
    id: 'attendance',
    index: '02',
    title: 'ATTENDANCE',
    subtitle: 'Shift-bound 6-digit SMS OTP locking with simulated GPS & face demo flows.',
    accentHex: '#f87171',
    targetSectionId: 'capabilities',
    features: [
      { label: 'Digital Attendance', targetSectionId: 'capabilities' },
      { label: 'GPS-Based Attendance', targetSectionId: 'capabilities', simulated: true },
      { label: 'Attendance Tracking', targetSectionId: 'capabilities' },
      { label: 'Worker Verification', targetSectionId: 'capabilities' },
      { label: 'Attendance Reports', targetSectionId: 'live-simulation' },
    ],
  },
  {
    id: 'payments',
    index: '03',
    title: 'WAGES AND PAYMENTS',
    subtitle: 'Worker handover codes, 2-hour payer decision windows, and immutable ledgers.',
    accentHex: '#dc2626',
    targetSectionId: 'cash-experience',
    features: [
      { label: 'Wage Management', targetSectionId: 'cash-experience' },
      { label: 'Cash Payment Verification', targetSectionId: 'cash-experience' },
      { label: 'Worker-Generated Six-Digit Code', targetSectionId: 'cash-experience' },
      { label: 'Two-Hour Payment Decision Window', targetSectionId: 'cash-experience' },
      { label: 'Digital Payments', targetSectionId: 'capabilities' },
      { label: 'Payment History', targetSectionId: 'live-simulation' },
      { label: 'Digital Receipts', targetSectionId: 'capabilities' },
    ],
  },
  {
    id: 'operations',
    index: '04',
    title: 'OPERATIONS',
    subtitle: 'Unified alerts, pending confirmation queues, and site-level analytics.',
    accentHex: '#fb923c',
    targetSectionId: 'live-simulation',
    features: [
      { label: 'Operations Overview', targetSectionId: 'live-simulation' },
      { label: 'Site Monitoring', targetSectionId: 'live-simulation' },
      { label: 'Notifications and Alerts', targetSectionId: 'live-simulation' },
      { label: 'Pending Confirmations', targetSectionId: 'live-simulation' },
      { label: 'Workforce Analytics', targetSectionId: 'impact' },
    ],
  },
  {
    id: 'intelligence',
    index: '05',
    title: 'INTELLIGENCE',
    subtitle: 'Agnes AI worksite companion for contextual guidance and neutral discrepancy checks.',
    accentHex: '#f43f5e',
    targetSectionId: 'meet-agnes',
    features: [
      { label: 'Agnes AI Assistant', targetSectionId: 'meet-agnes' },
      { label: 'Guided Platform Assistance', targetSectionId: 'meet-agnes' },
      { label: 'Interactive Demonstrations', targetSectionId: 'live-simulation', simulated: true },
    ],
  },
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  size: number;
  isAccent: boolean;
  phase: number;
}

interface TargetPoint {
  x: number;
  y: number;
  isAccent: boolean;
}

/**
 * Generates geometric dot-matrix target coordinates (normalized 0..1) for each formation.
 * Pure procedural math + offscreen canvas text sampling — zero external assets.
 */
function sampleFormationTargets(
  groupId: DotMatrixFeatureGroup['id'],
  count: number,
  width: number,
  height: number,
): TargetPoint[] {
  const points: TargetPoint[] = [];
  const cx = width * 0.54;
  const cy = height * 0.48;
  const scale = Math.min(width * 0.36, height * 0.38);

  // 1. Sample crisp dot-matrix title glyph mask on an offscreen canvas
  const off = document.createElement('canvas');
  const ow = 320;
  const oh = 120;
  off.width = ow;
  off.height = oh;
  const octx = off.getContext('2d');
  const wordMap: Record<DotMatrixFeatureGroup['id'], [string, string]> = {
    workforce: ['BHRITAK BANDHU', 'WORKFORCE'],
    attendance: ['VERIFIED SHIFT', 'ATTENDANCE'],
    payments: ['6-DIGIT CODE', '2H WINDOW'],
    operations: ['LIVE LEDGER', 'OPERATIONS'],
    intelligence: ['MEET AGNES', 'INTELLIGENCE'],
  };
  const [line1, line2] = wordMap[groupId];

  const textPoints: TargetPoint[] = [];
  if (octx) {
    octx.clearRect(0, 0, ow, oh);
    octx.fillStyle = '#ffffff';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.font = '800 22px "Bricolage Grotesque", system-ui, sans-serif';
    octx.fillText(line1, ow / 2, 34);
    octx.font = '800 32px "Bricolage Grotesque", system-ui, sans-serif';
    octx.fillText(line2, ow / 2, 78);

    const img = octx.getImageData(0, 0, ow, oh).data;
    const step = 4;
    for (let y = 0; y < oh; y += step) {
      for (let x = 0; x < ow; x += step) {
        const alpha = img[(y * ow + x) * 4 + 3];
        if (alpha > 130) {
          const nx = cx + ((x / ow) - 0.5) * Math.min(width * 0.62, 620);
          const ny = cy + ((y / oh) - 0.5) * Math.min(height * 0.28, 210) - scale * 0.08;
          textPoints.push({ x: nx, y: ny, isAccent: y > 54 });
        }
      }
    }
  }

  // Reserve ~55% of particles for dot-matrix typography, ~45% for domain geometric sculpture
  const textBudget = Math.min(textPoints.length, Math.floor(count * 0.54));
  const textStride = textPoints.length > 0 ? Math.max(1, textPoints.length / Math.max(1, textBudget)) : 1;
  for (let i = 0; i < textBudget; i += 1) {
    const idx = Math.min(textPoints.length - 1, Math.floor(i * textStride));
    points.push(textPoints[idx]);
  }

  const remaining = count - points.length;

  for (let i = 0; i < remaining; i += 1) {
    const t = i / Math.max(1, remaining);
    const angle = t * Math.PI * 2;
    let x = cx;
    let y = cy;
    let isAccent = i % 5 === 0;

    if (groupId === 'workforce') {
      // 4 interconnected role constellations orbiting a central hub
      const cluster = i % 4;
      const clusterAngle = (cluster * Math.PI) / 2 + Math.PI / 4;
      const hubR = scale * 0.96;
      const hcx = cx + Math.cos(clusterAngle) * hubR * 1.15;
      const hcy = cy + Math.sin(clusterAngle) * hubR * 0.65;
      const ringR = scale * (0.14 + (i % 7) * 0.032);
      const localA = (i * 0.37) % (Math.PI * 2);
      x = hcx + Math.cos(localA) * ringR;
      y = hcy + Math.sin(localA) * ringR;
      isAccent = cluster === 0 || cluster === 2;
    } else if (groupId === 'attendance') {
      // Concentric geofence verification rings + coordinate crosshairs
      const ringIdx = i % 3;
      const r = scale * (0.68 + ringIdx * 0.22);
      x = cx + Math.cos(angle * (ringIdx + 1)) * r * 1.25;
      y = cy + Math.sin(angle * (ringIdx + 1)) * r * 0.78;
      isAccent = ringIdx === 1;
    } else if (groupId === 'payments') {
      // 2-hour temporal arc + 6-digit matrix pillars
      if (i % 3 === 0) {
        const col = i % 6;
        const row = Math.floor(i / 18) % 6;
        x = cx + (col - 2.5) * (scale * 0.34);
        y = cy + scale * 0.56 + (row - 2.5) * 12;
        isAccent = true;
      } else {
        const arcAngle = -Math.PI * 0.85 + t * Math.PI * 1.7;
        const r = scale * 1.05;
        x = cx + Math.cos(arcAngle) * r * 1.2;
        y = cy + Math.sin(arcAngle) * r * 0.82;
        isAccent = t < 0.32;
      }
    } else if (groupId === 'operations') {
      // Architectural isometric matrix grid wave
      const cols = 28;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const nx = (col / (cols - 1) - 0.5) * scale * 2.7;
      const ny = (row / Math.max(1, Math.ceil(remaining / cols)) - 0.5) * scale * 1.65;
      const wave = Math.sin(col * 0.35 + row * 0.4) * 18;
      x = cx + nx;
      y = cy + ny + wave;
      isAccent = (col + row) % 6 === 0;
    } else {
      // Intelligence: Agnes visor contour + orbital neural halo
      if (i % 2 === 0) {
        const r = scale * (0.85 + Math.sin(angle * 4) * 0.08);
        x = cx + Math.cos(angle) * r * 1.22;
        y = cy + Math.sin(angle) * r * 0.76;
        isAccent = i % 4 === 0;
      } else {
        const innerR = scale * 0.52;
        x = cx + Math.cos(angle * 2) * innerR * 1.3;
        y = cy + Math.sin(angle * 2) * innerR * 0.58;
        isAccent = true;
      }
    }

    points.push({ x, y, isAccent });
  }

  return points;
}

interface DotMatrixHeroProps {
  onGetStarted: () => void;
  onPhoneOtp: () => void;
  onJumpToSection: (sectionId: string) => void;
  onOpenAgnesTour: (contextTopic?: string) => void;
  onReplayIntro: () => void;
  signingIn?: boolean;
}

export function DotMatrixHero({
  onGetStarted,
  onPhoneOtp,
  onJumpToSection,
  onOpenAgnesTour,
  onReplayIntro,
  signingIn = false,
}: DotMatrixHeroProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const { theme, isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hoveredFeature, setHoveredFeature] = useState<string | null>(null);
  const [revealStep, setRevealStep] = useState(0);

  const activeGroup = DOT_MATRIX_FEATURE_GROUPS[activeIndex] ?? DOT_MATRIX_FEATURE_GROUPS[0];

  const activeGroupRef = useRef(activeGroup);
  activeGroupRef.current = activeGroup;

  const hoveredFeatureRef = useRef<string | null>(null);
  hoveredFeatureRef.current = hoveredFeature;

  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // Progressive feature label reveal cadence whenever active group changes
  useEffect(() => {
    if (prefersReduced) {
      setRevealStep(activeGroup.features.length);
      return;
    }
    setRevealStep(1);
    const interval = window.setInterval(() => {
      setRevealStep((prev) => {
        if (prev >= activeGroup.features.length) {
          window.clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 115);
    return () => window.clearInterval(interval);
  }, [activeGroup.id, activeGroup.features.length, prefersReduced]);

  // Smooth auto-cycle through all 5 ecosystem feature groups
  useEffect(() => {
    if (!autoPlay || prefersReduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % DOT_MATRIX_FEATURE_GROUPS.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [autoPlay, prefersReduced]);

  // Canvas dot-matrix particle engine
  const particlesRef = useRef<Particle[]>([]);
  const retargetRef = useRef<(groupId: DotMatrixFeatureGroup['id']) => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || 1280;
    let height = container.clientHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const isNarrow = width < 768;
    const particleCount = isNarrow ? 720 : 1480;

    const resize = () => {
      width = container.clientWidth || 1280;
      height = container.clientHeight || 720;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      applyTargets(activeGroupRef.current.id);
    };

    const applyTargets = (groupId: DotMatrixFeatureGroup['id']) => {
      const targets = sampleFormationTargets(groupId, particleCount, width, height);
      if (particlesRef.current.length !== particleCount) {
        particlesRef.current = targets.map((pt, i) => ({
          x: prefersReduced ? pt.x : width * 0.5 + (Math.random() - 0.5) * width * 0.9,
          y: prefersReduced ? pt.y : height * 0.5 + (Math.random() - 0.5) * height * 0.85,
          vx: 0,
          vy: 0,
          tx: pt.x,
          ty: pt.y,
          size: pt.isAccent ? 2.15 : 1.5,
          isAccent: pt.isAccent,
          phase: (i * 0.13) % (Math.PI * 2),
        }));
      } else {
        for (let i = 0; i < particleCount; i += 1) {
          const p = particlesRef.current[i];
          const pt = targets[i % targets.length];
          p.tx = pt.x;
          p.ty = pt.y;
          p.isAccent = pt.isAccent;
          p.size = pt.isAccent ? 2.15 : 1.5;
          if (prefersReduced) {
            p.x = pt.x;
            p.y = pt.y;
          }
        }
      }
    };

    retargetRef.current = applyTargets;
    resize();

    let rafId = 0;
    let time = 0;

    const drawFrame = () => {
      time += 0.016;
      ctx.clearRect(0, 0, width, height);

      // Subtle architectural dot-grid background matrix
      const dark = isDarkRef.current;
      const gridGap = 36;
      ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.032)' : 'rgba(234, 88, 12, 0.11)';
      for (let gx = 18; gx < width; gx += gridGap) {
        for (let gy = 18; gy < height; gy += gridGap) {
          ctx.fillRect(gx, gy, 1.3, 1.3);
        }
      }

      const ptr = pointerRef.current;
      const lightGroupHexMap: Record<DotMatrixFeatureGroup['id'], string> = {
        workforce: '#ea580c',
        attendance: '#f97316',
        payments: '#c2410c',
        operations: '#ea580c',
        intelligence: '#fb923c',
      };
      const accentHex = dark
        ? activeGroupRef.current.accentHex
        : lightGroupHexMap[activeGroupRef.current.id];
      const lightSecondaryPalette = [
        'rgba(234, 88, 12, 0.46)',
        'rgba(249, 115, 22, 0.42)',
        'rgba(251, 146, 60, 0.44)',
        'rgba(194, 65, 12, 0.36)',
        'rgba(120, 113, 108, 0.34)',
      ];
      const boost = hoveredFeatureRef.current ? 1.35 : 1;
      const particles = particlesRef.current;

      // Update physics & render particles
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!prefersReduced) {
          const driftX = Math.sin(time * 0.9 + p.phase) * 1.4;
          const driftY = Math.cos(time * 0.75 + p.phase) * 1.4;
          const dx = p.tx + driftX - p.x;
          const dy = p.ty + driftY - p.y;
          p.vx = (p.vx + dx * 0.065) * 0.78;
          p.vy = (p.vy + dy * 0.065) * 0.78;

          if (ptr.active) {
            const mdx = p.x - ptr.x;
            const mdy = p.y - ptr.y;
            const distSq = mdx * mdx + mdy * mdy;
            const radius = 128;
            if (distSq > 1 && distSq < radius * radius) {
              const dist = Math.sqrt(distSq);
              const force = ((radius - dist) / radius) * 3.4 * boost;
              p.vx += (mdx / dist) * force;
              p.vy += (mdy / dist) * force;
            }
          }

          p.x += p.vx;
          p.y += p.vy;
        }

        const alpha = p.isAccent ? (dark ? 0.92 : 0.88) : dark ? 0.42 : 0.52;
        ctx.fillStyle = p.isAccent
          ? accentHex
          : dark
            ? `rgba(228, 228, 236, ${alpha})`
            : lightSecondaryPalette[i % lightSecondaryPalette.length];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw crisp structural relationship lines between sampled accent particles
      ctx.lineWidth = 0.8;
      const lineStep = isNarrow ? 18 : 14;
      for (let i = 0; i < particles.length; i += lineStep) {
        const a = particles[i];
        if (!a.isAccent) continue;
        for (let j = i + lineStep; j < Math.min(particles.length, i + lineStep * 14); j += lineStep) {
          const b = particles[j];
          if (!b.isAccent) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 8600) {
            const opacity = (1 - Math.sqrt(d2) / 93) * (dark ? 0.24 : 0.22) * boost;
            ctx.strokeStyle = dark
              ? `rgba(239, 68, 68, ${opacity.toFixed(3)})`
              : `rgba(234, 88, 12, ${opacity.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    window.addEventListener('resize', resize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReduced, isDark]);

  // Retarget particles smoothly when active feature group switches
  useEffect(() => {
    retargetRef.current(activeGroup.id);
  }, [activeGroup.id]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
  }, []);

  const handlePointerLeave = useCallback(() => {
    pointerRef.current.active = false;
  }, []);

  const totalFeaturesCount = useMemo(
    () => DOT_MATRIX_FEATURE_GROUPS.reduce((sum, g) => sum + g.features.length, 0),
    [],
  );

  return (
    <section
      id="hero"
      data-agnes-topic="dot-matrix-hero"
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative min-h-[calc(100svh-4rem)] flex flex-col justify-between overflow-hidden border-b border-[#E7E5E4] dark:border-white/[0.08] bb-light-aurora-canvas dark:bg-[#06060A] transition-colors duration-200"
    >
      {/* Atmospheric Radial Depth & Live Dot-Matrix Particle Field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(56%_48%_at_64%_34%,rgba(234,88,12,0.14),transparent_66%),radial-gradient(46%_42%_at_20%_22%,rgba(249,115,22,0.11),transparent_68%),radial-gradient(44%_38%_at_82%_76%,rgba(251,146,60,0.10),transparent_70%),radial-gradient(40%_36%_at_16%_82%,rgba(253,186,116,0.12),transparent_72%)] dark:bg-[radial-gradient(58%_48%_at_62%_38%,rgba(220,38,38,0.16),transparent_68%),radial-gradient(40%_36%_at_18%_78%,rgba(239,68,68,0.08),transparent_72%)]"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-95"
      />

      {/* Main Content Stage */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-8 flex-1 flex flex-col justify-between gap-10">
        {/* Top Row: Identity, Headline & Integrated Agnes Presence */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: BB_EASE }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#737373] dark:text-zinc-400">
                <span className="font-mono text-[#EA580C] dark:text-red-400 font-semibold">Bhritak Bandhu</span>
                <span aria-hidden="true">·</span>
                <span>Connected Workforce Intelligence</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#C2410C] dark:text-zinc-400">{totalFeaturesCount} Ecosystem Capabilities</span>
              </div>

              <h1 className="font-display text-[clamp(2.35rem,4.6vw,4rem)] font-extrabold tracking-[-0.035em] leading-[1.03] text-[#171717] dark:text-white max-w-2xl">
                Transparent attendance, verified wages,{' '}
                <span className="bb-crimson-text-gradient">one connected workforce.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#737373] dark:text-zinc-300 leading-relaxed max-w-xl">
                Uniting Workers, Labourers, Builders, and Contractors through shift-bound SMS
                attendance OTPs, worker-generated cash handover codes with two-hour payer decision
                windows, digital receipts, and Agnes AI guidance.
              </p>
            </motion.div>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                disabled={signingIn}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bb-vibrant-cta disabled:opacity-55 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>{signingIn ? 'Connecting...' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onPhoneOtp}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/92 dark:bg-[#0F1018]/90 hover:bg-[#FFF7ED] dark:hover:bg-[#171824] border border-[#E7E5E4] hover:border-[#FED7AA] dark:border-white/[0.14] text-[#171717] dark:text-zinc-100 text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_-12px_rgba(234,88,12,0.2)] dark:shadow-none transition-colors cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                <span>Phone OTP Login</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAgnesTour('overview')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl text-[#9A3412] dark:text-zinc-300 hover:text-[#171717] dark:hover:text-white hover:bg-[#FFF7ED] dark:hover:bg-white/[0.06] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                <span>Guided Tour with Agnes</span>
              </button>
            </div>
          </div>

          {/* Right Stage: Agnes Integrated Companion Card */}
          <div className="lg:col-span-5 flex lg:justify-end">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: BB_EASE }}
              className="w-full max-w-sm rounded-2xl bg-gradient-to-br from-white/95 via-[#FFFBF7]/94 to-[#FFF7ED]/92 dark:from-[#0B0C13]/92 dark:via-[#0B0C13]/92 dark:to-[#0B0C13]/92 backdrop-blur-xl border border-[#E7E5E4] dark:border-white/[0.11] p-5 space-y-4 shadow-[0_24px_54px_-22px_rgba(234,88,12,0.2),0_10px_24px_-14px_rgba(249,115,22,0.14)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
            >
              <div className="flex items-center gap-4">
                <AgnesMascot
                  state={activeGroup.id === 'intelligence' ? 'greeting' : 'listening'}
                  size="md"
                  theme={theme}
                  interactive
                  onClick={() => onOpenAgnesTour(activeGroup.id)}
                  ariaLabel="Click Agnes to launch the interactive guided platform tour"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-mono font-semibold text-[#EA580C] dark:text-red-400">Agnes · AI Worksite Guide</div>
                  <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                    Exploring <strong className="text-[#171717] dark:text-white">{activeGroup.title}</strong>. Click
                    me to launch a guided tour or inspect any simulation.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E7E5E4] dark:border-white/[0.08] text-xs">
                <button
                  type="button"
                  onClick={() => onOpenAgnesTour(activeGroup.id)}
                  className="font-semibold text-[#EA580C] dark:text-red-400 hover:text-[#C2410C] dark:hover:text-red-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Ask Agnes about {activeGroup.title.split(' ')[0]}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="text-[#737373] dark:text-zinc-500 hover:text-[#171717] dark:hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  aria-label="Replay cinematic introduction"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Intro</span>
                </button>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Matrix Reveal Dock: Interactive 5-Group Feature Choreography */}
        <div className="rounded-2xl bg-gradient-to-br from-white/95 via-[#FFFCF9]/92 to-[#FFF7ED]/90 dark:from-[#0A0B11]/92 dark:via-[#0A0B11]/92 dark:to-[#0A0B11]/92 backdrop-blur-xl border border-[#E7E5E4] dark:border-white/[0.1] p-4 sm:p-6 space-y-5 shadow-[0_24px_56px_-26px_rgba(234,88,12,0.18),0_10px_28px_-16px_rgba(249,115,22,0.12)] dark:shadow-none">
          {/* Group Selector Strip + Autoplay Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#E7E5E4] dark:border-white/[0.08]">
            <div
              role="tablist"
              aria-label="Dot-matrix feature categories"
              className="flex flex-wrap items-center gap-1.5"
            >
              {DOT_MATRIX_FEATURE_GROUPS.map((group, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onMouseEnter={() => {
                      setActiveIndex(idx);
                      setAutoPlay(false);
                    }}
                    onClick={() => {
                      setActiveIndex(idx);
                      setAutoPlay(false);
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                      isActive
                        ? 'bg-gradient-to-r from-[#EA580C] to-[#F97316] dark:from-red-600 dark:via-red-600 dark:to-red-600 text-white shadow-[0_8px_20px_-8px_rgba(234,88,12,0.5)] dark:shadow-none'
                        : 'bg-[#F5F5F4] dark:bg-white/[0.04] text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#FFF7ED] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="font-mono opacity-80">{group.index}</span>
                    <span>{group.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 self-start lg:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setAutoPlay((p) => !p)}
                className="px-3 py-1.5 rounded-lg border border-[#E7E5E4] dark:border-white/[0.1] bg-white/90 dark:bg-white/[0.03] hover:bg-[#FFF7ED] hover:border-[#FED7AA] dark:hover:bg-white/[0.08] text-xs font-medium text-[#9A3412] dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{autoPlay ? 'Pause Sequence' : 'Resume Sequence'}</span>
              </button>
            </div>
          </div>

          {/* Progressive Feature Labels for Active Formation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-4 space-y-1.5">
              <div className="text-xs font-mono font-semibold text-[#EA580C] dark:text-red-400">
                Formation {activeGroup.index} of 05
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#171717] dark:text-white">
                {activeGroup.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
                {activeGroup.subtitle}
              </p>
            </div>

            <div className="lg:col-span-8 flex flex-wrap gap-2">
              {activeGroup.features.map((feat, idx) => {
                const revealed = idx < revealStep;
                const isHovered = hoveredFeature === feat.label;
                return (
                  <motion.button
                    key={feat.label}
                    type="button"
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={
                      revealed
                        ? { opacity: 1, y: 0 }
                        : { opacity: 0.2, y: 8 }
                    }
                    transition={{ duration: 0.22, ease: BB_EASE }}
                    onMouseEnter={() => setHoveredFeature(feat.label)}
                    onMouseLeave={() => setHoveredFeature(null)}
                    onClick={() => onJumpToSection(feat.targetSectionId)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-all cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
                      isHovered
                        ? 'bg-[#FFF7ED] dark:bg-red-600/20 border-[#F97316] dark:border-red-500/60 text-[#9A3412] dark:text-white shadow-xs'
                        : 'bg-white/90 dark:bg-white/[0.04] border-[#E7E5E4] dark:border-white/[0.1] text-[#171717] dark:text-zinc-200 hover:border-[#FED7AA] dark:hover:border-white/25 hover:bg-[#FFF7ED]/70 dark:hover:text-white'
                    }`}
                  >
                    <span>{feat.label}</span>
                    {feat.simulated && (
                      <span className="font-mono text-[10px] font-semibold text-[#EA580C] dark:text-amber-300">Demo</span>
                    )}
                    <ArrowRight className="w-3 h-3 text-[#EA580C] dark:text-red-400" />
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
