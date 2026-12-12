import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  HardHat,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export type EcosystemRoleId = 'builder' | 'contractor' | 'worker' | 'labourer';

type PlanetaryRoleId = 'builder' | 'contractor' | 'worker';

interface PlanetRoleMeta {
  id: PlanetaryRoleId;
  label: string;
  tag: string;
  /** Initial orbital phase in radians (spaced ~120 deg apart) */
  baseAngle: number;
  /** Elliptical orbital semi-axes inside the 640x400 stage */
  orbitRx: number;
  orbitRy: number;
  /** Subtle muted scientific color tokens */
  accentHex: string;
  accentSoftHex: string;
  surfaceDarkHex: string;
  surfaceMidHex: string;
  accentTextClass: string;
  badgeClass: string;
  tabActiveClass: string;
  headline: string;
  description: string;
  connectionFrom: string;
  connectionTo: string;
  verifiedSignal: string;
}

const PLANET_ROLES: PlanetRoleMeta[] = [
  {
    id: 'builder',
    label: 'Builder',
    tag: 'SITE OWNER',
    baseAngle: -Math.PI * 0.78, // upper-left
    orbitRx: 194,
    orbitRy: 92,
    accentHex: '#D86F66',
    accentSoftHex: '#E8A19A',
    surfaceDarkHex: '#231618',
    surfaceMidHex: '#462629',
    accentTextClass: 'text-[#EA580C] dark:text-[#E3857C]',
    badgeClass: 'border-[#FED7AA] bg-[#FFF7ED] dark:border-[#D86F66]/35 dark:bg-[#D86F66]/10',
    tabActiveClass:
      'bg-gradient-to-b from-[#FFF7ED] via-[#FFFBF5] to-white text-[#171717] border-t-2 border-t-[#EA580C] dark:bg-none dark:bg-[#D86F66]/14 dark:text-white dark:border-t-[#D86F66]',
    headline: 'Establishes sites, daily wage baselines, and contractor accountability.',
    description:
      'Every project begins with a Builder-owned registry record. Builders authorize contractors, monitor locked attendance, initiate cash or digital payouts, and mediate disputes.',
    connectionFrom: 'Project & Wage Baseline',
    connectionTo: 'Contractors, Workers & Audit Ledger',
    verifiedSignal: 'Owner-scoped Firestore writes + server timestamps',
  },
  {
    id: 'contractor',
    label: 'Contractor',
    tag: 'CREW LEAD',
    baseAngle: -Math.PI * 0.14, // upper-right
    orbitRx: 212,
    orbitRy: 102,
    accentHex: '#6AB89A',
    accentSoftHex: '#9CD5BE',
    surfaceDarkHex: '#15221E',
    surfaceMidHex: '#244138',
    accentTextClass: 'text-emerald-700 dark:text-[#7EC9AC]',
    badgeClass: 'border-emerald-300 bg-emerald-50 dark:border-[#6AB89A]/35 dark:bg-[#6AB89A]/10',
    tabActiveClass:
      'bg-gradient-to-b from-[#FFF7ED] via-[#FFFBF5] to-white text-[#171717] border-t-2 border-t-[#EA580C] dark:bg-none dark:bg-[#6AB89A]/14 dark:text-white dark:border-t-[#6AB89A]',
    headline: 'Coordinates site teams, runs shift OTPs, and executes verified payouts.',
    description:
      'Contractors onboard trade workers, run shift-bound 6-digit SMS Attendance OTP checks, submit daily work logs, and settle wages via Razorpay or worker-code cash handovers.',
    connectionFrom: 'Assigned Builder Projects',
    connectionTo: 'Workers & Wage Settlement',
    verifiedSignal: 'Shift-bound attendance OTP + payer confirmation control',
  },
  {
    id: 'worker',
    label: 'Worker',
    tag: 'SKILLED TRADE',
    baseAngle: Math.PI * 0.56, // lower foreground
    orbitRx: 176,
    orbitRy: 84,
    accentHex: '#7BB2D9',
    accentSoftHex: '#AED4EE',
    surfaceDarkHex: '#161F28',
    surfaceMidHex: '#273E52',
    accentTextClass: 'text-[#C2410C] dark:text-[#92C2E4]',
    badgeClass: 'border-[#FED7AA] bg-[#FFF7ED] dark:border-[#7BB2D9]/35 dark:bg-[#7BB2D9]/10',
    tabActiveClass:
      'bg-gradient-to-b from-[#FFF7ED] via-[#FFFBF5] to-white text-[#171717] border-t-2 border-t-[#F97316] dark:bg-none dark:bg-[#7BB2D9]/14 dark:text-white dark:border-t-[#7BB2D9]',
    headline: 'Locks verified shifts and controls in-person 6-digit cash handover codes.',
    description:
      'Masons, electricians, bar benders, and site helpers use a bright, daylight-readable portal to lock daily attendance, generate cash handover codes, and inspect wage receipts.',
    connectionFrom: 'Daily Site Shift & Wage Rate',
    connectionTo: 'Locked Attendance & Cash Handover Code',
    verifiedSignal: 'Masked KYC (last 4 only) + immutable wage receipts',
  },
];

const ROLE_ICONS: Record<PlanetaryRoleId, React.ComponentType<{ className?: string }>> = {
  builder: Building2,
  contractor: Users,
  worker: HardHat,
};

const STAGE_WIDTH = 640;
const STAGE_HEIGHT = 400;
const CENTER = { x: 320, y: 208 };

/* ============================================================================
 * ORIGINAL 24x24 PIXEL-ART CHARACTER FAMILY (Brithak Bandhu Originals)
 * Preserved identically — zero visual changes.
 * ========================================================================== */

interface PixelRun {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function compilePixelGrid(grid: readonly string[], palette: Record<string, string>): PixelRun[] {
  const runs: PixelRun[] = [];
  for (let y = 0; y < grid.length; y += 1) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = palette[ch];
      if (!fill) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) {
        end += 1;
      }
      runs.push({ x, y, w: end - x, fill });
      x = end;
    }
  }
  return runs;
}

const BUILDER_PALETTE: Record<string, string> = {
  K: '#0C0F16',
  H: '#EA9991',
  B: '#D86F66',
  S: '#A24B45',
  I: '#F2ECE6',
  F: '#F3D6C6',
  C: '#E29E95',
  E: '#151923',
  P: '#6C94B5',
  L: '#A4C5DF',
  W: '#EEF5FA',
  G: '#D7B36D',
  M: '#9C7B3F',
  D: '#2F3542',
};

const BUILDER_GRID: readonly string[] = [
  '........................',
  '........KKKKKKKK........',
  '.......KHHIIHHBBK.......',
  '......KHHHIIHBBBBK......',
  '......KBBBIIBBBBBK......',
  '.....KSSSSSSSSSSSSK.....',
  '....KKKKKKKKKKKKKKKK....',
  '......KFFFFFFFFFFK......',
  '......KFFFFFFFFFFK......',
  '......KFFFEFFFEFFK......',
  '......KFFFEFFFEFFK......',
  '..KKK.KFFCFFFFCFFK.KKK..',
  '.KLWPKKFFFFEEFFFFKKGKG..',
  '.KPLPKKBBBBIIBBBBKKGMK..',
  '.KBBBK.KBHBBBBBBK..KGK..',
  '.KPLPK.KBBBBBBBBK..KMK..',
  '.KLPPK.KDDDDDDDDK.KGGMK.',
  '..KKK..KSSK..KSSK.KKKK..',
  '.......KDDK..KDDK.......',
  '.......KDDK..KDDK.......',
  '......KDDDK..KDDDK......',
  '......KKKK....KKKK......',
  '........................',
  '........................',
];

const BUILDER_GRID_BLINK: readonly string[] = BUILDER_GRID.map((row, idx) =>
  idx === 9 ? '......KFFFFFFFFFFK......' : idx === 10 ? '......KFFEKFFKEFFK......' : row,
);

const CONTRACTOR_PALETTE: Record<string, string> = {
  K: '#0C0F16',
  H: '#98D6BF',
  B: '#6AB89A',
  S: '#43826B',
  I: '#EDF3F0',
  F: '#F2D8C7',
  C: '#E0A198',
  E: '#151923',
  A: '#A69581',
  Z: '#706253',
  T: '#57A788',
  M: '#C1CFD5',
  D: '#2D363A',
};

const CONTRACTOR_GRID: readonly string[] = [
  '........................',
  '........KKKKKKKK........',
  '.......KHHBBBBBBK.......',
  '......KHHBBMBBBBBK......',
  '......KBBBBBBBBBBK......',
  '......KSSSSSSSSSSSSKK...',
  '......KKKKKKKKKKKKKKK...',
  '......KFFFFFFFFFFK......',
  '......KFFFFFFFFFFK......',
  '......KFFFEFFFEFFK......',
  '......KFFFEFFFEFFK......',
  '..KMK.KFFCFFFFCFFK..KK..',
  '.KAIAKKFFFFEEFFFFK..KMK.',
  '.KAIITKBBBIIIIBBBK..KBK.',
  '.KAIITKKBHBBBBBBKK..KBK.',
  '.KAIIAKKBBBBMBBBK...KMK.',
  '.KAZZZK.KDDDDDDK....KK..',
  '..KKKK..KSSK..KSSK......',
  '........KDDK..KDDK......',
  '........KDDK..KDDK......',
  '.......KDDDK..KDDDK.....',
  '.......KKKK....KKKK.....',
  '........................',
  '........................',
];

const CONTRACTOR_GRID_BLINK: readonly string[] = CONTRACTOR_GRID.map((row, idx) =>
  idx === 9 ? '......KFFFFFFFFFFK......' : idx === 10 ? '......KFFEKFFKEFFK......' : row,
);

const WORKER_PALETTE: Record<string, string> = {
  K: '#0C0F16',
  H: '#B0D6F0',
  B: '#7BB2D9',
  S: '#4F7FA4',
  I: '#EEF5FB',
  F: '#F1D6C5',
  C: '#E09D96',
  E: '#151923',
  M: '#CAD7E3',
  N: '#8798A8',
  R: '#D4836B',
  D: '#2D3542',
};

const WORKER_GRID: readonly string[] = [
  '........................',
  '........KKKKKKKK........',
  '.......KHHIIHHBBK.......',
  '......KHHHIIHBBBBK......',
  '......KBBBIIBBBBBK......',
  '.....KSSBBBBBBBBSSK.....',
  '.....KKKKKKKKKKKKKK.....',
  '......KFFFFFFFFFFK..KK..',
  '......KFFFFFFFFFFK..KMK.',
  '......KFFFEFFFEFFK..KNK.',
  '......KFFFEFFFEFFK..KMK.',
  '......KFFCFFFFCFFK..KMK.',
  '..KK..KFFFFEEFFFFK..KRK.',
  '.KMNK.KBBDBBBBDBBK.KKRK.',
  '.KNMK.KKBDDDDDDBKK..KRK.',
  '..KMK..KDDMDDMDDK...KRK.',
  '..KK...KDDDDDDDDK...KK..',
  '.......KSSK..KSSK.......',
  '.......KDDK..KDDK.......',
  '.......KDDK..KDDK.......',
  '......KDDDK..KDDDK......',
  '......KKKK....KKKK......',
  '........................',
  '........................',
];

const WORKER_GRID_BLINK: readonly string[] = WORKER_GRID.map((row, idx) =>
  idx === 9 ? '......KFFFFFFFFFFK..KNK.' : idx === 10 ? '......KFFEKFFKEFFK..KMK.' : row,
);

const COMPILED_SPRITES: Record<PlanetaryRoleId, { open: PixelRun[]; blink: PixelRun[] }> = {
  builder: {
    open: compilePixelGrid(BUILDER_GRID, BUILDER_PALETTE),
    blink: compilePixelGrid(BUILDER_GRID_BLINK, BUILDER_PALETTE),
  },
  contractor: {
    open: compilePixelGrid(CONTRACTOR_GRID, CONTRACTOR_PALETTE),
    blink: compilePixelGrid(CONTRACTOR_GRID_BLINK, CONTRACTOR_PALETTE),
  },
  worker: {
    open: compilePixelGrid(WORKER_GRID, WORKER_PALETTE),
    blink: compilePixelGrid(WORKER_GRID_BLINK, WORKER_PALETTE),
  },
};

const FIELD_PARTICLES: { x: number; y: number; size: number; opacity: number; cross?: boolean }[] = [
  { x: 54, y: 66, size: 1.5, opacity: 0.35 },
  { x: 112, y: 124, size: 2, opacity: 0.22, cross: true },
  { x: 168, y: 54, size: 1.5, opacity: 0.28 },
  { x: 244, y: 74, size: 1.2, opacity: 0.2 },
  { x: 396, y: 62, size: 1.5, opacity: 0.32 },
  { x: 472, y: 78, size: 2, opacity: 0.25, cross: true },
  { x: 564, y: 92, size: 1.4, opacity: 0.3 },
  { x: 590, y: 174, size: 1.6, opacity: 0.22 },
  { x: 552, y: 274, size: 2, opacity: 0.26, cross: true },
  { x: 584, y: 342, size: 1.4, opacity: 0.32 },
  { x: 468, y: 356, size: 1.5, opacity: 0.22 },
  { x: 356, y: 368, size: 1.3, opacity: 0.24 },
  { x: 214, y: 358, size: 2, opacity: 0.24, cross: true },
  { x: 104, y: 336, size: 1.5, opacity: 0.3 },
  { x: 58, y: 264, size: 1.3, opacity: 0.26 },
  { x: 76, y: 186, size: 1.5, opacity: 0.2 },
  { x: 288, y: 322, size: 1.2, opacity: 0.24 },
  { x: 422, y: 132, size: 1.2, opacity: 0.22 },
];

/* ============================================================================
 * CONTINUOUS ELLIPTICAL ASTEROID BELT / PARTICLE ORBIT
 * Connects Builder, Contractor & Worker inside one cohesive planetary system.
 * ========================================================================== */

interface BeltParticle {
  angle: number;
  rx: number;
  ry: number;
  speed: number;
  radius: number;
  colorIndex: number;
  baseOpacity: number;
  twinkleFreq: number;
  twinklePhase: number;
  trailArc: number;
  isHero: boolean;
}

const BELT_PALETTE = [
  { hex: '#F8FAFC', rgb: '248, 250, 252' }, // luminous white
  { hex: '#BAE6FD', rgb: '186, 230, 253' }, // pale cyan
  { hex: '#A5F3FC', rgb: '165, 243, 252' }, // luminous cyan
  { hex: '#93C5FD', rgb: '147, 197, 253' }, // subtle blue
  { hex: '#DDD6FE', rgb: '221, 214, 254' }, // soft lavender
  { hex: '#FBCFE8', rgb: '251, 207, 232' }, // occasional pink highlight
] as const;

const LIGHT_BELT_PALETTE = [
  { hex: '#EA580C', rgb: '234, 88, 12' }, // primary orange
  { hex: '#F97316', rgb: '249, 115, 22' }, // secondary orange
  { hex: '#FB923C', rgb: '251, 146, 60' }, // warm tangerine
  { hex: '#D97706', rgb: '217, 119, 6' }, // warm amber
  { hex: '#C2410C', rgb: '194, 65, 12' }, // deep terracotta orange
  { hex: '#FDBA74', rgb: '253, 186, 116' }, // luminous peach highlight
] as const;

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function generateAsteroidBeltParticles(): BeltParticle[] {
  const rand = createSeededRandom(20260731);
  const particles: BeltParticle[] = [];
  const total = 264;

  for (let i = 0; i < total; i += 1) {
    const stratum = i < 168 ? 'core' : i < 234 ? 'halo' : 'hero';
    // Gaussian-like radial offset concentrated along the shared Builder/Contractor/Worker orbital corridor
    const gauss = (rand() + rand() + rand()) / 3 - 0.5;
    const baseRx = 194;
    const baseRy = 93;

    let rxOffset: number;
    let ryOffset: number;
    if (stratum === 'core') {
      rxOffset = gauss * 56; // ~166..222 (encompasses Worker 176, Builder 194, Contractor 212)
      ryOffset = gauss * 30; // ~78..108
    } else if (stratum === 'halo') {
      rxOffset = (rand() - 0.5) * 86; // ~151..237 wide orbital feathering
      ryOffset = (rand() - 0.5) * 44; // ~71..115
    } else {
      rxOffset = gauss * 48; // hero luminous particles ride smoothly through the main belt
      ryOffset = gauss * 26;
    }

    const rx = baseRx + rxOffset;
    const ry = baseRy + ryOffset;

    // Kepler-inspired differential angular velocity (inner belt moves subtly faster than outer belt)
    const radialFactor = Math.max(0.75, Math.min(1.32, baseRx / rx));
    const speedJitter = 0.82 + rand() * 0.36;
    const speed = (stratum === 'hero' ? 0.135 : 0.108) * radialFactor * speedJitter;

    // Weighted palette: luminous white & pale-cyan primary, blue/lavender secondary, occasional pink glint
    const cRoll = rand();
    const colorIndex =
      cRoll < 0.36
        ? 0
        : cRoll < 0.56
          ? 1
          : cRoll < 0.72
            ? 2
            : cRoll < 0.84
              ? 3
              : cRoll < 0.94
                ? 4
                : 5;

    const isHero = stratum === 'hero';
    const radius = isHero
      ? 1.25 + rand() * 0.9
      : stratum === 'core'
        ? 0.55 + rand() * 0.8
        : 0.45 + rand() * 0.65;

    const baseOpacity = isHero
      ? 0.68 + rand() * 0.28
      : stratum === 'core'
        ? 0.32 + rand() * 0.4
        : 0.16 + rand() * 0.24;

    const trailArc = isHero
      ? 0.055 + rand() * 0.065
      : stratum === 'core' && rand() < 0.32
        ? 0.028 + rand() * 0.036
        : 0;

    particles.push({
      angle: rand() * Math.PI * 2,
      rx,
      ry,
      speed,
      radius,
      colorIndex,
      baseOpacity,
      twinkleFreq: 1.1 + rand() * 2.4,
      twinklePhase: rand() * Math.PI * 2,
      trailArc,
      isHero,
    });
  }

  return particles;
}

const ASTEROID_BELT_SEED: BeltParticle[] = generateAsteroidBeltParticles();

function buildGlowSprite(rgb: string): HTMLCanvasElement {
  const size = 32;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const gctx = off.getContext('2d');
  if (gctx) {
    const half = size / 2;
    const grad = gctx.createRadialGradient(half, half, 0.5, half, half, half);
    grad.addColorStop(0, `rgba(${rgb}, 0.95)`);
    grad.addColorStop(0.28, `rgba(${rgb}, 0.42)`);
    grad.addColorStop(0.62, `rgba(${rgb}, 0.1)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return off;
}

interface PlanetPhysicsState {
  rx: number;
  ry: number;
  tx: number;
  ty: number;
  scale: number;
  charX: number;
  charY: number;
}

interface PlanetTargetState {
  rx: number;
  ry: number;
  tx: number;
  ty: number;
  scale: number;
  charX: number;
  charY: number;
}

const REST_PHYSICS: PlanetPhysicsState = {
  rx: 0,
  ry: 0,
  tx: 0,
  ty: 0,
  scale: 1,
  charX: 0,
  charY: 0,
};

interface Ecosystem3DSculptureProps {
  onExploreRole?: (role: EcosystemRoleId) => void;
}

export function Ecosystem3DSculpture({ onExploreRole }: Ecosystem3DSculptureProps) {
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const prefersReduced = Boolean(useReducedMotion());
  const [selectedRole, setSelectedRole] = useState<PlanetaryRoleId>('builder');
  const [hoveredRole, setHoveredRole] = useState<PlanetaryRoleId | null>(null);
  const [blinkingRole, setBlinkingRole] = useState<PlanetaryRoleId | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tiltFrameRef = useRef<HTMLDivElement | null>(null);
  const beltCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef<PlanetaryRoleId | null>(null);
  hoveredRef.current = hoveredRole;

  // Stage-level pointer tilt targets & current smoothed values
  const stagePointerTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stagePointerCurrentRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Independent per-planet 3D tilt & parallax physics states (zero React re-renders per frame)
  const planetTargetsRef = useRef<Record<PlanetaryRoleId, PlanetTargetState>>({
    builder: { ...REST_PHYSICS },
    contractor: { ...REST_PHYSICS },
    worker: { ...REST_PHYSICS },
  });
  const planetCurrentRef = useRef<Record<PlanetaryRoleId, PlanetPhysicsState>>({
    builder: { ...REST_PHYSICS },
    contractor: { ...REST_PHYSICS },
    worker: { ...REST_PHYSICS },
  });

  // Direct DOM refs for 60fps zero-jank orbital + 3D tilt updates
  const planetButtonRefs = useRef<Record<PlanetaryRoleId, HTMLButtonElement | null>>({
    builder: null,
    contractor: null,
    worker: null,
  });
  const linkLineRefs = useRef<Record<PlanetaryRoleId, SVGLineElement | null>>({
    builder: null,
    contractor: null,
    worker: null,
  });
  const packetRectRefs = useRef<Record<PlanetaryRoleId, SVGRectElement | null>>({
    builder: null,
    contractor: null,
    worker: null,
  });
  const anchorDotRefs = useRef<Record<PlanetaryRoleId, SVGCircleElement | null>>({
    builder: null,
    contractor: null,
    worker: null,
  });

  // Staggered natural pixel-character blink cycle
  useEffect(() => {
    if (prefersReduced) return undefined;
    let blinkTimeout = 0;
    const roles: PlanetaryRoleId[] = ['builder', 'contractor', 'worker'];
    let idx = 0;

    const interval = window.setInterval(() => {
      const target = roles[idx % roles.length];
      idx += 1;
      setBlinkingRole(target);
      blinkTimeout = window.setTimeout(() => {
        setBlinkingRole(null);
      }, 150);
    }, 2800);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(blinkTimeout);
    };
  }, [prefersReduced]);

  // Unified 60fps physics loop: smooth orbital drift + continuous asteroid belt + stage 3D tilt + per-planet 3D hover tilt
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return undefined;

    let inView = true;
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    // Prepare DPR-crisp asteroid belt canvas & pre-rendered luminous glow sprites (both Dark & Light palettes)
    const beltCanvas = beltCanvasRef.current;
    const beltCtx = beltCanvas?.getContext('2d') ?? null;
    const darkGlowSprites = beltCtx ? BELT_PALETTE.map((c) => buildGlowSprite(c.rgb)) : [];
    const lightGlowSprites = beltCtx ? LIGHT_BELT_PALETTE.map((c) => buildGlowSprite(c.rgb)) : [];
    const beltAngles = new Float32Array(ASTEROID_BELT_SEED.length);
    for (let i = 0; i < ASTEROID_BELT_SEED.length; i += 1) {
      beltAngles[i] = ASTEROID_BELT_SEED[i].angle;
    }

    let beltScaleX = 1;
    let beltScaleY = 1;
    let beltPixelW = STAGE_WIDTH;
    let beltPixelH = STAGE_HEIGHT;

    const syncBeltCanvasSize = () => {
      if (!beltCanvas || !tiltFrameRef.current) return;
      const rect = tiltFrameRef.current.getBoundingClientRect();
      const cssW = Math.max(240, rect.width || STAGE_WIDTH);
      const cssH = Math.max(150, rect.height || STAGE_HEIGHT);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      beltPixelW = Math.round(cssW * dpr);
      beltPixelH = Math.round(cssH * dpr);
      if (beltCanvas.width !== beltPixelW || beltCanvas.height !== beltPixelH) {
        beltCanvas.width = beltPixelW;
        beltCanvas.height = beltPixelH;
      }
      beltScaleX = beltPixelW / STAGE_WIDTH;
      beltScaleY = beltPixelH / STAGE_HEIGHT;
    };

    syncBeltCanvasSize();
    const ro =
      typeof ResizeObserver !== 'undefined' && tiltFrameRef.current
        ? new ResizeObserver(syncBeltCanvasSize)
        : null;
    if (ro && tiltFrameRef.current) {
      ro.observe(tiltFrameRef.current);
    }

    const renderAsteroidBelt = (dt: number, elapsedSec: number) => {
      if (!beltCtx || !beltCanvas) return;

      const dark = isDarkRef.current;
      const activePalette = dark ? BELT_PALETTE : LIGHT_BELT_PALETTE;
      const glowSprites = dark ? darkGlowSprites : lightGlowSprites;

      beltCtx.setTransform(1, 0, 0, 1, 0, 0);
      beltCtx.clearRect(0, 0, beltPixelW, beltPixelH);
      beltCtx.setTransform(beltScaleX, 0, 0, beltScaleY, 0, 0);

      // Subtle continuous luminous orbital dust bands unifying all 3 planet orbits
      beltCtx.save();
      beltCtx.globalCompositeOperation = dark ? 'lighter' : 'source-over';

      beltCtx.beginPath();
      beltCtx.ellipse(CENTER.x, CENTER.y, 194, 93, 0, 0, Math.PI * 2);
      beltCtx.strokeStyle = dark ? 'rgba(186, 230, 253, 0.055)' : 'rgba(234, 88, 12, 0.09)';
      beltCtx.lineWidth = 14;
      beltCtx.stroke();

      beltCtx.beginPath();
      beltCtx.ellipse(CENTER.x, CENTER.y, 194, 93, 0, 0, Math.PI * 2);
      beltCtx.strokeStyle = dark ? 'rgba(221, 214, 254, 0.045)' : 'rgba(249, 115, 22, 0.065)';
      beltCtx.lineWidth = 28;
      beltCtx.stroke();

      // Advance & draw every particle independently of hover state
      const stepDt = prefersReduced ? 0 : dt;
      for (let i = 0; i < ASTEROID_BELT_SEED.length; i += 1) {
        const p = ASTEROID_BELT_SEED[i];
        const a = (beltAngles[i] = (beltAngles[i] + stepDt * p.speed) % (Math.PI * 2));
        const sinA = Math.sin(a);
        const cosA = Math.cos(a);

        // Depth cues: front arc (sinA > 0) appears subtly nearer, crisper & brighter; back arc softer
        const depthNorm = (sinA + 1) * 0.5; // 0 (back) -> 1 (front)
        const depthScale = 0.82 + depthNorm * 0.34;
        const depthOpacity = 0.62 + depthNorm * 0.48;
        const shimmer = prefersReduced
          ? 1
          : 0.78 + 0.22 * Math.sin(elapsedSec * p.twinkleFreq + p.twinklePhase);

        const alpha = Math.min(1, p.baseOpacity * depthOpacity * shimmer * (dark ? 1 : 0.92));
        const x = CENTER.x + cosA * p.rx;
        const y = CENTER.y + sinA * p.ry;
        const r = p.radius * depthScale * (dark ? 1 : 1.08);
        const color = activePalette[p.colorIndex];

        // Delicate curved orbital wake trail
        if (p.trailArc > 0) {
          const tailA = a - p.trailArc;
          const midA = a - p.trailArc * 0.5;
          const tx = CENTER.x + Math.cos(tailA) * p.rx;
          const ty = CENTER.y + Math.sin(tailA) * p.ry;
          const mx = CENTER.x + Math.cos(midA) * p.rx;
          const my = CENTER.y + Math.sin(midA) * p.ry;

          beltCtx.beginPath();
          beltCtx.moveTo(tx, ty);
          beltCtx.quadraticCurveTo(mx, my, x, y);
          beltCtx.strokeStyle = `rgba(${color.rgb}, ${(alpha * (p.isHero ? 0.4 : 0.25)).toFixed(3)})`;
          beltCtx.lineWidth = Math.max(0.55, r * 0.75);
          beltCtx.lineCap = 'round';
          beltCtx.stroke();
        }

        // Restrained luminous halo sprite for hero particles and brightest dust
        const sprite = glowSprites[p.colorIndex];
        if (sprite && (p.isHero || r > 1.12)) {
          const glowSize = r * (p.isHero ? 8.2 : 5.2);
          beltCtx.globalAlpha = alpha * (p.isHero ? (dark ? 0.62 : 0.5) : dark ? 0.32 : 0.24);
          beltCtx.drawImage(sprite, x - glowSize * 0.5, y - glowSize * 0.5, glowSize, glowSize);
          beltCtx.globalAlpha = 1;
        }

        // Crisp luminous particle core
        beltCtx.fillStyle = `rgba(${color.rgb}, ${alpha.toFixed(3)})`;
        beltCtx.beginPath();
        beltCtx.arc(x, y, r, 0, Math.PI * 2);
        beltCtx.fill();

        // Subtle starlight diamond glint on occasional hero particles near peak shimmer
        if (p.isHero && shimmer > 0.94 && depthNorm > 0.35) {
          const arm = r * 2.5;
          beltCtx.strokeStyle = dark
            ? `rgba(255, 255, 255, ${(alpha * 0.55).toFixed(3)})`
            : `rgba(${color.rgb}, ${(alpha * 0.75).toFixed(3)})`;
          beltCtx.lineWidth = 0.65;
          beltCtx.beginPath();
          beltCtx.moveTo(x - arm, y);
          beltCtx.lineTo(x + arm, y);
          beltCtx.moveTo(x, y - arm);
          beltCtx.lineTo(x, y + arm);
          beltCtx.stroke();
        }
      }

      beltCtx.restore();
    };

    let rafId = 0;
    let lastTs = performance.now();
    let elapsedSec = 0;
    let orbitAngleOffset = 0;
    const tiltFactor = prefersReduced ? 0.45 : 1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsedSec += dt;

      if (inView) {
        // 1. Stage-level smooth 3D perspective tilt & background parallax
        const stageLerp = 1 - Math.exp(-dt * 8.5);
        stagePointerCurrentRef.current.x +=
          (stagePointerTargetRef.current.x - stagePointerCurrentRef.current.x) * stageLerp;
        stagePointerCurrentRef.current.y +=
          (stagePointerTargetRef.current.y - stagePointerCurrentRef.current.y) * stageLerp;

        const sx = stagePointerCurrentRef.current.x;
        const sy = stagePointerCurrentRef.current.y;

        if (tiltFrameRef.current) {
          const sRx = (-sy * 8.5 * tiltFactor).toFixed(2);
          const sRy = (sx * 10.0 * tiltFactor).toFixed(2);
          const bgPx = (-sx * 12 * tiltFactor).toFixed(2);
          const bgPy = (-sy * 8 * tiltFactor).toFixed(2);
          tiltFrameRef.current.style.setProperty('--bb-stage-rx', `${sRx}deg`);
          tiltFrameRef.current.style.setProperty('--bb-stage-ry', `${sRy}deg`);
          tiltFrameRef.current.style.setProperty('--bb-par-x', `${bgPx}px`);
          tiltFrameRef.current.style.setProperty('--bb-par-y', `${bgPy}px`);
        }

        // 2. Continuous elliptical asteroid belt animation (runs independently of hover)
        renderAsteroidBelt(dt, elapsedSec);

        // 3. Restrained slow orbital motion (gently slows while hovering a planet so interaction feels exact)
        if (!prefersReduced) {
          const speed = hoveredRef.current ? 0.012 : 0.048;
          orbitAngleOffset += dt * speed;
        }

        // 4. Independent spring-damped per-planet 3D tilt, lift, parallax & synced orbital conduits
        const planetLerp = 1 - Math.exp(-dt * 12.0);

        for (let i = 0; i < PLANET_ROLES.length; i += 1) {
          const planet = PLANET_ROLES[i];
          const id = planet.id;
          const angle = planet.baseAngle + orbitAngleOffset;
          const x = CENTER.x + Math.cos(angle) * planet.orbitRx;
          const y = CENTER.y + Math.sin(angle) * planet.orbitRy;

          const cur = planetCurrentRef.current[id];
          const tgt = planetTargetsRef.current[id];

          cur.rx += (tgt.rx * tiltFactor - cur.rx) * planetLerp;
          cur.ry += (tgt.ry * tiltFactor - cur.ry) * planetLerp;
          cur.tx += (tgt.tx * tiltFactor - cur.tx) * planetLerp;
          cur.ty += (tgt.ty * tiltFactor - cur.ty) * planetLerp;
          cur.scale += (1 + (tgt.scale - 1) * tiltFactor - cur.scale) * planetLerp;
          cur.charX += (tgt.charX * tiltFactor - cur.charX) * planetLerp;
          cur.charY += (tgt.charY * tiltFactor - cur.charY) * planetLerp;

          const btn = planetButtonRefs.current[id];
          if (btn) {
            btn.style.left = `${((x / STAGE_WIDTH) * 100).toFixed(3)}%`;
            btn.style.top = `${((y / STAGE_HEIGHT) * 100).toFixed(3)}%`;
            btn.style.setProperty('--p-rx', `${cur.rx.toFixed(2)}deg`);
            btn.style.setProperty('--p-ry', `${cur.ry.toFixed(2)}deg`);
            btn.style.setProperty('--p-tx', `${cur.tx.toFixed(2)}px`);
            btn.style.setProperty('--p-ty', `${cur.ty.toFixed(2)}px`);
            btn.style.setProperty('--p-scale', cur.scale.toFixed(4));
            btn.style.setProperty('--p-char-x', `${cur.charX.toFixed(2)}px`);
            btn.style.setProperty('--p-char-y', `${cur.charY.toFixed(2)}px`);
            btn.style.setProperty('--p-shadow-x', `${(-cur.charX * 0.65).toFixed(2)}px`);
            btn.style.setProperty('--p-shadow-y', `${(-cur.charY * 0.45).toFixed(2)}px`);
          }

          // Keep SVG connecting line, travelling signal diamond, and anchor dot locked to planet's live position
          const line = linkLineRefs.current[id];
          if (line) {
            line.setAttribute('x2', x.toFixed(2));
            line.setAttribute('y2', y.toFixed(2));
          }

          const packet = packetRectRefs.current[id];
          if (packet) {
            const packetPhase = ((orbitAngleOffset * 7.5 + planet.baseAngle) % 1 + 1) % 1;
            const px = CENTER.x + (x - CENTER.x) * (0.18 + packetPhase * 0.64);
            const py = CENTER.y + (y - CENTER.y) * (0.18 + packetPhase * 0.64);
            const half = hoveredRef.current === id ? 2.4 : 1.8;
            packet.setAttribute('x', (px - half).toFixed(2));
            packet.setAttribute('y', (py - half).toFixed(2));
            packet.setAttribute('transform', `rotate(45 ${px.toFixed(2)} ${py.toFixed(2)})`);
          }

          const dot = anchorDotRefs.current[id];
          if (dot) {
            dot.setAttribute('cx', (CENTER.x + (x - CENTER.x) * 0.24).toFixed(2));
            dot.setAttribute('cy', (CENTER.y + (y - CENTER.y) * 0.24).toFixed(2));
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      ro?.disconnect();
    };
  }, [prefersReduced]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    stagePointerTargetRef.current = { x: nx, y: ny };
  };

  const handleStagePointerLeave = () => {
    stagePointerTargetRef.current = { x: 0, y: 0 };
    setHoveredRole(null);
    // Smoothly reset all three planets back to resting neutral pose
    planetTargetsRef.current.builder = { ...REST_PHYSICS };
    planetTargetsRef.current.contractor = { ...REST_PHYSICS };
    planetTargetsRef.current.worker = { ...REST_PHYSICS };
  };

  const handlePlanetPointerMove = (
    id: PlanetaryRoleId,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
    const ly = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));

    setHoveredRole(id);
    planetTargetsRef.current[id] = {
      rx: -ly * 24,
      ry: lx * 26,
      tx: lx * 7,
      ty: ly * 5.5,
      scale: 1.12,
      charX: lx * 5.2,
      charY: ly * 4.0,
    };
  };

  const handlePlanetPointerLeave = (id: PlanetaryRoleId) => {
    planetTargetsRef.current[id] = { ...REST_PHYSICS };
    setHoveredRole((prev) => (prev === id ? null : prev));
  };

  const handlePlanetFocus = (id: PlanetaryRoleId) => {
    setHoveredRole(id);
    planetTargetsRef.current[id] = {
      rx: -7,
      ry: 8,
      tx: 0,
      ty: -3,
      scale: 1.09,
      charX: 1.5,
      charY: -2,
    };
  };

  const activeMeta = PLANET_ROLES.find((n) => n.id === selectedRole) ?? PLANET_ROLES[0];
  const ActiveIcon = ROLE_ICONS[activeMeta.id];
  const focusRole = hoveredRole ?? selectedRole;

  return (
    <section
      id="ecosystem"
      aria-labelledby="ecosystem-heading"
      className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(60%_50%_at_18%_16%,rgba(234,88,12,0.09),transparent_62%),radial-gradient(56%_48%_at_84%_20%,rgba(249,115,22,0.09),transparent_62%),radial-gradient(52%_44%_at_50%_92%,rgba(253,186,116,0.11),transparent_62%),linear-gradient(180deg,#FAFAF9_0%,#FFFFFF_52%,#FAFAF9_100%)] dark:bg-none dark:bg-[#06060A]"
    >
      {/* Isolated component-scoped CSS for genuine GPU 3D tilt, multi-layer parallax & idle sprite animations */}
      <style>{`
        .bb-orbital-frame {
          transform: perspective(940px) rotateX(var(--bb-stage-rx, 0deg)) rotateY(var(--bb-stage-ry, 0deg));
          transform-style: preserve-3d;
          will-change: transform;
        }
        .bb-planet-parallax-bg {
          transform: translate3d(var(--bb-par-x, 0px), var(--bb-par-y, 0px), 0);
        }
        .bb-asteroid-belt-layer {
          transform: translateZ(1px);
        }
        .bb-planet-node-3d {
          width: 17.5%;
          height: 28%;
          transform:
            translate3d(calc(-50% + var(--p-tx, 0px)), calc(-50% + var(--p-ty, 0px)), 18px)
            perspective(460px)
            rotateX(var(--p-rx, 0deg))
            rotateY(var(--p-ry, 0deg))
            scale(var(--p-scale, 1));
          transform-style: preserve-3d;
          will-change: transform, left, top;
        }
        .bb-planet-layer-base {
          transform: translateZ(0px);
        }
        .bb-planet-layer-shadow {
          transform: translate3d(var(--p-shadow-x, 0px), var(--p-shadow-y, 0px), 4px);
        }
        .bb-planet-layer-char {
          transform: translate3d(var(--p-char-x, 0px), var(--p-char-y, 0px), 24px);
        }
        .bb-planet-layer-label {
          transform: translate3d(calc(var(--p-char-x, 0px) * 0.45), calc(var(--p-char-y, 0px) * 0.35), 14px);
        }
        @keyframes bb-core-spin-cw {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes bb-core-spin-ccw {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes bb-char-idle-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2.4px); }
        }
        @keyframes bb-char-active-hop {
          0%, 100% { transform: translateY(0px) scale(1); }
          35% { transform: translateY(-5px) scale(1.04); }
          65% { transform: translateY(-1.5px) scale(1.01); }
        }
        .bb-core-cw {
          transform-origin: 320px 208px;
          animation: bb-core-spin-cw 44s linear infinite;
        }
        .bb-core-ccw {
          transform-origin: 320px 208px;
          animation: bb-core-spin-ccw 32s linear infinite;
        }
        .bb-char-idle {
          animation: bb-char-idle-bob 3.4s ease-in-out infinite;
        }
        .bb-char-hover {
          animation: bb-char-active-hop 0.9s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .bb-core-cw,
          .bb-core-ccw,
          .bb-char-idle,
          .bb-char-hover {
            animation: none !important;
          }
        }
      `}</style>

      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
        {/* Section Header (Preserved) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold">
                02 · THE ECOSYSTEM
              </span>
              <span
                className="h-px flex-1 max-w-[96px] bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] dark:bg-none dark:bg-red-500/40"
                aria-hidden="true"
              />
            </div>
            <h2
              id="ecosystem-heading"
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.04] text-[#171717] dark:text-white"
            >
              ONE WORKFORCE.{' '}
              <span className="bb-crimson-text-gradient">ONE CONNECTED PLATFORM.</span>
            </h2>
          </div>
          <p className="lg:col-span-4 text-sm sm:text-base text-[#737373] dark:text-zinc-400 leading-relaxed">
            Every site connects Builders, Contractors, and Workers around a single verification
            ledger — linking attendance locks, handover codes, and wage accountability in real time.
          </p>
        </div>

        {/* Planetary Visualisation Box + Synchronized Role Story */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT: THREE-PLANET SCIENTIFIC PIXEL-ART VISUALISATION BOX WITH FULL 3D HOVER PHYSICS */}
          <div className="lg:col-span-7 flex flex-col rounded-2xl border border-[#E7E5E4] dark:border-white/[0.09] bg-white/95 dark:bg-[#07080C] shadow-[0_24px_60px_-28px_rgba(234,88,12,0.18)] dark:shadow-none overflow-hidden">
            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerLeave={handleStagePointerLeave}
              className="relative w-full h-[360px] sm:h-[430px] bg-[radial-gradient(62%_56%_at_50%_46%,rgba(255,255,255,0.98)_0%,rgba(255,247,237,0.92)_52%,rgba(250,250,249,0.96)_100%)] dark:bg-none dark:bg-[#07080C] select-none flex items-center justify-center p-2"
            >
              {/* Subtle radial depth vignette (Light warm orange observatory aura / Dark deep space vignette) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(48%_42%_at_24%_22%,rgba(234,88,12,0.10),transparent_65%),radial-gradient(46%_42%_at_78%_28%,rgba(249,115,22,0.10),transparent_65%),radial-gradient(46%_40%_at_52%_82%,rgba(253,186,116,0.12),transparent_65%)] dark:bg-[radial-gradient(64%_58%_at_50%_52%,rgba(255,255,255,0.03),rgba(7,8,12,0.96)_76%)]"
              />

              {/* Aspect-locked 640x400 3D Orbital Stage (SVG conduits + 3 independent GPU-3D planets share exact coordinates) */}
              <div
                ref={tiltFrameRef}
                className="bb-orbital-frame relative w-full max-w-[640px] aspect-[640/400]"
              >
                {/* Orbital Paths, Space Dust, Conduits & Central Verification Ledger Core */}
                <svg
                  viewBox="0 0 640 400"
                  className="w-full h-full block"
                  role="img"
                  aria-label="Orbital paths and central Verification Ledger Core connecting Builder, Contractor, and Worker"
                >
                  {/* Layer 1: Faint Astronomical Crosshair Axes & Geometric Space Dust */}
                  <g className="bb-planet-parallax-bg" aria-hidden="true">
                    <line
                      x1="56"
                      y1={CENTER.y}
                      x2="584"
                      y2={CENTER.y}
                      stroke={isDark ? 'rgba(255,255,255,0.045)' : 'rgba(234,88,12,0.16)'}
                      strokeWidth="0.75"
                      strokeDasharray="3 6"
                    />
                    <line
                      x1={CENTER.x}
                      y1="44"
                      x2={CENTER.x}
                      y2="372"
                      stroke={isDark ? 'rgba(255,255,255,0.045)' : 'rgba(234,88,12,0.16)'}
                      strokeWidth="0.75"
                      strokeDasharray="3 6"
                    />

                    <ellipse
                      cx={CENTER.x}
                      cy={CENTER.y}
                      rx="244"
                      ry="120"
                      fill="none"
                      stroke={isDark ? 'rgba(255,255,255,0.055)' : 'rgba(234,88,12,0.2)'}
                      strokeWidth="0.8"
                      strokeDasharray="2 7"
                    />

                    {FIELD_PARTICLES.map((pt, i) =>
                      pt.cross ? (
                        <g key={i} opacity={isDark ? pt.opacity : pt.opacity + 0.25}>
                          <line
                            x1={pt.x - pt.size}
                            y1={pt.y}
                            x2={pt.x + pt.size}
                            y2={pt.y}
                            stroke={isDark ? '#E4E7EE' : '#EA580C'}
                            strokeWidth="0.8"
                          />
                          <line
                            x1={pt.x}
                            y1={pt.y - pt.size}
                            x2={pt.x}
                            y2={pt.y + pt.size}
                            stroke={isDark ? '#E4E7EE' : '#EA580C'}
                            strokeWidth="0.8"
                          />
                        </g>
                      ) : (
                        <rect
                          key={i}
                          x={pt.x}
                          y={pt.y}
                          width={pt.size}
                          height={pt.size}
                          fill={isDark ? '#D4D8E2' : i % 2 === 0 ? '#EA580C' : '#F97316'}
                          opacity={isDark ? pt.opacity : pt.opacity + 0.2}
                          shapeRendering="crispEdges"
                        />
                      ),
                    )}
                  </g>

                  {/* Layer 2: Delicate Elliptical Orbital Rings */}
                  <g aria-hidden="true">
                    {PLANET_ROLES.map((planet) => {
                      const isFocused = focusRole === planet.id;
                      return (
                        <ellipse
                          key={planet.id}
                          cx={CENTER.x}
                          cy={CENTER.y}
                          rx={planet.orbitRx}
                          ry={planet.orbitRy}
                          fill="none"
                          stroke={
                            isFocused
                              ? planet.accentHex
                              : isDark
                                ? 'rgba(255,255,255,0.14)'
                                : 'rgba(234,88,12,0.24)'
                          }
                          strokeOpacity={isFocused ? (isDark ? 0.52 : 0.85) : 1}
                          strokeWidth={isFocused ? 1.25 : 0.8}
                          strokeDasharray={planet.id === 'contractor' ? '3 4' : undefined}
                          className="transition-all duration-300"
                        />
                      );
                    })}
                  </g>

                  {/* Layer 3: Delicate Connecting Paths from Core to Each Planet (60fps ref-synced) */}
                  <g aria-hidden="true">
                    {PLANET_ROLES.map((planet) => {
                      const isFocused = focusRole === planet.id;
                      const isSelected = selectedRole === planet.id;
                      const initX = CENTER.x + Math.cos(planet.baseAngle) * planet.orbitRx;
                      const initY = CENTER.y + Math.sin(planet.baseAngle) * planet.orbitRy;
                      const initPx = CENTER.x + (initX - CENTER.x) * 0.5;
                      const initPy = CENTER.y + (initY - CENTER.y) * 0.5;
                      return (
                        <g key={planet.id}>
                          <line
                            ref={(el) => {
                              linkLineRefs.current[planet.id] = el;
                            }}
                            x1={CENTER.x}
                            y1={CENTER.y}
                            x2={initX}
                            y2={initY}
                            stroke={
                              isFocused
                                ? planet.accentHex
                                : isDark
                                  ? 'rgba(255,255,255,0.16)'
                                  : 'rgba(234,88,12,0.28)'
                            }
                            strokeOpacity={isFocused ? (isDark ? 0.68 : 0.9) : 0.65}
                            strokeWidth={isFocused ? 1.35 : 0.85}
                            strokeDasharray="3 4"
                            className="transition-colors duration-300"
                          />
                          <rect
                            ref={(el) => {
                              packetRectRefs.current[planet.id] = el;
                            }}
                            x={initPx - 2}
                            y={initPy - 2}
                            width={isFocused ? 4.8 : 3.6}
                            height={isFocused ? 4.8 : 3.6}
                            fill={
                              isFocused
                                ? isDark
                                  ? planet.accentSoftHex
                                  : planet.accentHex
                                : isDark
                                  ? '#D4D8E2'
                                  : '#EA580C'
                            }
                            opacity={isFocused ? 0.95 : 0.65}
                            transform={`rotate(45 ${initPx} ${initPy})`}
                          />
                          <circle
                            ref={(el) => {
                              anchorDotRefs.current[planet.id] = el;
                            }}
                            cx={CENTER.x + (initX - CENTER.x) * 0.24}
                            cy={CENTER.y + (initY - CENTER.y) * 0.24}
                            r="2.2"
                            fill={planet.accentHex}
                            opacity={isSelected ? 1 : 0}
                          />
                        </g>
                      );
                    })}
                  </g>

                  {/* Layer 4: Central VERIFICATION LEDGER CORE */}
                  <g
                    data-agnes-topic="verification-ledger"
                    tabIndex={0}
                    role="img"
                    aria-label="Verification Ledger Core — shared verification layer connecting Builder, Contractor, and Worker"
                    className="focus:outline-none"
                  >
                    <circle cx={CENTER.x} cy={CENTER.y} r="44" fill="transparent" />
                    <g className="bb-core-cw">
                      <circle
                        cx={CENTER.x}
                        cy={CENTER.y}
                        r="42"
                        fill="none"
                        stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(234,88,12,0.34)'}
                        strokeWidth="0.9"
                        strokeDasharray="2 5"
                      />
                      <line x1={CENTER.x} y1={CENTER.y - 46} x2={CENTER.x} y2={CENTER.y - 39} stroke={isDark ? 'rgba(255,255,255,0.4)' : 'rgba(234,88,12,0.75)'} strokeWidth="1.1" />
                      <line x1={CENTER.x} y1={CENTER.y + 39} x2={CENTER.x} y2={CENTER.y + 46} stroke={isDark ? 'rgba(255,255,255,0.4)' : 'rgba(234,88,12,0.75)'} strokeWidth="1.1" />
                      <line x1={CENTER.x - 46} y1={CENTER.y} x2={CENTER.x - 39} y2={CENTER.y} stroke={isDark ? 'rgba(255,255,255,0.4)' : 'rgba(249,115,22,0.75)'} strokeWidth="1.1" />
                      <line x1={CENTER.x + 39} y1={CENTER.y} x2={CENTER.x + 46} y2={CENTER.y} stroke={isDark ? 'rgba(255,255,255,0.4)' : 'rgba(249,115,22,0.75)'} strokeWidth="1.1" />
                    </g>

                    <g className="bb-core-ccw">
                      <polygon
                        points={`${CENTER.x},${CENTER.y - 30} ${CENTER.x + 26},${CENTER.y - 15} ${CENTER.x + 26},${CENTER.y + 15} ${CENTER.x},${CENTER.y + 30} ${CENTER.x - 26},${CENTER.y + 15} ${CENTER.x - 26},${CENTER.y - 15}`}
                        fill={isDark ? '#0B0D14' : '#FFFFFF'}
                        fillOpacity={isDark ? '0.92' : '0.96'}
                        stroke={isDark ? 'rgba(255,255,255,0.34)' : 'rgba(234,88,12,0.52)'}
                        strokeWidth="1"
                      />
                      <line x1={CENTER.x} y1={CENTER.y - 30} x2={CENTER.x} y2={CENTER.y + 30} stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(234,88,12,0.24)'} strokeWidth="0.7" />
                      <line x1={CENTER.x - 26} y1={CENTER.y - 15} x2={CENTER.x + 26} y2={CENTER.y + 15} stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(234,88,12,0.24)'} strokeWidth="0.7" />
                      <line x1={CENTER.x + 26} y1={CENTER.y - 15} x2={CENTER.x - 26} y2={CENTER.y + 15} stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(234,88,12,0.24)'} strokeWidth="0.7" />
                    </g>

                    <polygon
                      points={`${CENTER.x},${CENTER.y - 17} ${CENTER.x + 17},${CENTER.y} ${CENTER.x},${CENTER.y + 17} ${CENTER.x - 17},${CENTER.y}`}
                      fill={isDark ? '#12141E' : '#FFF7ED'}
                      stroke={isDark ? '#D15652' : '#EA580C'}
                      strokeWidth="1.25"
                    />
                    <polygon
                      points={`${CENTER.x},${CENTER.y - 9} ${CENTER.x + 9},${CENTER.y} ${CENTER.x},${CENTER.y + 9} ${CENTER.x - 9},${CENTER.y}`}
                      fill={isDark ? '#C94B47' : '#F97316'}
                      fillOpacity={isDark ? '0.22' : '0.28'}
                      stroke={isDark ? '#F1F3F8' : '#C2410C'}
                      strokeWidth="0.9"
                    />

                    <rect x={CENTER.x - 2} y={CENTER.y - 19} width="4" height="4" fill={isDark ? '#F1F3F8' : '#EA580C'} shapeRendering="crispEdges" />
                    <rect x={CENTER.x - 2} y={CENTER.y + 15} width="4" height="4" fill={isDark ? '#F1F3F8' : '#EA580C'} shapeRendering="crispEdges" />
                    <rect x={CENTER.x - 19} y={CENTER.y - 2} width="4" height="4" fill={isDark ? '#D86F66' : '#F97316'} shapeRendering="crispEdges" />
                    <rect x={CENTER.x + 15} y={CENTER.y - 2} width="4" height="4" fill={isDark ? '#D86F66' : '#F97316'} shapeRendering="crispEdges" />
                    <rect x={CENTER.x - 2} y={CENTER.y - 2} width="4" height="4" fill={isDark ? '#D86F66' : '#C2410C'} shapeRendering="crispEdges" />
                  </g>
                </svg>

                {/* Layer 4.5: Animated Luminous Asteroid Belt / Particle Orbit (Pointer-transparent, strictly beneath planet sprites) */}
                <canvas
                  ref={beltCanvasRef}
                  aria-hidden="true"
                  className="bb-asteroid-belt-layer pointer-events-none absolute inset-0 w-full h-full z-[2]"
                />

                {/* Layer 5: THREE INDEPENDENT GPU-3D PLANETS (Exact same pixel-art design, true 3D cursor tilt + Z-depth parallax) */}
                {PLANET_ROLES.map((planet) => {
                  const isSelected = selectedRole === planet.id;
                  const isHovered = hoveredRole === planet.id;
                  const isActive = isSelected || isHovered;
                  const spriteRuns =
                    blinkingRole === planet.id
                      ? COMPILED_SPRITES[planet.id].blink
                      : COMPILED_SPRITES[planet.id].open;
                  const initLeft = `${(((CENTER.x + Math.cos(planet.baseAngle) * planet.orbitRx) / STAGE_WIDTH) * 100).toFixed(3)}%`;
                  const initTop = `${(((CENTER.y + Math.sin(planet.baseAngle) * planet.orbitRy) / STAGE_HEIGHT) * 100).toFixed(3)}%`;

                  return (
                    <button
                      key={planet.id}
                      ref={(el) => {
                        planetButtonRefs.current[planet.id] = el;
                        if (el && !el.style.left) {
                          el.style.left = initLeft;
                          el.style.top = initTop;
                        }
                      }}
                      type="button"
                      data-agnes-topic={`planet-${planet.id}`}
                      aria-label={`Select ${planet.label} planet — ${planet.tag}`}
                      aria-pressed={isSelected}
                      onPointerMove={(e) => handlePlanetPointerMove(planet.id, e)}
                      onPointerEnter={(e) => handlePlanetPointerMove(planet.id, e)}
                      onPointerLeave={() => handlePlanetPointerLeave(planet.id)}
                      onFocus={() => handlePlanetFocus(planet.id)}
                      onBlur={() => handlePlanetPointerLeave(planet.id)}
                      onClick={() => setSelectedRole(planet.id)}
                      className={`bb-planet-node-3d absolute cursor-pointer bg-transparent border-0 p-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-full ${
                        isHovered ? 'z-20' : isSelected ? 'z-10' : 'z-[5]'
                      }`}
                    >
                      {/* Sub-layer A (Z = 0px): Planetary surface, orbital ring & selection reticle */}
                      <svg
                        viewBox="-56 -56 112 112"
                        className="bb-planet-layer-base pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        <defs>
                          <radialGradient
                            id={`bb-planet-surface-${planet.id}`}
                            cx="36%"
                            cy="32%"
                            r="72%"
                          >
                            <stop offset="0%" stopColor={planet.surfaceMidHex} />
                            <stop offset="68%" stopColor={planet.surfaceDarkHex} />
                            <stop offset="100%" stopColor="#0A0C12" />
                          </radialGradient>
                        </defs>

                        {/* Outer scientific selection reticle */}
                        <circle
                          cx="0"
                          cy="4"
                          r={isActive ? 34 : 30}
                          fill="none"
                          stroke={planet.accentHex}
                          strokeOpacity={isSelected ? (isDark ? 0.68 : 0.9) : isHovered ? 0.65 : isDark ? 0.14 : 0.34}
                          strokeWidth={isSelected ? 1.25 : 0.85}
                          strokeDasharray={isSelected ? undefined : '2 4'}
                        />

                        {/* Subtle tilted planetary ring hairline */}
                        <ellipse
                          cx="0"
                          cy="11"
                          rx="34"
                          ry="10"
                          fill="none"
                          stroke={
                            isActive
                              ? isDark
                                ? planet.accentSoftHex
                                : planet.accentHex
                              : isDark
                                ? 'rgba(255,255,255,0.18)'
                                : 'rgba(234,88,12,0.28)'
                          }
                          strokeOpacity={isActive ? 0.65 : 0.38}
                          strokeWidth="0.9"
                          transform="rotate(-11 0 11)"
                        />

                        {/* Miniature restrained planetary sphere beneath character */}
                        <circle
                          cx="0"
                          cy="10"
                          r="23"
                          fill={`url(#bb-planet-surface-${planet.id})`}
                          stroke={
                            isActive
                              ? planet.accentHex
                              : isDark
                                ? 'rgba(255,255,255,0.22)'
                                : 'rgba(234,88,12,0.34)'
                          }
                          strokeWidth={isActive ? 1.3 : 0.9}
                        />

                        {/* Delicate planetary meridian hairline + small crater pixel dots */}
                        <path
                          d="M -19 13 Q 0 21 19 13"
                          fill="none"
                          stroke={planet.accentSoftHex}
                          strokeOpacity="0.22"
                          strokeWidth="0.75"
                        />
                        <rect x="-11" y="15" width="3" height="2" fill={planet.accentSoftHex} opacity="0.22" shapeRendering="crispEdges" />
                        <rect x="7" y="18" width="2" height="2" fill={planet.accentSoftHex} opacity="0.2" shapeRendering="crispEdges" />
                      </svg>

                      {/* Sub-layer B (Z = 4px): Counter-shifting grounding shadow */}
                      <svg
                        viewBox="-56 -56 112 112"
                        className="bb-planet-layer-shadow pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        <ellipse cx="0" cy="7" rx="11" ry="3.2" fill="#05060A" opacity="0.65" />
                      </svg>

                      {/* Sub-layer C (Z = 24px): Floating Expressive 24x24 Pixel-Art Character */}
                      <svg
                        viewBox="-56 -56 112 112"
                        className="bb-planet-layer-char pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        <g className={isHovered ? 'bb-char-hover' : 'bb-char-idle'}>
                          <g transform="translate(-24, -36) scale(2)">
                            {spriteRuns.map((run, rIdx) => (
                              <rect
                                key={rIdx}
                                x={run.x}
                                y={run.y}
                                width={run.w}
                                height={1}
                                fill={run.fill}
                                shapeRendering="crispEdges"
                              />
                            ))}
                          </g>
                        </g>
                      </svg>

                      {/* Sub-layer D (Z = 14px): Quiet Scientific Role Label */}
                      <svg
                        viewBox="-56 -56 112 112"
                        className="bb-planet-layer-label pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        <g transform="translate(0, 46)">
                          <text
                            x="0"
                            y="0"
                            textAnchor="middle"
                            fontSize="10.5"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight={isActive ? '700' : '600'}
                            letterSpacing="0.08em"
                            fill={
                              isDark
                                ? isActive
                                  ? '#F4F6FA'
                                  : '#9CA3AF'
                                : isActive
                                  ? '#0F172A'
                                  : '#475569'
                            }
                          >
                            {planet.label.toUpperCase()}
                          </text>
                          {isSelected && (
                            <rect
                              x="-12"
                              y="5"
                              width="24"
                              height="1.8"
                              fill={planet.accentHex}
                              shapeRendering="crispEdges"
                            />
                          )}
                        </g>
                      </svg>
                    </button>
                  );
                })}
              </div>

              {/* Preserved Box HUD Labels */}
              <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-center justify-between gap-2 text-[11px] font-mono text-[#737373] dark:text-zinc-400">
                <span className="px-2.5 py-1 rounded-md bg-white/92 border border-[#FED7AA] text-[#9A3412] font-semibold shadow-xs dark:shadow-none dark:bg-[#0B0D14]/95 dark:border-white/10 dark:text-zinc-200 tracking-wide">
                  VERIFICATION LEDGER CORE
                </span>
                <span className="hidden sm:inline px-2.5 py-1 rounded-md bg-white/92 border border-[#E7E5E4] text-[#737373] shadow-xs dark:shadow-none dark:bg-[#0B0D14]/95 dark:border-white/10 dark:text-zinc-400">
                  Hover to tilt · Select a planet or role below
                </span>
              </div>
            </div>

            {/* Preserved Three-Role Selection Panel (Builder, Contractor, Worker ONLY) */}
            <div
              role="tablist"
              aria-label="Inspect ecosystem participant node"
              className="grid grid-cols-3 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-white/95 dark:bg-[#0B0C13]"
            >
              {PLANET_ROLES.map((planet) => {
                const Icon = ROLE_ICONS[planet.id];
                const isSelected = selectedRole === planet.id;
                return (
                  <button
                    key={planet.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-agnes-topic={`planet-${planet.id}`}
                    onClick={() => setSelectedRole(planet.id)}
                    onMouseEnter={() => handlePlanetFocus(planet.id)}
                    onMouseLeave={() => handlePlanetPointerLeave(planet.id)}
                    className={`px-4 py-3.5 text-left transition-colors cursor-pointer border-r last:border-r-0 border-[#E7E5E4] dark:border-white/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#EA580C] dark:focus-visible:ring-white/40 ${
                      isSelected
                        ? planet.tabActiveClass
                        : 'text-[#737373] hover:text-[#171717] hover:bg-[#FFF7ED]/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/[0.03] border-t-2 border-t-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className={`w-4 h-4 ${isSelected ? planet.accentTextClass : 'text-[#737373] dark:text-zinc-500'}`}
                      />
                      <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-[#737373] dark:text-zinc-500">
                        {planet.tag}
                      </span>
                    </div>
                    <div className="mt-1.5 font-display text-sm font-bold whitespace-nowrap">
                      {planet.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Synchronized Participant Architecture Readout (Preserved Structure) */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E7E5E4] dark:border-white/[0.09] bg-white/94 dark:bg-[#0B0C12] backdrop-blur-sm shadow-[0_22px_54px_-28px_rgba(234,88,12,0.16)] dark:shadow-none p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold uppercase tracking-wider ${activeMeta.badgeClass} ${activeMeta.accentTextClass}`}
                >
                  <ActiveIcon className="w-3.5 h-3.5" />
                  <span>
                    {activeMeta.label} · {activeMeta.tag}
                  </span>
                </div>
                <Layers className="w-4 h-4 text-[#F97316] dark:text-zinc-600" />
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white leading-snug">
                  {activeMeta.headline}
                </h3>
                <p className="text-sm text-[#737373] dark:text-zinc-300 leading-relaxed">
                  {activeMeta.description}
                </p>
              </div>

              {/* Connection Flow Matrix */}
              <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-br from-[#FFF7ED]/75 via-[#FAFAF9] to-white dark:bg-none dark:bg-[#07080D] p-4 space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#EA580C] dark:text-zinc-500 font-semibold">
                  Connected Data Path
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="text-[#737373] dark:text-zinc-500">Receives / Anchors</div>
                    <div className="font-semibold text-[#171717] dark:text-zinc-100">
                      {activeMeta.connectionFrom}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[#737373] dark:text-zinc-500">Propagates To</div>
                    <div className="font-semibold text-[#171717] dark:text-zinc-100">
                      {activeMeta.connectionTo}
                    </div>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-[#E7E5E4] dark:border-white/[0.07] flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{activeMeta.verifiedSignal}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#737373] dark:text-zinc-400">
                Inspect full interactive workflows for{' '}
                <span className="text-[#171717] dark:text-white font-semibold">{activeMeta.label}</span>
              </div>
              <button
                type="button"
                onClick={() => onExploreRole?.(activeMeta.id)}
                className="bb-vibrant-cta px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                <span>Open Role Explorer</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Ecosystem3DSculpture;
