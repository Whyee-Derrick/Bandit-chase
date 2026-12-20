/**
 * Articulated Parkour Stickman Skeleton, Pose Interpolation & Ribbon Physics
 * Inspired by fluid freerunning silhouettes (Vector-style).
 *
 * Cleanly encapsulated so it can be studied and ported 1:1 to C++ with Raylib
 * (replace Canvas strokes with DrawLineEx / DrawCircle).
 */

import { ANIM_STATES, JointPose, RibbonNode } from './types';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

export function createNeutralPose(): JointPose {
  return {
    torsoTilt: 0.4,
    hipOffsetY: 0,
    frontThigh: 0.3,
    frontKnee: -0.4,
    backThigh: -0.3,
    backKnee: -0.4,
    frontUpperArm: -0.3,
    frontElbow: 0.9,
    backUpperArm: 0.3,
    backElbow: 0.9,
    spinAngle: 0,
  };
}

/** Smoothly interpolates every joint angle toward targetPose. */
export function lerpPose(current: JointPose, target: JointPose, alpha: number): void {
  current.torsoTilt = lerp(current.torsoTilt, target.torsoTilt, alpha);
  current.hipOffsetY = lerp(current.hipOffsetY, target.hipOffsetY, alpha);
  current.frontThigh = lerp(current.frontThigh, target.frontThigh, alpha);
  current.frontKnee = lerp(current.frontKnee, target.frontKnee, alpha);
  current.backThigh = lerp(current.backThigh, target.backThigh, alpha);
  current.backKnee = lerp(current.backKnee, target.backKnee, alpha);
  current.frontUpperArm = lerp(current.frontUpperArm, target.frontUpperArm, alpha);
  current.frontElbow = lerp(current.frontElbow, target.frontElbow, alpha);
  current.backUpperArm = lerp(current.backUpperArm, target.backUpperArm, alpha);
  current.backElbow = lerp(current.backElbow, target.backElbow, alpha);
  // Spin angle is driven directly during FLIP/ROLL to avoid unwinding backward
}

/**
 * Computes the desired anatomical joint angles for a given parkour state.
 * Angles follow the convention: 0 = straight down, + = forward (right), - = back (left).
 */
export function computeTargetPose(
  state: ANIM_STATES,
  cycle: number,
  vy: number
): JointPose {
  switch (state) {
    case ANIM_STATES.RUN: {
      const s = Math.sin(cycle);
      const s2 = Math.sin(cycle + Math.PI);
      const bounce = Math.abs(Math.cos(cycle)) * -4.2;
      return {
        torsoTilt: 0.44 + Math.sin(cycle * 2) * 0.035,
        hipOffsetY: bounce,
        frontThigh: s * 0.98 + 0.16,
        frontKnee: -0.25 - Math.max(0, -s) * 1.15 - 0.18,
        backThigh: s2 * 0.98 + 0.16,
        backKnee: -0.25 - Math.max(0, -s2) * 1.15 - 0.18,
        frontUpperArm: -s * 0.92 + 0.12,
        frontElbow: 1.05 + Math.max(0, -s) * 0.35,
        backUpperArm: -s2 * 0.92 + 0.12,
        backElbow: 1.05 + Math.max(0, -s2) * 0.35,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.DASH: {
      // Blazing low Aero-Sprint / Shoulder Ram pose
      const s = Math.sin(cycle * 1.25);
      return {
        torsoTilt: 0.86,
        hipOffsetY: 3 + Math.abs(Math.cos(cycle * 1.25)) * -2.5,
        frontThigh: s * 1.05 + 0.25,
        frontKnee: -0.3 - Math.max(0, -s) * 1.05,
        backThigh: -s * 1.05 + 0.25,
        backKnee: -0.3 - Math.max(0, s) * 1.05,
        // Arms swept sharply back like a jet runner / shoulder ram
        frontUpperArm: -1.15 + s * 0.12,
        frontElbow: 0.55,
        backUpperArm: -1.32 - s * 0.12,
        backElbow: 0.48,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.JUMP: {
      // Dynamic parkour stride leap (front knee driven high, rear leg trailing)
      const rising = vy < 80;
      return {
        torsoTilt: rising ? 0.34 : 0.48,
        hipOffsetY: -2,
        frontThigh: rising ? 1.28 : 0.92,
        frontKnee: rising ? -1.45 : -1.05,
        backThigh: rising ? -0.78 : -0.45,
        backKnee: rising ? -0.58 : -0.95,
        frontUpperArm: rising ? 1.25 : 0.65,
        frontElbow: 0.65,
        backUpperArm: rising ? -1.05 : -1.25,
        backElbow: 0.5,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.VAULT: {
      // One-handed Speed Vault / Kong Vault: horizontal swing with hand planted
      return {
        torsoTilt: 1.18,
        hipOffsetY: -6,
        frontThigh: 1.35,
        frontKnee: -1.7,
        backThigh: 0.85,
        backKnee: -1.5,
        // Planting hand reaching straight down toward crate top
        frontUpperArm: 0.35,
        frontElbow: 0.18,
        // Trailing arm tucked back for dynamic style
        backUpperArm: -1.25,
        backElbow: 0.8,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.FLIP: {
      // Tight 360° Front Flip tuck somersault
      return {
        torsoTilt: 0.5,
        hipOffsetY: 0,
        frontThigh: 1.85,
        frontKnee: -2.15,
        backThigh: 1.65,
        backKnee: -2.05,
        frontUpperArm: 1.25,
        frontElbow: 1.35,
        backUpperArm: 1.1,
        backElbow: 1.25,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.ROLL: {
      // Compact forward shoulder safety roll close to the ground
      return {
        torsoTilt: 0.6,
        hipOffsetY: 16,
        frontThigh: 1.9,
        frontKnee: -2.2,
        backThigh: 1.75,
        backKnee: -2.1,
        frontUpperArm: 1.25,
        frontElbow: 1.5,
        backUpperArm: 1.1,
        backElbow: 1.45,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.SLIDE: {
      // Low baseball / parkour slide (drops hips low under mid missiles!)
      return {
        torsoTilt: -1.04,
        hipOffsetY: 22,
        // Front leg extended forward along the concrete
        frontThigh: 1.52,
        frontKnee: -0.08,
        // Back leg tucked neatly underneath
        backThigh: 0.72,
        backKnee: -1.95,
        // One arm bracing low, one arm swept for balance
        frontUpperArm: 0.95,
        frontElbow: 0.35,
        backUpperArm: -0.78,
        backElbow: 0.3,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.HIT: {
      // Recoil stagger backwards
      return {
        torsoTilt: -0.45,
        hipOffsetY: 2,
        frontThigh: 0.45,
        frontKnee: -0.55,
        backThigh: -0.42,
        backKnee: -0.82,
        frontUpperArm: -1.05,
        frontElbow: 0.7,
        backUpperArm: 0.92,
        backElbow: 0.85,
        spinAngle: 0,
      };
    }

    case ANIM_STATES.TACKLE: {
      // Heroic victory arms-raised stance
      return {
        torsoTilt: 0.04,
        hipOffsetY: 0,
        frontThigh: 0.22,
        frontKnee: -0.1,
        backThigh: -0.22,
        backKnee: -0.1,
        frontUpperArm: 2.65,
        frontElbow: 0.38,
        backUpperArm: -2.65,
        backElbow: -0.38,
        spinAngle: 0,
      };
    }
  }
}

/** Creates a trailing ribbon chain anchored near a character's head/neck. */
export function createRibbon(count: number, x: number, y: number): RibbonNode[] {
  const nodes: RibbonNode[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: x - i * 6, y });
  }
  return nodes;
}

/**
 * Updates a Verlet-like trailing cloth/bandana ribbon using wind & gentle wave.
 */
export function updateRibbon(
  nodes: RibbonNode[],
  anchorX: number,
  anchorY: number,
  scrollSpeed: number,
  worldTime: number,
  dt: number,
  segLen: number = 6.5
): void {
  if (nodes.length === 0) return;

  nodes[0].x = anchorX;
  nodes[0].y = anchorY;

  const dragX = Math.max(120, scrollSpeed * 0.52);
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const curr = nodes[i];

    // Push ribbon back with airflow + subtle flutter wave
    const wave = Math.sin(worldTime * 19 - i * 1.15) * (28 + i * 14);
    curr.x -= dragX * dt;
    curr.y += wave * dt;

    // Distance constraint back toward previous node
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    if (dist > segLen) {
      curr.x = prev.x + (dx / dist) * segLen;
      curr.y = prev.y + (dy / dist) * segLen;
    }
  }
}

export interface ParkourDrawOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  pose: JointPose;
  animState: ANIM_STATES;
  scaleX: number;
  scaleY: number;
  role: 'hero' | 'bandit';
  ribbon?: RibbonNode[];
  worldTime: number;
  dashing?: boolean;
  frozen?: boolean;
  chargingPush?: boolean;
  throwingBack?: boolean;
  caught?: boolean;
  tumbleAngle?: number;
  gummed?: boolean;
  silhouetteOnly?: boolean;
  aimAngle?: number;
}

/**
 * Reusable articulated parkour stickman renderer (Vector-style silhouette).
 * Draws tapered joints (torso, pelvis, thighs, calves, upper arms, forearms, head)
 * with smooth outer glow outline, bandana/scarf ribbon physics, and flip motion arc.
 */
export function drawParkourStickman(
  ctx: CanvasRenderingContext2D,
  opts: ParkourDrawOptions
): void {
  const {
    x,
    y,
    width,
    height,
    pose,
    animState,
    scaleX,
    scaleY,
    role,
    ribbon,
    worldTime,
    dashing = false,
    frozen = false,
    chargingPush = false,
    throwingBack = false,
    caught = false,
    tumbleAngle = 0,
    gummed = false,
    silhouetteOnly = false,
    aimAngle,
  } = opts;

  const pivotX = x + width * 0.5;
  const pivotY = y + height;

  // Color palette based on role & active status
  let glowColor = '#38bdf8';
  let coreColor = '#e0f2fe';
  let headFill = '#0f172a';
  let ribbonColor = '#38bdf8';

  if (role === 'hero') {
    glowColor = dashing ? '#7dd3fc' : '#38bdf8';
    coreColor = silhouetteOnly ? '#38bdf8' : dashing ? '#f0f9ff' : '#e0f2fe';
    ribbonColor = dashing ? '#bae6fd' : '#38bdf8';
  } else {
    glowColor = frozen
      ? '#67e8f9'
      : chargingPush
        ? '#f97316'
        : 'rgba(239, 68, 68, 0.72)';
    coreColor = silhouetteOnly
      ? '#ef4444'
      : frozen
        ? '#cffafe'
        : '#e2e8f0';
    ribbonColor = frozen ? '#38bdf8' : '#ef4444';
  }

  // Draw physics-driven trailing ribbon in world space first
  if (!silhouetteOnly && ribbon && ribbon.length > 1 && !caught) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ribbonColor;
    ctx.lineWidth = role === 'hero' ? (dashing ? 5.2 : 3.6) : 4.4;
    if (role === 'hero' || frozen || chargingPush) {
      ctx.shadowColor = ribbonColor;
      ctx.shadowBlur = dashing ? 14 : 8;
    }
    ctx.beginPath();
    ctx.moveTo(ribbon[0].x, ribbon[0].y);
    for (let i = 1; i < ribbon.length; i++) {
      ctx.lineTo(ribbon[i].x, ribbon[i].y);
    }
    ctx.stroke();

    // Second shorter red bandana tail for the Bandit
    if (role === 'bandit') {
      ctx.strokeStyle = frozen ? '#0284c7' : '#dc2626';
      ctx.lineWidth = 3;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(ribbon[0].x, ribbon[0].y + 2);
      for (let i = 1; i < ribbon.length; i++) {
        ctx.lineTo(ribbon[i].x + 2, ribbon[i].y + 6 + i * 0.7);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(pivotX, pivotY);

  if (caught) {
    ctx.translate(0, -14);
    ctx.rotate(tumbleAngle);
  } else {
    ctx.scale(scaleX, scaleY);
  }

  // Apply whole-body spin around center mass during 360° Flip or Safety Roll
  const spinning = animState === ANIM_STATES.FLIP || animState === ANIM_STATES.ROLL;
  const spinCenterY = animState === ANIM_STATES.ROLL ? -20 : -32;
  if (spinning && !caught) {
    // Glowing cyan motion arc tracing the 360° flip
    if (animState === ANIM_STATES.FLIP && role === 'hero' && !silhouetteOnly) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, spinCenterY, 34, pose.spinAngle - 1.9, pose.spinAngle - 0.15);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(0, spinCenterY);
    ctx.rotate(pose.spinAngle);
    ctx.translate(0, -spinCenterY);
  }

  // Compute skeleton joint positions in local coordinates (origin = feet center)
  const hipX = 0;
  const hipY = -28 + pose.hipOffsetY;

  const torsoLen = 21;
  const shoulderX = hipX + Math.sin(pose.torsoTilt) * torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoTilt) * torsoLen;

  const neckLen = 10.5;
  const headX = shoulderX + Math.sin(pose.torsoTilt) * neckLen;
  const headY = shoulderY - Math.cos(pose.torsoTilt) * neckLen;

  const thighLen = 15.5;
  const shinLen = 15;
  const upperArmLen = 11.5;
  const forearmLen = 11;

  // Back leg
  const bKneeX = hipX + Math.sin(pose.backThigh) * thighLen;
  const bKneeY = hipY + Math.cos(pose.backThigh) * thighLen;
  const bFootX = bKneeX + Math.sin(pose.backThigh + pose.backKnee) * shinLen;
  const bFootY = bKneeY + Math.cos(pose.backThigh + pose.backKnee) * shinLen;

  // Front leg
  const fKneeX = hipX + Math.sin(pose.frontThigh) * thighLen;
  const fKneeY = hipY + Math.cos(pose.frontThigh) * thighLen;
  const fFootX = fKneeX + Math.sin(pose.frontThigh + pose.frontKnee) * shinLen;
  const fFootY = fKneeY + Math.cos(pose.frontThigh + pose.frontKnee) * shinLen;

  // Back arm (or dramatic backward throw pose for Bandit)
  const bArmAngle = throwingBack ? -1.42 : pose.backUpperArm;
  const bElbowAngle = throwingBack ? -0.35 : pose.backElbow;
  const bElbowX = shoulderX + Math.sin(bArmAngle) * upperArmLen;
  const bElbowY = shoulderY + Math.cos(bArmAngle) * upperArmLen;
  const bHandX = bElbowX + Math.sin(bArmAngle + bElbowAngle) * forearmLen;
  const bHandY = bElbowY + Math.cos(bArmAngle + bElbowAngle) * forearmLen;

  // Front arm (dynamically aimed along lock-on angle when holding energy rifle)
  let fElbowX: number;
  let fElbowY: number;
  let fHandX: number;
  let fHandY: number;
  if (aimAngle !== undefined && !spinning && !caught) {
    // Convert world-space aimAngle into local scaled coordinates
    const dirX = Math.cos(aimAngle) / Math.max(0.2, scaleX);
    const dirY = Math.sin(aimAngle) / Math.max(0.2, scaleY);
    const dLen = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / dLen;
    const uy = dirY / dLen;
    fElbowX = shoulderX + ux * upperArmLen;
    fElbowY = shoulderY + uy * upperArmLen;
    fHandX = fElbowX + ux * forearmLen;
    fHandY = fElbowY + uy * forearmLen;
  } else {
    fElbowX = shoulderX + Math.sin(pose.frontUpperArm) * upperArmLen;
    fElbowY = shoulderY + Math.cos(pose.frontUpperArm) * upperArmLen;
    fHandX = fElbowX + Math.sin(pose.frontUpperArm + pose.frontElbow) * forearmLen;
    fHandY = fElbowY + Math.cos(pose.frontUpperArm + pose.frontElbow) * forearmLen;
  }

  // Draw Bandit's burlap loot bag strapped behind his shoulder
  if (role === 'bandit' && !caught && !silhouetteOnly) {
    const bagX = shoulderX - 11;
    const bagY = shoulderY + 6;
    ctx.save();
    ctx.translate(bagX, bagY);
    ctx.rotate(pose.torsoTilt * 0.45 - 0.35);
    ctx.fillStyle = frozen ? '#0284c7' : '#b45309';
    ctx.strokeStyle = frozen ? '#bae6fd' : '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 4, 10.5, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = frozen ? '#38bdf8' : '#d97706';
    ctx.beginPath();
    ctx.ellipse(-2, 1, 5, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = frozen ? '#0369a1' : '#92400e';
    ctx.fillRect(-4, -9, 8, 5);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, -6.5);
    ctx.lineTo(4, -6.5);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 4.5);
    ctx.restore();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLimbPass = (
    color: string,
    torsoW: number,
    thighW: number,
    shinW: number,
    armW: number,
    backDim: boolean
  ) => {
    ctx.strokeStyle = color;

    // Back leg
    ctx.lineWidth = thighW * (backDim ? 0.92 : 1);
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(bKneeX, bKneeY);
    ctx.stroke();
    ctx.lineWidth = shinW * (backDim ? 0.92 : 1);
    ctx.beginPath();
    ctx.moveTo(bKneeX, bKneeY);
    ctx.lineTo(bFootX, bFootY);
    ctx.stroke();

    // Back arm
    ctx.lineWidth = armW * (backDim ? 0.9 : 1);
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(bElbowX, bElbowY);
    ctx.lineTo(bHandX, bHandY);
    ctx.stroke();

    // Torso (slightly broader shoulders for athletic Vector silhouette)
    ctx.lineWidth = torsoW;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(shoulderX, shoulderY);
    ctx.stroke();

    // Front leg
    ctx.lineWidth = thighW;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(fKneeX, fKneeY);
    ctx.stroke();
    ctx.lineWidth = shinW;
    ctx.beginPath();
    ctx.moveTo(fKneeX, fKneeY);
    ctx.lineTo(fFootX, fFootY);
    ctx.stroke();

    // Front arm
    ctx.lineWidth = armW;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(fElbowX, fElbowY);
    ctx.lineTo(fHandX, fHandY);
    ctx.stroke();
  };

  // Pass 1: Glowing outer silhouette outline
  ctx.save();
  if (!silhouetteOnly && (role === 'hero' || frozen || chargingPush)) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = dashing ? 18 : frozen || chargingPush ? 14 : 10;
  }
  drawLimbPass(
    glowColor,
    dashing ? 14 : 12,
    dashing ? 10 : 8.5,
    dashing ? 8 : 7,
    dashing ? 7.5 : 6.2,
    false
  );
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(headX, headY, 9.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Pass 2: Crisp articulated core body
  ctx.save();
  drawLimbPass(
    coreColor,
    6.4,
    5.2,
    4.0,
    3.6,
    true
  );

  // Subtle joint accent circles (elbows & knees give a crisp Vector silhouette)
  if (!silhouetteOnly) {
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(fKneeX, fKneeY, 2.3, 0, Math.PI * 2);
    ctx.arc(bKneeX, bKneeY, 2.1, 0, Math.PI * 2);
    ctx.arc(fElbowX, fElbowY, 1.9, 0, Math.PI * 2);
    ctx.arc(bElbowX, bElbowY, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing orange Pushback energy orbs on bandit's hands when telegraphing
  if (role === 'bandit' && chargingPush && !silhouetteOnly) {
    const pulse = 1 + Math.sin(worldTime * 28) * 0.25;
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(bHandX, bHandY, 6.8 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = silhouetteOnly ? coreColor : headFill;
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(headX, headY, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (!silhouetteOnly) {
    if (role === 'hero') {
      // Glowing cyan athletic visor bar
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(headX + 1.5, headY - 3, 6.5, 2.8);
    } else {
      // Bandit red headband & lower face mask
      ctx.fillStyle = frozen ? '#38bdf8' : '#ef4444';
      ctx.fillRect(headX - 8.5, headY - 6.8, 17, 4.8);
      ctx.fillStyle = frozen ? '#0284c7' : '#dc2626';
      ctx.beginPath();
      ctx.arc(headX, headY + 0.8, 8.5, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(throwingBack ? headX - 6.2 : headX + 1.5, headY - 2, 5.2, 2.4);
    }
  }

  // Pink Sticky Gum glob clinging to player's feet when gummed
  if (gummed && !dashing && !silhouetteOnly) {
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -1, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/** Convenience helper to compute neck/head anchor point for trailing ribbons. */
export function getHeadAnchor(
  x: number,
  y: number,
  width: number,
  height: number,
  pose: JointPose
): { x: number; y: number } {
  const pivotX = x + width * 0.5;
  const pivotY = y + height;
  const hipY = pivotY - 28 + pose.hipOffsetY;
  const shoulderX = pivotX + Math.sin(pose.torsoTilt) * 21;
  const shoulderY = hipY - Math.cos(pose.torsoTilt) * 21;
  const headX = shoulderX + Math.sin(pose.torsoTilt) * 10.5 - 6;
  const headY = shoulderY - Math.cos(pose.torsoTilt) * 10.5 - 2;
  return { x: headX, y: headY };
}
