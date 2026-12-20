/**
 * Shared types, physics constants, and data-driven 10-Stage STAGE_CONFIG
 * for Bandit Chase. Structured cleanly like C++ structs and constexpr arrays
 * so the campaign can be ported directly to C++ with Raylib.
 */

export type GameState =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'CATCHING'
  | 'BOSS_INTRO'
  | 'BOSS_FIGHT'
  | 'BOSS_DEFEATED'
  | 'STAGE_COMPLETE'
  | 'VICTORY'
  | 'GAME_OVER';

export type ObstacleKind = 'regular' | 'pile' | 'SLIDE_BARRIER';

export type InputAction = 'JUMP' | 'DASH' | 'SLIDE' | 'SHOOT' | 'CONFIRM' | 'PAUSE';

/**
 * Reusable parkour animation state machine (mirrors C++ enum class AnimState).
 */
export enum ANIM_STATES {
  RUN = 'RUN',
  JUMP = 'JUMP',
  VAULT = 'VAULT',
  FLIP = 'FLIP',
  ROLL = 'ROLL',
  SLIDE = 'SLIDE',
  DASH = 'DASH',
  HIT = 'HIT',
  TACKLE = 'TACKLE',
}

/** Articulated joint angles & torso offsets (radians, interpolated smoothly). */
export interface JointPose {
  torsoTilt: number;      // Forward (+)/backward (-) lean from vertical
  hipOffsetY: number;     // Vertical hip shift relative to standing height
  frontThigh: number;     // Angle from downward vertical
  frontKnee: number;      // Bend angle relative to thigh (negative = bends back)
  backThigh: number;
  backKnee: number;
  frontUpperArm: number;  // Angle from downward vertical
  frontElbow: number;     // Bend angle relative to upper arm (positive = bends forward)
  backUpperArm: number;
  backElbow: number;
  spinAngle: number;      // Whole-body forward rotation (360° flip / roll)
}

/** Trailing physics node for scarf / bandana ribbons. */
export interface RibbonNode {
  x: number;
  y: number;
}

/**
 * Data-driven definition for each stage (port directly to C++ struct StageConfig).
 */
export interface StageConfig {
  stage: number;
  title: string;
  bannerTitle: string;
  bannerSubtitle: string;
  shortNote: string;

  // Pacing & chase parameters
  speedMultiplier: number;
  initialBanditGap: number;    // Starting meters ahead of player
  maxBanditGap: number;        // Farthest bandit can pull away
  chaseCloseRate: number;      // Gap closed per second when running cleanly (m/s)
  tacklesRequired: number;     // 1 for Stages 1-9, 2 for Stage 10 boss finale

  // Obstacle layout
  obstacleGapMin: number;
  obstacleGapMax: number;
  pileChance: number;
  slideBarrierChance: number;
  comboChance: number;

  // Hazard flags & spawn intervals
  pits: boolean;
  pitChance: number;
  pitMinWidth: number;
  pitMaxWidth: number;

  highMissiles: boolean;
  midMissiles: boolean;
  missileIntervalMin: number;
  missileIntervalMax: number;

  banditBombs: boolean;
  bombIntervalMin: number;
  bombIntervalMax: number;

  stickyGum: boolean;
  gumIntervalMin: number;
  gumIntervalMax: number;

  banditPushback: boolean;

  // Slow-Gun pickup rate (available across all 10 stages)
  slowGunRate: number;         // Relative spawn rate (1.0 = standard, higher = more frequent)
  slowGunIntervalMin: number;
  slowGunIntervalMax: number;

  // Subtle dark-mode rooftop atmosphere per stage
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonGlow: string;
}

export const STAGE_CONFIG: readonly StageConfig[] = [
  {
    stage: 1,
    title: 'Street Pursuit',
    bannerTitle: 'STAGE 1: STREET PURSUIT',
    bannerSubtitle: 'Grab Slow-Guns to freeze the bandit & Dash to tackle!',
    shortNote: 'Crates, piles & Slow-Gun',
    speedMultiplier: 1.0,
    initialBanditGap: 60,
    maxBanditGap: 88,
    chaseCloseRate: 3.1,
    tacklesRequired: 1,
    obstacleGapMin: 330,
    obstacleGapMax: 560,
    pileChance: 0.28,
    slideBarrierChance: 0.26,
    comboChance: 0.0,
    pits: false,
    pitChance: 0,
    pitMinWidth: 0,
    pitMaxWidth: 0,
    highMissiles: false,
    midMissiles: false,
    missileIntervalMin: 0,
    missileIntervalMax: 0,
    banditBombs: false,
    bombIntervalMin: 0,
    bombIntervalMax: 0,
    stickyGum: false,
    gumIntervalMin: 0,
    gumIntervalMax: 0,
    banditPushback: false,
    slowGunRate: 1.0,
    slowGunIntervalMin: 8.5,
    slowGunIntervalMax: 12.5,
    skyTop: '#080d16',
    skyMid: '#101827',
    skyBottom: '#1b2638',
    horizonGlow: 'rgba(56, 189, 248, 0.08)',
  },
  {
    stage: 2,
    title: 'Broken Rooftops',
    bannerTitle: 'STAGE 2: BROKEN ROOFTOPS',
    bannerSubtitle: 'Mind the Gap — Open Ground Pits Ahead!',
    shortNote: 'Adds ground pits',
    speedMultiplier: 1.08,
    initialBanditGap: 68,
    maxBanditGap: 98,
    chaseCloseRate: 2.95,
    tacklesRequired: 1,
    obstacleGapMin: 320,
    obstacleGapMax: 530,
    pileChance: 0.3,
    slideBarrierChance: 0.28,
    comboChance: 0.12,
    pits: true,
    pitChance: 0.34,
    pitMinWidth: 128,
    pitMaxWidth: 205,
    highMissiles: false,
    midMissiles: false,
    missileIntervalMin: 0,
    missileIntervalMax: 0,
    banditBombs: false,
    bombIntervalMin: 0,
    bombIntervalMax: 0,
    stickyGum: false,
    gumIntervalMin: 0,
    gumIntervalMax: 0,
    banditPushback: false,
    slowGunRate: 1.0,
    slowGunIntervalMin: 8.5,
    slowGunIntervalMax: 12.5,
    skyTop: '#090f1a',
    skyMid: '#111d2d',
    skyBottom: '#1f2b3e',
    horizonGlow: 'rgba(245, 158, 11, 0.08)',
  },
  {
    stage: 3,
    title: 'High-Speed Gauntlet',
    bannerTitle: 'STAGE 3: HIGH-SPEED GAUNTLET',
    bannerSubtitle: 'Faster Pace & Tighter Crate/Pile Combos!',
    shortNote: 'High speed + combos',
    speedMultiplier: 1.24,
    initialBanditGap: 78,
    maxBanditGap: 110,
    chaseCloseRate: 2.85,
    tacklesRequired: 1,
    obstacleGapMin: 265,
    obstacleGapMax: 455,
    pileChance: 0.36,
    slideBarrierChance: 0.3,
    comboChance: 0.36,
    pits: true,
    pitChance: 0.35,
    pitMinWidth: 140,
    pitMaxWidth: 235,
    highMissiles: false,
    midMissiles: false,
    missileIntervalMin: 0,
    missileIntervalMax: 0,
    banditBombs: false,
    bombIntervalMin: 0,
    bombIntervalMax: 0,
    stickyGum: false,
    gumIntervalMin: 0,
    gumIntervalMax: 0,
    banditPushback: false,
    slowGunRate: 1.05,
    slowGunIntervalMin: 8.0,
    slowGunIntervalMax: 12.0,
    skyTop: '#0a0e17',
    skyMid: '#151c2b',
    skyBottom: '#232d42',
    horizonGlow: 'rgba(56, 189, 248, 0.11)',
  },
  {
    stage: 4,
    title: 'Airspace Alert',
    bannerTitle: 'STAGE 4: WATCH THE SKY',
    bannerSubtitle: 'High Missiles Incoming — Watch Red Alerts!',
    shortNote: 'Adds high missiles',
    speedMultiplier: 1.28,
    initialBanditGap: 84,
    maxBanditGap: 116,
    chaseCloseRate: 2.8,
    tacklesRequired: 1,
    obstacleGapMin: 280,
    obstacleGapMax: 470,
    pileChance: 0.36,
    slideBarrierChance: 0.32,
    comboChance: 0.28,
    pits: true,
    pitChance: 0.31,
    pitMinWidth: 138,
    pitMaxWidth: 228,
    highMissiles: true,
    midMissiles: false,
    missileIntervalMin: 2.6,
    missileIntervalMax: 4.2,
    banditBombs: false,
    bombIntervalMin: 0,
    bombIntervalMax: 0,
    stickyGum: false,
    gumIntervalMin: 0,
    gumIntervalMax: 0,
    banditPushback: false,
    slowGunRate: 1.05,
    slowGunIntervalMin: 8.0,
    slowGunIntervalMax: 12.0,
    skyTop: '#0c0d16',
    skyMid: '#1a1826',
    skyBottom: '#2c2231',
    horizonGlow: 'rgba(239, 68, 68, 0.10)',
  },
  {
    stage: 5,
    title: 'Bombardier Run',
    bannerTitle: 'STAGE 5: BOMBARDIER RUN',
    bannerSubtitle: 'Close Within 50% and He Throws Spiked Bombs!',
    shortNote: 'Adds bandit bombs',
    speedMultiplier: 1.34,
    initialBanditGap: 88,
    maxBanditGap: 122,
    chaseCloseRate: 2.75,
    tacklesRequired: 1,
    obstacleGapMin: 275,
    obstacleGapMax: 465,
    pileChance: 0.36,
    slideBarrierChance: 0.32,
    comboChance: 0.3,
    pits: true,
    pitChance: 0.31,
    pitMinWidth: 140,
    pitMaxWidth: 232,
    highMissiles: true,
    midMissiles: false,
    missileIntervalMin: 3.4,
    missileIntervalMax: 5.4,
    banditBombs: true,
    bombIntervalMin: 2.5,
    bombIntervalMax: 3.9,
    stickyGum: false,
    gumIntervalMin: 0,
    gumIntervalMax: 0,
    banditPushback: false,
    slowGunRate: 1.1,
    slowGunIntervalMin: 7.5,
    slowGunIntervalMax: 11.5,
    skyTop: '#0e0c14',
    skyMid: '#1d1623',
    skyBottom: '#30202e',
    horizonGlow: 'rgba(251, 146, 60, 0.11)',
  },
  {
    stage: 6,
    title: 'Sticky Streets',
    bannerTitle: 'STAGE 6: STICKY STREETS',
    bannerSubtitle: 'New Hazard — Jump or Dash Over Sticky Gum Traps!',
    shortNote: 'Adds Sticky Gum traps',
    speedMultiplier: 1.32,
    initialBanditGap: 88,
    maxBanditGap: 122,
    chaseCloseRate: 2.8,
    tacklesRequired: 1,
    obstacleGapMin: 280,
    obstacleGapMax: 470,
    pileChance: 0.34,
    slideBarrierChance: 0.32,
    comboChance: 0.28,
    pits: true,
    pitChance: 0.29,
    pitMinWidth: 136,
    pitMaxWidth: 224,
    highMissiles: true,
    midMissiles: false,
    missileIntervalMin: 3.8,
    missileIntervalMax: 5.8,
    banditBombs: false,
    bombIntervalMin: 0,
    bombIntervalMax: 0,
    stickyGum: true,
    gumIntervalMin: 3.4,
    gumIntervalMax: 5.0,
    banditPushback: false,
    slowGunRate: 1.15,
    slowGunIntervalMin: 7.2,
    slowGunIntervalMax: 11.0,
    skyTop: '#0d0b18',
    skyMid: '#1a142d',
    skyBottom: '#2d1e42',
    horizonGlow: 'rgba(217, 70, 239, 0.11)',
  },
  {
    stage: 7,
    title: 'Shockwave Alley',
    bannerTitle: 'STAGE 7: SHOCKWAVE ALLEY',
    bannerSubtitle: 'Get Too Close & He Uses Pushback — Dash to Counter!',
    shortNote: 'Adds Bandit Pushback',
    speedMultiplier: 1.36,
    initialBanditGap: 92,
    maxBanditGap: 126,
    chaseCloseRate: 2.85,
    tacklesRequired: 1,
    obstacleGapMin: 270,
    obstacleGapMax: 460,
    pileChance: 0.36,
    slideBarrierChance: 0.34,
    comboChance: 0.32,
    pits: true,
    pitChance: 0.31,
    pitMinWidth: 140,
    pitMaxWidth: 230,
    highMissiles: true,
    midMissiles: false,
    missileIntervalMin: 3.5,
    missileIntervalMax: 5.4,
    banditBombs: true,
    bombIntervalMin: 3.0,
    bombIntervalMax: 4.5,
    stickyGum: true,
    gumIntervalMin: 4.2,
    gumIntervalMax: 6.0,
    banditPushback: true,
    slowGunRate: 1.2,
    slowGunIntervalMin: 7.0,
    slowGunIntervalMax: 10.5,
    skyTop: '#0f0c14',
    skyMid: '#211820',
    skyBottom: '#3a2426',
    horizonGlow: 'rgba(249, 115, 22, 0.13)',
  },
  {
    stage: 8,
    title: 'Double Crossfire',
    bannerTitle: 'STAGE 8: DOUBLE CROSSFIRE',
    bannerSubtitle: 'Mid & High Missiles + Heavy Sticky Gum!',
    shortNote: 'Mid missiles + heavy gum',
    speedMultiplier: 1.4,
    initialBanditGap: 94,
    maxBanditGap: 130,
    chaseCloseRate: 2.85,
    tacklesRequired: 1,
    obstacleGapMin: 265,
    obstacleGapMax: 450,
    pileChance: 0.38,
    slideBarrierChance: 0.34,
    comboChance: 0.34,
    pits: true,
    pitChance: 0.32,
    pitMinWidth: 142,
    pitMaxWidth: 236,
    highMissiles: true,
    midMissiles: true,
    missileIntervalMin: 2.4,
    missileIntervalMax: 3.9,
    banditBombs: true,
    bombIntervalMin: 2.9,
    bombIntervalMax: 4.3,
    stickyGum: true,
    gumIntervalMin: 2.5,
    gumIntervalMax: 3.8,
    banditPushback: true,
    slowGunRate: 1.25,
    slowGunIntervalMin: 6.8,
    slowGunIntervalMax: 10.0,
    skyTop: '#100a14',
    skyMid: '#201325',
    skyBottom: '#361d34',
    horizonGlow: 'rgba(232, 121, 249, 0.12)',
  },
  {
    stage: 9,
    title: 'Overdrive Pursuit',
    bannerTitle: 'STAGE 9: OVERDRIVE PURSUIT',
    bannerSubtitle: 'Max Speed — All Hazards Active!',
    shortNote: 'Full hazard overdrive',
    speedMultiplier: 1.46,
    initialBanditGap: 98,
    maxBanditGap: 134,
    chaseCloseRate: 2.9,
    tacklesRequired: 1,
    obstacleGapMin: 255,
    obstacleGapMax: 435,
    pileChance: 0.4,
    slideBarrierChance: 0.36,
    comboChance: 0.38,
    pits: true,
    pitChance: 0.34,
    pitMinWidth: 145,
    pitMaxWidth: 242,
    highMissiles: true,
    midMissiles: true,
    missileIntervalMin: 2.2,
    missileIntervalMax: 3.6,
    banditBombs: true,
    bombIntervalMin: 2.4,
    bombIntervalMax: 3.6,
    stickyGum: true,
    gumIntervalMin: 2.4,
    gumIntervalMax: 3.6,
    banditPushback: true,
    slowGunRate: 1.3,
    slowGunIntervalMin: 6.4,
    slowGunIntervalMax: 9.6,
    skyTop: '#110a11',
    skyMid: '#24121d',
    skyBottom: '#3d1b29',
    horizonGlow: 'rgba(244, 63, 94, 0.14)',
  },
  {
    stage: 10,
    title: 'Grand Showdown',
    bannerTitle: 'STAGE 10: GRAND SHOWDOWN',
    bannerSubtitle: 'Catch the Bandit to confront THE MASTER!',
    shortNote: 'Final Boss Showdown!',
    speedMultiplier: 1.38,
    initialBanditGap: 88,
    maxBanditGap: 122,
    chaseCloseRate: 3.45,
    tacklesRequired: 1,
    obstacleGapMin: 270,
    obstacleGapMax: 445,
    pileChance: 0.36,
    slideBarrierChance: 0.34,
    comboChance: 0.3,
    pits: true,
    pitChance: 0.3,
    pitMinWidth: 140,
    pitMaxWidth: 230,
    highMissiles: true,
    midMissiles: true,
    missileIntervalMin: 2.6,
    missileIntervalMax: 4.0,
    banditBombs: true,
    bombIntervalMin: 2.8,
    bombIntervalMax: 4.2,
    stickyGum: true,
    gumIntervalMin: 3.8,
    gumIntervalMax: 5.4,
    banditPushback: true,
    slowGunRate: 1.65,
    slowGunIntervalMin: 5.0,
    slowGunIntervalMax: 7.8,
    skyTop: '#12080e',
    skyMid: '#261019',
    skyBottom: '#421822',
    horizonGlow: 'rgba(251, 191, 36, 0.14)',
  },
];

/**
 * Tunable simulation constants (port directly to C++ constexpr).
 */
export const CONFIG = {
  // Logical world coordinates
  WORLD_HEIGHT: 600,
  GROUND_Y: 468,
  MIN_VIEW_WIDTH: 760,

  // Speed & distance conversion
  PIXELS_PER_METER: 26,
  BASE_SPEED: 430,
  SPEED_RAMP_PER_SEC: 6.5,
  MAX_SPEED: 1020,

  // Jump physics (single apex ~143px, double apex ~260px+)
  GRAVITY: 2350,
  JUMP_VELOCITY: -820,
  DOUBLE_JUMP_VELOCITY: -790,
  MAX_JUMPS: 2,

  // Directional platforming collision tolerance
  LANDING_TOLERANCE: 18,

  // Distance-charged DEPLETING Dash Bar
  DASH_CHARGE_METERS: 280,
  DASH_DRAIN_PER_SEC: 52,
  DASH_SMASH_COST: 25,
  DASH_SPEED_MULTIPLIER: 1.72,
  DASH_SMASH_BONUS: 50,
  SLOW_GUN_BONUS: 25,
  TACKLE_BONUS: 250,

  // New Feature 1: Slow-Gun pickup
  SLOW_GUN_DURATION: 3.5,       // Seconds bandit is frozen/slowed
  SLOW_GUN_CLOSE_MULT: 2.6,     // Faster gap closing while bandit is slowed
  FREEZE_BEAM_DURATION: 0.34,

  // New Feature 2: Sticky Gum trap
  GUM_EFFECT_DURATION: 2.5,     // Seconds player stays gummed
  GUM_SPEED_FACTOR: 0.72,       // Slowdown multiplier while gummed
  GUM_JUMP_HEIGHT_SCALE: 0.8,   // Exact 20% jump height reduction (velocity * sqrt(0.8))

  // New Feature 3: Bandit Proximity Pushback
  PUSHBACK_RANGE_PROGRESS: 0.75,// Trigger when within 25% of chase distance
  PUSHBACK_TELEGRAPH_TIME: 0.6, // Fairness warning window (seconds)
  PUSHBACK_COOLDOWN: 6.0,       // Seconds between pushback blasts
  PUSHBACK_STAGE10_COOLDOWN: 7.5, // Fairer Stage 10 pushback cooldown
  PUSHBACK_KNOCKBACK_M: 17,     // Gap bandit pushes player back (meters)
  PUSHBACK_STAGE10_KNOCKBACK_M: 11, // Smaller knockback on Stage 10

  // Bandit Chase parameters
  MIN_HOLD_GAP: 6.5,
  STRIKE_RANGE_METERS: 14,
  HIT_SLOWDOWN_DURATION: 0.85,
  HIT_SLOWDOWN_FACTOR: 0.72,
  HIT_BANDIT_PULLBACK: 12,

  // Health & damage feedback (5-segment health bar)
  MAX_HEALTH: 5,
  INVINCIBLE_DURATION: 1.2,
  PIT_INVINCIBLE_DURATION: 1.5,
  CHECKPOINT_SAFE_RUNWAY_TIME: 2.0,
  PIT_RESPAWN_BANNER_DURATION: 0.65,
  SHAKE_HIT_DURATION: 0.28,
  SHAKE_HIT_MAGNITUDE: 11,
  SHAKE_SMASH_DURATION: 0.14,
  SHAKE_SMASH_MAGNITUDE: 6,
  HITSTOP_SMASH: 0.025,

  // Timers
  MISSILE_WARNING_TIME: 0.6,
  STAGE_BANNER_DURATION: 2.3,
  CATCH_SEQUENCE_DURATION: 1.15,
  BOSS_INTRO_DURATION: 2.0,
  BOSS_DEFEATED_DURATION: 2.4,
  END_SCREEN_LOCK_TIME: 0.7,

  // Parkour stunt durations, thresholds & style micro-rewards
  VAULT_DURATION: 0.32,
  FLIP_DURATION: 0.48,
  ROLL_DURATION: 0.35,
  SLIDE_DURATION: 0.55,
  HIT_ANIM_DURATION: 0.32,
  SLIDE_HITBOX_HEIGHT: 30,
  ROLL_FALL_VY_THRESHOLD: 580,
  STUNT_DASH_BONUS: 2,          // +2% Dash charge per clean vault or slide
  STUNT_POINTS_VAULT: 15,
  STUNT_POINTS_FLIP: 20,
  STUNT_POINTS_ROLL: 10,
  STUNT_POINTS_SLIDE: 15,
  STUNT_CALLOUT_COOLDOWN: 0.42,

  // Overhead Slide Barriers (bottom gap fits sliding hitbox 30px, blocks standing 60px)
  SLIDE_BARRIER_CLEARANCE: 40,
  SLIDE_BARRIER_TOP_HEIGHT: 310,
  SLIDE_BARRIER_BONUS: 25,
  SLIDE_BARRIER_DASH_BONUS: 5,

  // Tactical Support Drone (Slow-Fire + Projectile Defense)
  DRONE_DURATION: 7.0,
  DRONE_FIRE_INTERVAL: 0.8,
  DRONE_BURST_DURATION: 0.5,
  DRONE_INTERCEPT_COOLDOWN: 0.25,
  DRONE_INTERCEPT_BONUS: 30,
  DRONE_SLOW_REFRESH: 1.25,
  DRONE_INTERVAL_MIN: 12.5,
  DRONE_INTERVAL_MAX: 18.0,
  DRONE_RANGE_PX: 460,

  // Stage 10 Phase 2: "THE MASTER" Boss Fight
  BOSS_MAX_HP: 320,
  PLAYER_BLASTER_COOLDOWN: 0.16,
  PLAYER_BLASTER_DAMAGE: 7,
  PLAYER_BLASTER_SPEED: 1060,
  BOSS_DRONE_FIRE_INTERVAL: 0.9,
  BOSS_DRONE_LASER_DAMAGE: 5,
  BOSS_BONUS: 1200,
  BOSS_WIDTH: 146,
  BOSS_HEIGHT: 94,

  BEST_SCORE_KEY: 'bandit_chase_best_score_v3',
} as const;

export interface Player {
  x: number;
  y: number;
  prevY: number;
  width: number;
  height: number;
  vy: number;
  jumpsRemaining: number;
  onGround: boolean;
  onObstacle: boolean;
  runCycle: number;
  scaleX: number;
  scaleY: number;
  gumTimer: number;             // Pink sticky gum trapped on feet

  // Parkour animation state machine & stunts
  animState: ANIM_STATES;
  pose: JointPose;
  ribbon: RibbonNode[];
  vaultTimer: number;
  flipTimer: number;
  rollTimer: number;
  slideTimer: number;
  hitAnimTimer: number;
  queuedSlideAfterFastFall: boolean;
  usedDoubleJumpInAir: boolean;
  peakFallVy: number;
  stuntCalloutCooldown: number;
  footstepDustTimer: number;
  vaultBoostTimer: number;
}

export interface Bandit {
  x: number;
  y: number;
  prevY: number;
  width: number;
  height: number;
  vy: number;
  jumpsRemaining: number;
  onGround: boolean;
  runCycle: number;
  scaleX: number;
  scaleY: number;
  caught: boolean;
  tumbleAngle: number;
  throwAnimTimer: number;
  slowTimer: number;            // Icy Slow-Gun freeze duration (3.5s)
  pushbackTelegraph: number;    // 0.6s orange telegraph before blast
  pushbackCooldown: number;     // 6.0s cooldown between pushbacks
  staggerTimer: number;         // Brief stumble after Stage 10 tackle #1

  // Parkour animation state machine & stunts
  animState: ANIM_STATES;
  pose: JointPose;
  ribbon: RibbonNode[];
  vaultTimer: number;
  flipTimer: number;
  rollTimer: number;
  slideTimer: number;
  peakFallVy: number;
  footstepDustTimer: number;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rows: number;
  cols: number;
  seed: number;
  vaulted?: boolean;
  banditVaulted?: boolean;
  slidPast?: boolean;
}

export interface Pit {
  id: number;
  x: number;
  width: number;
}

export interface Missile {
  id: number;
  phase: 'warning' | 'active';
  lane: 'high' | 'mid';
  warningTimer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  slidPast?: boolean;
}

export interface ThrownHazard {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  bouncesLeft: number;
  slidPast?: boolean;
}

export interface SlowGunPickup {
  id: number;
  x: number;
  y: number;
  bobOffset: number;
}

export interface DronePickup {
  id: number;
  x: number;
  y: number;
  bobOffset: number;
}

export interface SupportDrone {
  active: boolean;
  permanent: boolean; // True during Stage 10 Phase 2 Boss Fight (never expires!)
  timer: number;
  fireCooldown: number;
  interceptCooldown: number;
  burstTimer: number;
  x: number;
  y: number;
  rotorAngle: number;
  leaving: boolean;
  beamTimer: number;
  beamMaxTimer: number;
  beamColor: string;
  beamX2: number;
  beamY2: number;
}

export interface CheckpointGate {
  id: number;
  index: number;           // 0-based checkpoint index
  progressTarget: number;  // Chase progress threshold (e.g. 0.33, 0.66)
  x: number;
  activated: boolean;
  flashTimer: number;
}

export interface CheckpointSnapshot {
  index: number;           // -1 = Stage Start, 0+ = Checkpoint gate index, 99 = Boss Phase 2
  stageDistanceMeters: number;
  totalDistanceMeters: number;
  banditGapMeters: number;
  progress: number;
  inBossPhase: boolean;
}

export interface PlayerBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  damage: number;
}

export interface BossBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface MasterBoss {
  active: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  targetY: number;
  width: number;
  height: number;
  hitFlashTimer: number;
  attackCooldown: number;
  telegraphTimer: number;
  pendingAttack: 'none' | 'missile' | 'spread';
  attackCycle: number;
  hoverPhase: number;
  explosionTimer: number;
  explosionBurstCooldown: number;
}

export interface GumProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GumPuddle {
  id: number;
  x: number;
  width: number;
  bubbleSeed: number;
}

export interface Shockwave {
  id: number;
  x: number;
  y: number;
  vx: number;
  radius: number;
  alpha: number;
  hitPlayer: boolean;
}

export interface FreezeBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  timer: number;
  maxTimer: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  gravityScale: number;
  shape: 'rect' | 'spark' | 'ring' | 'coin';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Afterimage {
  x: number;
  y: number;
  width: number;
  height: number;
  pose: JointPose;
  animState: ANIM_STATES;
  scaleX: number;
  scaleY: number;
  role: 'hero' | 'bandit';
  alpha: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudSnapshot {
  state: GameState;
  stage: number;
  totalStages: number;
  stageName: string;
  bannerVisible: boolean;
  bannerTitle: string;
  bannerSubtitle: string;
  health: number;
  maxHealth: number;
  distance: number;
  stageDistance: number;
  score: number;
  stageScore: number;
  bestScore: number;
  isNewBest: boolean;
  dashPercent: number;
  dashReady: boolean;
  isDashing: boolean;
  jumpsRemaining: number;
  smashedCount: number;
  stageSmashedCount: number;
  tacklesDone: number;
  tacklesRequired: number;
  banditGapMeters: number;
  chaseProgress: number;
  inStrikeRange: boolean;
  isSlowed: boolean;
  isGummed: boolean;
  isSliding: boolean;
  banditFrozen: boolean;
  droneActive: boolean;
  dronePermanent: boolean;
  droneTimer: number;
  checkpointsTotal: number;
  checkpointsReached: number;
  checkpointPositions: number[];
  pitBannerVisible: boolean;
  inBossPhase: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  muted: boolean;
}
