import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useReducedMotion } from 'motion/react';
import { AgnesMascot, type AgnesState } from '../agnes';
import { useTheme } from '../../hooks/useTheme';

interface Agnes3DStageProps {
  mood: AgnesState;
  onClickAgnes?: () => void;
  className?: string;
}

interface MoodPalette {
  eye: number;
  ring: number;
  secondaryRing: number;
  rim: number;
  counterRim: number;
}

const MOOD_COLORS: Record<AgnesState, MoodPalette> = {
  idle: {
    eye: 0xf8fafc,
    ring: 0xe14942,
    secondaryRing: 0x7dd3fc,
    rim: 0xdc2626,
    counterRim: 0x93c5fd,
  },
  greeting: {
    eye: 0x34d399,
    ring: 0x10b981,
    secondaryRing: 0xa5f3fc,
    rim: 0xe14942,
    counterRim: 0x34d399,
  },
  thinking: {
    eye: 0x38bdf8,
    ring: 0x38bdf8,
    secondaryRing: 0xc4b5fd,
    rim: 0x60a5fa,
    counterRim: 0xc4b5fd,
  },
  listening: {
    eye: 0xfbbf24,
    ring: 0xf59e0b,
    secondaryRing: 0x93c5fd,
    rim: 0xe14942,
    counterRim: 0x7dd3fc,
  },
  success: {
    eye: 0x34d399,
    ring: 0x10b981,
    secondaryRing: 0x6ee7b7,
    rim: 0x34d399,
    counterRim: 0xbae6fd,
  },
  warning: {
    eye: 0xfbbf24,
    ring: 0xf59e0b,
    secondaryRing: 0xfb7185,
    rim: 0xf59e0b,
    counterRim: 0xf87171,
  },
  error: {
    eye: 0xfb7185,
    ring: 0xf43f5e,
    secondaryRing: 0xfca5a5,
    rim: 0xf43f5e,
    counterRim: 0xc4b5fd,
  },
};

function createHelmetDotTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.55, '#dc2626');
    grad.addColorStop(1, '#991b1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let y = 12; y < 512; y += 18) {
      for (let x = 12; x < 512; x += 18) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  return tex;
}

function createContactShadowTexture(isDark: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    if (isDark) {
      grad.addColorStop(0, 'rgba(0,0,0,0.72)');
      grad.addColorStop(0.45, 'rgba(225,73,66,0.16)');
      grad.addColorStop(0.75, 'rgba(125,211,252,0.06)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, 'rgba(154,52,18,0.28)');
      grad.addColorStop(0.42, 'rgba(234,88,12,0.14)');
      grad.addColorStop(0.74, 'rgba(249,115,22,0.07)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChamberFloorTexture(maxAnisotropy: number, isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const half = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Subtle radial optical base glow
    const baseGrad = ctx.createRadialGradient(half, half, 12, half, half, half * 0.94);
    if (isDark) {
      baseGrad.addColorStop(0, 'rgba(24, 28, 40, 0.52)');
      baseGrad.addColorStop(0.58, 'rgba(15, 18, 28, 0.24)');
      baseGrad.addColorStop(1, 'rgba(8, 9, 14, 0)');
    } else {
      baseGrad.addColorStop(0, 'rgba(255, 237, 213, 0.65)');
      baseGrad.addColorStop(0.56, 'rgba(255, 247, 237, 0.36)');
      baseGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.94, 0, Math.PI * 2);
    ctx.fill();

    // Precision concentric calibration rings
    const rings = isDark
      ? [
          { r: half * 0.42, stroke: 'rgba(248, 250, 252, 0.14)', width: 1.2 },
          { r: half * 0.66, stroke: 'rgba(186, 230, 253, 0.18)', width: 1.4 },
          { r: half * 0.88, stroke: 'rgba(221, 214, 254, 0.12)', width: 1.0 },
        ]
      : [
          { r: half * 0.42, stroke: 'rgba(234, 88, 12, 0.34)', width: 1.4 },
          { r: half * 0.66, stroke: 'rgba(249, 115, 22, 0.38)', width: 1.6 },
          { r: half * 0.88, stroke: 'rgba(251, 146, 60, 0.28)', width: 1.2 },
        ];
    rings.forEach(({ r, stroke, width }) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Precision radial degree ticks around the observation deck
    const tickCount = 72;
    for (let i = 0; i < tickCount; i += 1) {
      const angle = (i / tickCount) * Math.PI * 2;
      const major = i % 6 === 0;
      const rInner = half * (major ? 0.69 : 0.72);
      const rOuter = half * (major ? 0.78 : 0.75);
      ctx.strokeStyle = isDark
        ? major
          ? 'rgba(225, 73, 66, 0.55)'
          : 'rgba(186, 230, 253, 0.22)'
        : major
          ? 'rgba(234, 88, 12, 0.68)'
          : 'rgba(249, 115, 22, 0.32)';
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(angle) * rInner, half + Math.sin(angle) * rInner);
      ctx.lineTo(half + Math.cos(angle) * rOuter, half + Math.sin(angle) * rOuter);
      ctx.stroke();
    }

    // Cardinal optical crosshairs
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(234, 88, 12, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half - half * 0.86, half);
    ctx.lineTo(half - half * 0.46, half);
    ctx.moveTo(half + half * 0.46, half);
    ctx.lineTo(half + half * 0.86, half);
    ctx.moveTo(half, half - half * 0.86);
    ctx.lineTo(half, half - half * 0.46);
    ctx.moveTo(half, half + half * 0.46);
    ctx.lineTo(half, half + half * 0.86);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  return tex;
}

function createParticleSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(224, 242, 254, 0.72)');
    grad.addColorStop(0.65, 'rgba(196, 181, 253, 0.16)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Signature 3D Procedural Agnes Observation Chamber built with Three.js PBR studio rendering.
 * Preserves Agnes's exact 12-part helmet/visor/torso character model, cursor-tracking gaze,
 * breathing, blink cycle, and all 6 expression states while elevating lighting, depth,
 * multi-plane orbital telemetry rings, calibrated chamber pedestal, and floating atmospheric particles.
 */
export function Agnes3DStage({ mood, onClickAgnes, className = '' }: Agnes3DStageProps) {
  const { theme, isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const prefersReduced = Boolean(useReducedMotion());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const moodRef = useRef<AgnesState>(mood);
  moodRef.current = mood;

  const pointerRef = useRef<{ x: number; y: number; hovered: boolean }>({
    x: 0,
    y: 0,
    hovered: false,
  });
  const clickPulseRef = useRef(0);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect Software WebGL cleanly from GPU renderer string (never UA)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 520;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 40);
    camera.position.set(0, 0.36, 5.55);
    camera.lookAt(0, 0.08, 0);

    // Studio RoomEnvironment reflection map for high-metalness graphite & clearcoat ceramic
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Sculptural 4-light futuristic observation studio rig (warm key, cool sky/obsidian fill, dual rim lights)
    const hemi = new THREE.HemisphereLight(0xcce7ff, 0x10111a, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3e6, 2.35);
    keyLight.position.set(3.4, 5.0, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.6;
      keyLight.shadow.camera.right = 2.6;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -2.6;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    // Mood-reactive primary sculptural rim light (coral-red / state tinted)
    const rimLight = new THREE.DirectionalLight(0xe14942, 2.05);
    rimLight.position.set(-3.8, 2.5, -2.9);
    scene.add(rimLight);

    // Cool cyan/lavender counter-rim light for crisp futuristic edge definition
    const counterRimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
    counterRimLight.position.set(3.2, -0.4, -3.4);
    scene.add(counterRimLight);

    // Disposables registry
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const helmetTex = createHelmetDotTexture(maxAniso);
    const darkShadowTex = createContactShadowTexture(true);
    const lightShadowTex = createContactShadowTexture(false);
    const darkFloorTex = createChamberFloorTexture(maxAniso, true);
    const lightFloorTex = createChamberFloorTexture(maxAniso, false);
    const particleTex = createParticleSpriteTexture();
    textures.push(helmetTex, darkShadowTex, lightShadowTex, darkFloorTex, lightFloorTex, particleTex);

    // Preserved Agnes PBR Materials (varied roughness/metalness/clearcoat)
    const ceramicMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f5f9,
        roughness: 0.32,
        metalness: 0.06,
        clearcoat: 0.5,
        clearcoatRoughness: 0.2,
      }),
    );

    const helmetMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: helmetTex,
        roughness: 0.22,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      }),
    );

    const graphiteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222533,
        roughness: 0.42,
        metalness: 0.82,
      }),
    );

    const visorMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x08090f,
        roughness: 0.06,
        metalness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      }),
    );

    const eyeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xf8fafc,
        emissiveIntensity: 1.85,
        roughness: 0.15,
        metalness: 0.05,
      }),
    );

    const accentRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe14942,
        emissive: 0xdc2626,
        emissiveIntensity: 1.25,
        roughness: 0.26,
        metalness: 0.68,
      }),
    );

    const secondaryOrbitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.72,
        transparent: true,
        opacity: 0.58,
      }),
    );

    const pedestalRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1f2b,
        roughness: 0.36,
        metalness: 0.85,
      }),
    );

    const ridgeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.72,
      }),
    );

    // Root Scene Group
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Chamber Grounding: Contact Shadow + Calibrated Observation Deck Disc (Y-offset to avoid Z-fighting)
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: isDarkRef.current ? darkShadowTex : lightShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: isDarkRef.current ? 0.82 : 0.65,
      }),
    );
    const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.9, 2.9)), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.32;
    rootGroup.add(shadowPlane);

    const chamberDeckMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: isDarkRef.current ? darkFloorTex : lightFloorTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      }),
    );
    const chamberDeckDisc = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.45, 3.45)),
      chamberDeckMat,
    );
    chamberDeckDisc.rotation.x = -Math.PI / 2;
    chamberDeckDisc.position.y = -1.29;
    rootGroup.add(chamberDeckDisc);

    // Anodized graphite base calibration ring around pedestal
    const pedestalBaseRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.16, 0.016, 12, 72)),
      pedestalRingMat,
    );
    pedestalBaseRing.rotation.x = Math.PI / 2;
    pedestalBaseRing.position.y = -1.27;
    rootGroup.add(pedestalBaseRing);

    // =========================================================================
    // PRESERVED COMPOSITE 12-PART AGNES CHARACTER MODEL (Identity & Proportions 100% Intact)
    // =========================================================================
    const agnesBody = new THREE.Group();
    rootGroup.add(agnesBody);

    // 1. Torso Sculpted Shell
    const torsoMesh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.56, 0.5, 16, 28)),
      ceramicMat,
    );
    torsoMesh.position.set(0, -0.48, 0);
    torsoMesh.scale.set(1, 0.96, 0.88);
    torsoMesh.castShadow = !isSoftwareGl;
    agnesBody.add(torsoMesh);

    // 2. Crimson Collar Trim
    const collarMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.47, 0.058, 14, 42)),
      accentRingMat,
    );
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.set(0, -0.02, 0.02);
    agnesBody.add(collarMesh);

    // 3. Chest Trust Shield Emblem
    const shieldFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.34, 0.1)),
      graphiteMat,
    );
    shieldFrame.position.set(0, -0.42, 0.48);
    agnesBody.add(shieldFrame);

    const shieldCore = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.095, 0)),
      eyeMat,
    );
    shieldCore.position.set(0, -0.42, 0.55);
    agnesBody.add(shieldCore);

    // 4 & 5. Floating Articulated Arms
    const leftArm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.13, 0.38, 10, 18)),
      ceramicMat,
    );
    leftArm.position.set(-0.78, -0.46, 0.06);
    leftArm.rotation.z = 0.26;
    agnesBody.add(leftArm);

    const rightArm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.13, 0.38, 10, 18)),
      ceramicMat,
    );
    rightArm.position.set(0.78, -0.46, 0.06);
    rightArm.rotation.z = -0.26;
    agnesBody.add(rightArm);

    // Head Group (rotates independently toward cursor)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.52, 0);
    agnesBody.add(headGroup);

    // 6. Ceramic Head Chassis
    const headShell = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.68, 32, 24)),
      ceramicMat,
    );
    headShell.scale.set(1.06, 0.88, 0.94);
    headShell.castShadow = !isSoftwareGl;
    headGroup.add(headShell);

    // 7. Curved Obsidian Faceplate Visor
    const visorMesh = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(
          0.62,
          32,
          24,
          -Math.PI * 0.36,
          Math.PI * 0.72,
          Math.PI * 0.32,
          Math.PI * 0.42,
        ),
      ),
      visorMat,
    );
    visorMesh.scale.set(1.06, 0.92, 1.02);
    visorMesh.rotation.y = Math.PI / 2;
    visorMesh.position.set(0, -0.05, 0.08);
    headGroup.add(visorMesh);

    // 8. Expressive Eyes Group (tracks pointer inside visor)
    const eyesGroup = new THREE.Group();
    eyesGroup.position.set(0, -0.04, 0.62);
    headGroup.add(eyesGroup);

    const leftEye = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.072, 0.11, 8, 14)),
      eyeMat,
    );
    leftEye.position.set(-0.21, 0.03, 0);
    eyesGroup.add(leftEye);

    const rightEye = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.072, 0.11, 8, 14)),
      eyeMat,
    );
    rightEye.position.set(0.21, 0.03, 0);
    eyesGroup.add(rightEye);

    // Mouth Arc
    const mouthMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.11, 0.022, 8, 22, Math.PI * 0.82)),
      eyeMat,
    );
    mouthMesh.rotation.z = Math.PI * 1.09;
    mouthMesh.position.set(0, -0.14, 0.01);
    eyesGroup.add(mouthMesh);

    // 9. Signature Crimson Safety Helmet Dome
    const helmetDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.74, 34, 22, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      helmetMat,
    );
    helmetDome.scale.set(1.04, 0.94, 1.02);
    helmetDome.position.set(0, 0.08, -0.02);
    helmetDome.castShadow = !isSoftwareGl;
    headGroup.add(helmetDome);

    // 10. Structural Central Safety Ridge
    const ridgeMesh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.12, 0.56, 10, 18)),
      ridgeMat,
    );
    ridgeMesh.rotation.x = Math.PI / 2;
    ridgeMesh.position.set(0, 0.66, 0.02);
    ridgeMesh.scale.set(1.05, 1.0, 0.72);
    headGroup.add(ridgeMesh);

    // 11. Brushed Graphite Hard-Hat Brim
    const brimMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.75, 0.068, 14, 48)),
      graphiteMat,
    );
    brimMesh.rotation.x = Math.PI / 2 + 0.08;
    brimMesh.scale.set(1.05, 1.12, 0.72);
    brimMesh.position.set(0, 0.12, 0.06);
    headGroup.add(brimMesh);

    // 12. Dual Side Comms Pods
    const leftPod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.14, 18)),
      graphiteMat,
    );
    leftPod.rotation.z = Math.PI / 2;
    leftPod.position.set(-0.74, -0.02, 0);
    headGroup.add(leftPod);

    const rightPod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.14, 18)),
      graphiteMat,
    );
    rightPod.rotation.z = Math.PI / 2;
    rightPod.position.set(0.74, -0.02, 0);
    headGroup.add(rightPod);

    // =========================================================================
    // ELEVATED OBSERVATION CHAMBER ORBITAL ELEMENTS & FLOATING PARTICLES
    // =========================================================================
    const orbitalSystem = new THREE.Group();
    orbitalSystem.position.y = 0.06;
    rootGroup.add(orbitalSystem);

    // Primary Mood-Reactive Orbital Intelligence Halo
    const orbitalRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.42, 0.015, 14, 84)),
      accentRingMat,
    );
    orbitalRing.rotation.x = Math.PI * 0.43;
    orbitalRing.rotation.y = 0.26;
    orbitalSystem.add(orbitalRing);

    // Secondary Counter-Inclined Fine Cyan/Lavender Telemetry Ring
    const secondaryOrbitRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.74, 0.0085, 12, 96)),
      secondaryOrbitMat,
    );
    secondaryOrbitRing.rotation.x = Math.PI * 0.56;
    secondaryOrbitRing.rotation.y = -0.34;
    orbitalSystem.add(secondaryOrbitRing);

    // Subtle Outer Dashed Calibration Meridian (LineSegments)
    const tickSegments: number[] = [];
    const meridianRadius = 1.98;
    const dashCount = 48;
    for (let i = 0; i < dashCount; i += 1) {
      const a0 = (i / dashCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / (dashCount * 2.4);
      tickSegments.push(
        Math.cos(a0) * meridianRadius,
        0,
        Math.sin(a0) * meridianRadius,
        Math.cos(a1) * meridianRadius,
        0,
        Math.sin(a1) * meridianRadius,
      );
    }
    const meridianGeo = trackGeo(new THREE.BufferGeometry());
    meridianGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickSegments, 3));
    const meridianMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.16,
      }),
    );
    const outerMeridian = new THREE.LineSegments(meridianGeo, meridianMat);
    outerMeridian.rotation.x = 0.24;
    outerMeridian.rotation.z = -0.14;
    orbitalSystem.add(outerMeridian);

    // 3 Tiny Luminous Orbital Telemetry Nodes riding along the primary & secondary rings
    const satelliteGeo = trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const satellites: { mesh: THREE.Mesh; radius: number; speed: number; phase: number; tiltX: number; tiltY: number }[] = [
      { mesh: new THREE.Mesh(satelliteGeo, eyeMat), radius: 1.42, speed: 0.42, phase: 0.4, tiltX: Math.PI * 0.43, tiltY: 0.26 },
      { mesh: new THREE.Mesh(satelliteGeo, secondaryOrbitMat), radius: 1.74, speed: -0.31, phase: 2.5, tiltX: Math.PI * 0.56, tiltY: -0.34 },
      { mesh: new THREE.Mesh(satelliteGeo, accentRingMat), radius: 1.74, speed: -0.31, phase: 5.6, tiltX: Math.PI * 0.56, tiltY: -0.34 },
    ];
    satellites.forEach((sat) => {
      orbitalSystem.add(sat.mesh);
    });

    // Delicate 3D Floating Atmospheric Particle Field (Dual-Theme Palettes, Zero GC per frame)
    const particleCount = 92;
    const rand = seededRand(20260809);
    const particlePositions = new Float32Array(particleCount * 3);
    const darkParticleColors = new Float32Array(particleCount * 3);
    const lightParticleColors = new Float32Array(particleCount * 3);
    const activeParticleColors = new Float32Array(particleCount * 3);
    const particleSeeds = new Float32Array(particleCount * 4); // [radius, angle, baseY, speed]

    const darkPaletteHex = [0xf8fafc, 0xbae6fd, 0x93c5fd, 0xddd6fe, 0xf87171];
    const lightPaletteHex = [0xea580c, 0xf97316, 0xfb923c, 0xd97706, 0xfdba74];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < particleCount; i += 1) {
      const r = 1.2 + rand() * 1.45;
      const angle = rand() * Math.PI * 2;
      const y = (rand() - 0.5) * 2.55;
      const speed = (0.045 + rand() * 0.085) * (rand() > 0.25 ? 1 : -1);

      particleSeeds[i * 4] = r;
      particleSeeds[i * 4 + 1] = angle;
      particleSeeds[i * 4 + 2] = y;
      particleSeeds[i * 4 + 3] = speed;

      particlePositions[i * 3] = Math.cos(angle) * r;
      particlePositions[i * 3 + 1] = y;
      particlePositions[i * 3 + 2] = Math.sin(angle) * r;

      const roll = rand();
      const idx =
        roll < 0.36 ? 0 : roll < 0.64 ? 1 : roll < 0.8 ? 2 : roll < 0.93 ? 3 : 4;

      tmpColor.setHex(darkPaletteHex[idx]);
      darkParticleColors[i * 3] = tmpColor.r;
      darkParticleColors[i * 3 + 1] = tmpColor.g;
      darkParticleColors[i * 3 + 2] = tmpColor.b;

      tmpColor.setHex(lightPaletteHex[idx]);
      lightParticleColors[i * 3] = tmpColor.r;
      lightParticleColors[i * 3 + 1] = tmpColor.g;
      lightParticleColors[i * 3 + 2] = tmpColor.b;
    }

    activeParticleColors.set(isDarkRef.current ? darkParticleColors : lightParticleColors);

    const particleGeo = trackGeo(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(particlePositions, 3);
    const colorAttr = new THREE.BufferAttribute(activeParticleColors, 3);
    particleGeo.setAttribute('position', posAttr);
    particleGeo.setAttribute('color', colorAttr);

    const particleMat = trackMat(
      new THREE.PointsMaterial({
        size: isDarkRef.current ? 0.095 : 0.11,
        map: particleTex,
        vertexColors: true,
        transparent: true,
        opacity: isDarkRef.current ? 0.72 : 0.82,
        depthWrite: false,
        blending: isDarkRef.current ? THREE.AdditiveBlending : THREE.NormalBlending,
        sizeAttenuation: true,
      }),
    );

    const floatingParticles = new THREE.Points(particleGeo, particleMat);
    floatingParticles.frustumCulled = false;
    rootGroup.add(floatingParticles);

    let appliedDarkTheme: boolean | null = null;
    const syncSceneTheme = (dark: boolean) => {
      if (appliedDarkTheme === dark) return;
      appliedDarkTheme = dark;
      hemi.color.setHex(dark ? 0xcce7ff : 0xfff7ed);
      hemi.groundColor.setHex(dark ? 0x10111a : 0xffedd5);
      hemi.intensity = dark ? 0.92 : 1.28;
      shadowMat.map = dark ? darkShadowTex : lightShadowTex;
      shadowMat.opacity = dark ? 0.82 : 0.65;
      shadowMat.needsUpdate = true;
      chamberDeckMat.map = dark ? darkFloorTex : lightFloorTex;
      chamberDeckMat.needsUpdate = true;
      pedestalRingMat.color.setHex(dark ? 0x1c1f2b : 0xea580c);
      meridianMat.color.setHex(dark ? 0xcbd5e1 : 0xf97316);
      meridianMat.opacity = dark ? 0.16 : 0.32;
      activeParticleColors.set(dark ? darkParticleColors : lightParticleColors);
      colorAttr.needsUpdate = true;
      particleMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      particleMat.size = dark ? 0.095 : 0.11;
      particleMat.opacity = dark ? 0.72 : 0.82;
      particleMat.needsUpdate = true;
    };
    syncSceneTheme(isDarkRef.current);

    // Reusable color & math helpers (zero GC inside animation loop)
    const _targetEyeColor = new THREE.Color();
    const _targetRingColor = new THREE.Color();
    const _targetSecondaryRingColor = new THREE.Color();
    const _targetRimColor = new THREE.Color();
    const _targetCounterRimColor = new THREE.Color();
    const _satVec = new THREE.Vector3();
    const _satEuler = new THREE.Euler();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pause animation automatically when scrolled out of viewport
    let inView = true;
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 },
    );
    io.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let blinkTimer = 2.6;
    let blinkProgress = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (inView) {
        syncSceneTheme(isDarkRef.current);
        const activeMood = moodRef.current;
        const colors = MOOD_COLORS[activeMood] ?? MOOD_COLORS.idle;
        const colorLerp = 1 - Math.exp(-6.2 * dt);

        _targetEyeColor.setHex(colors.eye);
        _targetRingColor.setHex(colors.ring);
        _targetSecondaryRingColor.setHex(colors.secondaryRing);
        _targetRimColor.setHex(colors.rim);
        _targetCounterRimColor.setHex(colors.counterRim);

        eyeMat.color.lerp(_targetEyeColor, colorLerp);
        eyeMat.emissive.lerp(_targetEyeColor, colorLerp);
        accentRingMat.color.lerp(_targetRingColor, colorLerp);
        accentRingMat.emissive.lerp(_targetRingColor, colorLerp);
        secondaryOrbitMat.color.lerp(_targetSecondaryRingColor, colorLerp);
        secondaryOrbitMat.emissive.lerp(_targetSecondaryRingColor, colorLerp);
        rimLight.color.lerp(_targetRimColor, colorLerp);
        counterRimLight.color.lerp(_targetCounterRimColor, colorLerp);

        if (!prefersReduced) {
          // Subtle posture modulation per mood + gentle idle hover
          const moodLift =
            activeMood === 'success' ? 0.07 : activeMood === 'listening' ? 0.03 : 0;
          agnesBody.position.y = Math.sin(elapsed * 1.7) * 0.08 + moodLift;
          shieldCore.rotation.y = elapsed * (activeMood === 'thinking' ? 2.1 : 1.15);

          // Multi-plane orbital elements glide smoothly
          orbitalRing.rotation.z = elapsed * 0.26;
          secondaryOrbitRing.rotation.z = -elapsed * 0.19;
          outerMeridian.rotation.y = elapsed * 0.08;
          chamberDeckDisc.rotation.z = elapsed * 0.035;

          // Update tiny orbital telemetry satellites
          for (let i = 0; i < satellites.length; i += 1) {
            const sat = satellites[i];
            const ang = elapsed * sat.speed + sat.phase;
            _satVec.set(Math.cos(ang) * sat.radius, Math.sin(ang) * sat.radius, 0);
            _satEuler.set(sat.tiltX, sat.tiltY, 0);
            _satVec.applyEuler(_satEuler);
            sat.mesh.position.copy(_satVec);
            sat.mesh.rotation.y = elapsed * 1.8 + sat.phase;
          }

          // Advance delicate floating atmospheric particles
          const posArr = posAttr.array as Float32Array;
          for (let i = 0; i < particleCount; i += 1) {
            const r = particleSeeds[i * 4];
            const nextAngle = (particleSeeds[i * 4 + 1] += dt * particleSeeds[i * 4 + 3]);
            const baseY = particleSeeds[i * 4 + 2];
            posArr[i * 3] = Math.cos(nextAngle) * r;
            posArr[i * 3 + 1] = baseY + Math.sin(elapsed * 0.75 + i * 0.53) * 0.09;
            posArr[i * 3 + 2] = Math.sin(nextAngle) * r;
          }
          posAttr.needsUpdate = true;

          // Subtle damped camera spatial parallax + cursor-tracking head & eyes
          const ptr = pointerRef.current;
          const targetCamX = ptr.hovered ? ptr.x * 0.24 : Math.sin(elapsed * 0.38) * 0.1;
          const targetCamY = ptr.hovered ? 0.36 + ptr.y * 0.14 : 0.36;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.2, dt);
          camera.lookAt(0, 0.08, 0);

          const moodTiltZ =
            activeMood === 'thinking' ? 0.09 : activeMood === 'listening' ? -0.06 : 0;
          const targetRotY = ptr.hovered ? ptr.x * 0.44 : Math.sin(elapsed * 0.62) * 0.14;
          const targetRotX = ptr.hovered
            ? -ptr.y * 0.24
            : activeMood === 'listening'
              ? 0.06
              : Math.sin(elapsed * 0.85) * 0.05;
          headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetRotY, 6.5, dt);
          headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetRotX, 6.5, dt);
          headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, moodTiltZ, 5.0, dt);

          const targetEyeX = ptr.hovered ? ptr.x * 0.055 : 0;
          const targetEyeY = ptr.hovered ? ptr.y * 0.035 - 0.04 : -0.04;
          eyesGroup.position.x = THREE.MathUtils.damp(eyesGroup.position.x, targetEyeX, 8, dt);
          eyesGroup.position.y = THREE.MathUtils.damp(eyesGroup.position.y, targetEyeY, 8, dt);

          // Friendly wave / greeting arm tilt & subtle warning posture
          const isGreeting = activeMood === 'greeting' || clickPulseRef.current > 0;
          clickPulseRef.current = Math.max(0, clickPulseRef.current - dt);
          const rightArmTargetZ = isGreeting
            ? -0.95 + Math.sin(elapsed * 10) * 0.22
            : activeMood === 'success'
              ? -0.44
              : -0.26;
          const rightArmTargetY = isGreeting ? -0.22 : activeMood === 'success' ? -0.38 : -0.46;
          rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, rightArmTargetZ, 7, dt);
          rightArm.position.y = THREE.MathUtils.damp(rightArm.position.y, rightArmTargetY, 7, dt);
          leftArm.rotation.z =
            (activeMood === 'success' ? 0.42 : 0.26) + Math.sin(elapsed * 1.8) * 0.05;

          // Natural periodic blink
          blinkTimer -= dt;
          if (blinkTimer <= 0) {
            blinkProgress = 1;
            blinkTimer = 2.8 + Math.random() * 2.6;
          }
          if (blinkProgress > 0) {
            blinkProgress = Math.max(0, blinkProgress - dt * 6.5);
            const scaleY = 1 - Math.sin(blinkProgress * Math.PI) * 0.85;
            leftEye.scale.y = scaleY;
            rightEye.scale.y = scaleY;
          } else {
            leftEye.scale.y = 1;
            rightEye.scale.y = 1;
          }
        }

        renderer.render(scene, camera);
      }

      if (prefersReduced) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (prefersReduced) renderer.render(scene, camera);
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      io.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      renderer.dispose();
    };
  }, [prefersReduced]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2);
    pointerRef.current = { x: nx, y: ny, hovered: true };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0, hovered: false };
  };

  const handleClick = () => {
    clickPulseRef.current = 1.6;
    onClickAgnes?.();
  };

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center min-h-[380px] ${className}`}>
        <AgnesMascot
          state={mood}
          size="xl"
          theme={theme}
          interactive
          onClick={onClickAgnes}
          showStateCaption
        />
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Interactive 3D Agnes AI observation chamber. Move cursor to engage her gaze or click to open the Agnes Guided Tour."
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className={`relative w-full h-[420px] sm:h-[490px] lg:h-[540px] cursor-pointer select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-red-500 ${className}`}
    >
      <div ref={mountRef} className="w-full h-full" />
    </div>
  );
}
