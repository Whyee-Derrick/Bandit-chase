/**
 * Bandit Chase — 10-Stage Campaign Engine (HTML5 Canvas 2D)
 *
 * Organized into clear, Raylib-friendly functions for study & C++ porting:
 *   - resetGame() / resetStage()
 *   - handleInput(action)
 *   - updatePhysics(dt)
 *   - updateBanditAI(dt)
 *   - spawnObstacles(dt)
 *   - updateMissiles(dt)
 *   - updateSlowGuns(dt)
 *   - updateGumHazards(dt)
 *   - updateShockwaves(dt)
 *   - checkCollisions()
 *   - render(ctx)
 */

import { SoundEngine } from './audio';
import {
  computeTargetPose,
  createNeutralPose,
  createRibbon,
  drawParkourStickman,
  getHeadAnchor,
  lerpPose,
  updateRibbon,
} from './parkour';
import {
  Afterimage,
  ANIM_STATES,
  Bandit,
  BossBullet,
  CheckpointGate,
  CheckpointSnapshot,
  CONFIG,
  DronePickup,
  FloatingText,
  FreezeBeam,
  GameState,
  GumProjectile,
  GumPuddle,
  HudSnapshot,
  InputAction,
  MasterBoss,
  Missile,
  Obstacle,
  ObstacleKind,
  Particle,
  Pit,
  Player,
  PlayerBullet,
  Rect,
  Shockwave,
  SlowGunPickup,
  STAGE_CONFIG,
  StageConfig,
  SupportDrone,
  ThrownHazard,
} from './types';

interface Star {
  x: number;
  y: number;
  size: number;
  twinkleOffset: number;
  alpha: number;
}

interface Building {
  x: number;
  w: number;
  h: number;
  windows: Array<{ ox: number; oy: number; lit: boolean }>;
}

interface SpeedLine {
  x: number;
  y: number;
  length: number;
  alpha: number;
}

export class BanditChaseEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  public audio: SoundEngine;

  // Loop management
  private rafId: number = 0;
  private lastTimestamp: number = 0;
  private hudEmitTimer: number = 0;
  private destroyed: boolean = false;

  // Viewport transform
  private cssWidth: number = 1280;
  private cssHeight: number = 720;
  private viewScale: number = 1;
  private viewWidth: number = 1280;
  private groundScreenOffsetY: number = 0;

  // Stage progression
  private state: GameState = 'START';
  private stageIndex: number = 0; // 0..9 (Stages 1..10)
  private bannerTimer: number = 0;
  private tacklesDone: number = 0;

  // Entities
  private player: Player;
  private bandit: Bandit;
  private obstacles: Obstacle[] = [];
  private pits: Pit[] = [];
  private missiles: Missile[] = [];
  private thrownHazards: ThrownHazard[] = [];
  private slowGuns: SlowGunPickup[] = [];
  private dronePickups: DronePickup[] = [];
  private supportDrone: SupportDrone;
  private checkpointGates: CheckpointGate[] = [];
  private checkpointTargets: number[] = [];
  private nextCheckpointIndex: number = 0;
  private activeCheckpoint: CheckpointSnapshot = {
    index: -1,
    stageDistanceMeters: 0,
    totalDistanceMeters: 0,
    banditGapMeters: STAGE_CONFIG[0].initialBanditGap,
    progress: 0,
    inBossPhase: false,
  };
  private boss: MasterBoss;
  private playerBullets: PlayerBullet[] = [];
  private bossBullets: BossBullet[] = [];
  private gumProjectiles: GumProjectile[] = [];
  private gumPuddles: GumPuddle[] = [];
  private shockwaves: Shockwave[] = [];
  private freezeBeams: FreezeBeam[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private afterimages: Afterimage[] = [];
  private speedLines: SpeedLine[] = [];

  // Progression & metrics (cumulative across stages)
  private health: number = CONFIG.MAX_HEALTH;
  private survivalTime: number = 0;
  private speed: number = CONFIG.BASE_SPEED;
  private totalDistanceMeters: number = 0;
  private stageDistanceMeters: number = 0;
  private totalBonusPoints: number = 0;
  private stageStartScore: number = 0;
  private stageStartDistanceMeters: number = 0;
  private stageStartBonusPoints: number = 0;
  private stageStartSmashedCount: number = 0;
  private bestScore: number = 0;
  private isNewBest: boolean = false;
  private totalSmashedCount: number = 0;
  private stageSmashedCount: number = 0;

  // Bandit Chase state
  private banditGapMeters: number = STAGE_CONFIG[0].initialBanditGap;
  private slowdownTimer: number = 0;
  private dashLungingOffset: number = 0;

  // Distance-charged DEPLETING Dash Bar (0..100%)
  private dashEnergy: number = 0;
  private dashReadyAnnounced: boolean = false;
  private isDashing: boolean = false;
  private afterimageTimer: number = 0;

  // Damage, cinematic & timers
  private pausedFromState: GameState = 'PLAYING';
  private invincibleTimer: number = 0;
  private safeRunwayTimer: number = 0;
  private pitBannerTimer: number = 0;
  private bossIntroTimer: number = 0;
  private bossDefeated: boolean = false;
  private shootingKeysHeld: Set<string> = new Set();
  private shootingPointerHeld: boolean = false;
  private playerBlasterCooldown: number = 0;
  private playerMuzzleFlashTimer: number = 0;
  private playerGunRecoil: number = 0;
  private shakeTimer: number = 0;
  private shakeMagnitude: number = 0;
  private hitstopTimer: number = 0;
  private catchSequenceTimer: number = 0;
  private catchDecelSpeed: number = 0;
  private endScreenLockTimer: number = 0;
  private worldTime: number = 0;

  // Spawner state
  private nextEntityId: number = 1;
  private spawnCooldownPx: number = 460;
  private pendingComboObstacle: { kind: ObstacleKind } | null = null;
  private consecutivePiles: number = 0;
  private consecutivePits: number = 0;
  private consecutiveSlideBarriers: number = 0;
  private obstaclesSpawned: number = 0;
  private missileCooldown: number = 2.6;
  private bombCooldown: number = 2.4;
  private gumCooldown: number = 3.2;
  private slowGunCooldown: number = 7.5;
  private dronePickupCooldown: number = 11.5;

  // Parallax scenery
  private scrollDistancePx: number = 0;
  private stars: Star[] = [];
  private farSkyline: Building[] = [];
  private midSkyline: Building[] = [];

  // Bound event listeners
  private resizeHandler: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private lastHudEmitMs: number = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.audio = new SoundEngine();

    this.bestScore = this.loadBestScore();
    this.player = this.createInitialPlayer();
    this.bandit = this.createInitialBandit();
    this.supportDrone = this.createInitialDrone();
    this.boss = this.createInitialBoss();

    this.generateScenery();
    this.resize();
    this.positionCharactersForStart();
    this.emitHud();

    this.resizeHandler = () => this.resize();
    this.keyDownHandler = (e: KeyboardEvent) => this.onKeyDown(e);
    this.keyUpHandler = (e: KeyboardEvent) => this.onKeyUp(e);

    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyDownHandler, {
      capture: true,
      passive: false,
    });
    window.addEventListener('keyup', this.keyUpHandler, {
      capture: true,
      passive: false,
    });

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private getStageCfg(): StageConfig {
    return STAGE_CONFIG[this.stageIndex];
  }

  // ---------------------------------------------------------------------------
  // Lifecycle & Stage Navigation
  // ---------------------------------------------------------------------------

  public start(): void {
    if (this.rafId !== 0 || this.destroyed) return;
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      if (this.destroyed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0;

      try {
        this.tick(dt);
        this.render(this.ctx);
      } catch (err) {
        console.error('Bandit Chase loop error:', err);
      } finally {
        if (!this.destroyed) {
          this.rafId = requestAnimationFrame(loop);
        }
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyDownHandler, {
      capture: true,
    });
    window.removeEventListener('keyup', this.keyUpHandler, {
      capture: true,
    });
  }

  private blurActiveButton(): void {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      active !== this.canvas
    ) {
      active.blur();
    }
  }

  public previewStage(stageNumber: number): void {
    const idx = Math.max(0, Math.min(STAGE_CONFIG.length - 1, stageNumber - 1));
    this.stageIndex = idx;
    this.emitHud();
  }

  public startFromStage(stageNumber: number = 1): void {
    this.audio.unlock();
    this.blurActiveButton();
    this.stageIndex = Math.max(0, Math.min(STAGE_CONFIG.length - 1, stageNumber - 1));
    this.totalDistanceMeters = 0;
    this.totalBonusPoints = 0;
    this.totalSmashedCount = 0;
    this.isNewBest = false;
    this.resetStage();
    this.state = 'PLAYING';
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public startNextStage(): void {
    this.audio.unlock();
    this.blurActiveButton();
    if (this.stageIndex < STAGE_CONFIG.length - 1) {
      this.stageIndex += 1;
    } else {
      this.startFromStage(1);
      return;
    }
    this.resetStage();
    this.state = 'PLAYING';
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public restartStage(): void {
    this.audio.unlock();
    this.blurActiveButton();
    // Roll cumulative progress back to the start of this exact stage
    this.totalDistanceMeters = this.stageStartDistanceMeters;
    this.totalBonusPoints = this.stageStartBonusPoints;
    this.totalSmashedCount = this.stageStartSmashedCount;
    this.resetStage();
    this.state = 'PLAYING';
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.blurActiveButton();
    this.totalDistanceMeters = 0;
    this.totalBonusPoints = 0;
    this.totalSmashedCount = 0;
    this.isNewBest = false;
    this.resetStage();
    this.positionCharactersForStart();
    this.state = 'START';
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.state === 'PLAYING' || this.state === 'BOSS_FIGHT') {
      this.pauseGame();
    } else if (this.state === 'PAUSED') {
      this.resumeGame();
    }
  }

  public pauseGame(): void {
    if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
    this.blurActiveButton();
    this.pausedFromState = this.state;
    this.shootingKeysHeld.clear();
    this.shootingPointerHeld = false;
    this.state = 'PAUSED';
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.state !== 'PAUSED') return;
    this.blurActiveButton();
    this.state =
      this.pausedFromState === 'BOSS_FIGHT' ? 'BOSS_FIGHT' : 'PLAYING';
    // Reset rAF timestamp so zero dt spike or obstacle jump happens on resume
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public resetGame(): void {
    this.startFromStage(1);
  }

  private resetStage(): void {
    const cfg = this.getStageCfg();

    this.player = this.createInitialPlayer();
    this.bandit = this.createInitialBandit();
    this.obstacles = [];
    this.pits = [];
    this.missiles = [];
    this.thrownHazards = [];
    this.slowGuns = [];
    this.dronePickups = [];
    this.supportDrone = this.createInitialDrone();
    this.boss = this.createInitialBoss();
    this.playerBullets = [];
    this.bossBullets = [];
    this.checkpointGates = [];
    this.checkpointTargets = cfg.stage <= 7 ? [0.33, 0.66] : [0.25, 0.5, 0.75];
    this.nextCheckpointIndex = 0;
    this.activeCheckpoint = {
      index: -1,
      stageDistanceMeters: 0,
      totalDistanceMeters: this.totalDistanceMeters,
      banditGapMeters: cfg.initialBanditGap,
      progress: 0,
      inBossPhase: false,
    };
    this.gumProjectiles = [];
    this.gumPuddles = [];
    this.shockwaves = [];
    this.freezeBeams = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.speedLines = [];

    this.health = CONFIG.MAX_HEALTH;
    this.tacklesDone = 0;
    this.survivalTime = 0;
    this.speed = CONFIG.BASE_SPEED * cfg.speedMultiplier;
    this.stageDistanceMeters = 0;
    this.stageStartScore = this.getTotalScore();
    this.stageStartDistanceMeters = this.totalDistanceMeters;
    this.stageStartBonusPoints = this.totalBonusPoints;
    this.stageStartSmashedCount = this.totalSmashedCount;
    this.stageSmashedCount = 0;

    this.banditGapMeters = cfg.initialBanditGap;
    this.slowdownTimer = 0;
    this.dashLungingOffset = 0;

    this.dashEnergy = 0;
    this.dashReadyAnnounced = false;
    this.isDashing = false;
    this.afterimageTimer = 0;

    this.invincibleTimer = 0;
    this.safeRunwayTimer = 0;
    this.pitBannerTimer = 0;
    this.bossIntroTimer = 0;
    this.bossDefeated = false;
    this.shootingKeysHeld.clear();
    this.shootingPointerHeld = false;
    this.playerBlasterCooldown = 0;
    this.playerMuzzleFlashTimer = 0;
    this.playerGunRecoil = 0;
    this.pausedFromState = 'PLAYING';
    this.shakeTimer = 0;
    this.shakeMagnitude = 0;
    this.hitstopTimer = 0;
    this.catchSequenceTimer = 0;
    this.catchDecelSpeed = 0;
    this.endScreenLockTimer = 0;

    this.bannerTimer = CONFIG.STAGE_BANNER_DURATION;

    this.spawnCooldownPx = 490;
    this.pendingComboObstacle = null;
    this.consecutivePiles = 0;
    this.consecutivePits = 0;
    this.consecutiveSlideBarriers = 0;
    this.obstaclesSpawned = 0;

    this.missileCooldown =
      cfg.highMissiles || cfg.midMissiles ? cfg.missileIntervalMin + 0.8 : 999;
    this.bombCooldown = cfg.banditBombs ? cfg.bombIntervalMin : 999;
    this.gumCooldown = cfg.stickyGum ? cfg.gumIntervalMin : 999;
    this.slowGunCooldown = 5.2; // Give players a fun early Slow-Gun chance
    this.dronePickupCooldown = 9.5; // First Support Drone pod arrives cleanly mid-stage

    this.player.x = this.computePlayerBaseX();
    this.bandit.x = this.computeBanditTargetX();
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud(true);
    return muted;
  }

  // ---------------------------------------------------------------------------
  // Input Handling
  // ---------------------------------------------------------------------------

  public handleInput(action: InputAction): void {
    this.audio.unlock();

    if (action === 'PAUSE') {
      this.togglePause();
      return;
    }

    // Ignore all gameplay inputs while the Pause / Options menu is open
    if (this.state === 'PAUSED') {
      return;
    }

    if (this.state === 'START') {
      if (action === 'JUMP' || action === 'CONFIRM') {
        this.startFromStage(this.stageIndex + 1);
      }
      return;
    }

    if (this.state === 'STAGE_COMPLETE') {
      if (
        (action === 'JUMP' || action === 'CONFIRM') &&
        this.endScreenLockTimer <= 0
      ) {
        this.startNextStage();
      }
      return;
    }

    if (this.state === 'GAME_OVER' || this.state === 'VICTORY') {
      if (
        (action === 'JUMP' || action === 'CONFIRM') &&
        this.endScreenLockTimer <= 0
      ) {
        this.startFromStage(1);
      }
      return;
    }

    if (this.state === 'CATCHING' || this.state === 'BOSS_INTRO' || this.state === 'BOSS_DEFEATED') {
      return;
    }

    if (action === 'JUMP') {
      this.tryJump();
    } else if (action === 'DASH') {
      if (this.state === 'PLAYING') {
        this.tryDash();
      }
    } else if (action === 'SLIDE') {
      this.trySlide();
    } else if (action === 'SHOOT') {
      if (this.state === 'BOSS_FIGHT') {
        this.firePlayerBlaster();
      }
    }
  }

  public setShootHeld(held: boolean): void {
    this.shootingPointerHeld = held;
    if (held && this.state === 'BOSS_FIGHT') {
      this.audio.unlock();
      this.firePlayerBlaster();
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    const isGameActive = this.state === 'PLAYING' || this.state === 'BOSS_FIGHT';
    const isGameNavKey =
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowRight' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'Escape';

    if (
      isGameNavKey ||
      (e.code === 'Enter' &&
        (isGameActive ||
          this.state === 'PAUSED' ||
          this.state === 'CATCHING' ||
          this.state === 'BOSS_INTRO'))
    ) {
      e.preventDefault();
      if (isGameActive) {
        e.stopPropagation();
      }
    }

    // If any UI control still holds focus while playing, drop focus so Space/Enter never clicks it
    if (isGameActive && (isGameNavKey || e.code === 'Enter')) {
      this.blurActiveButton();
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (isGameActive || this.state === 'PAUSED') {
        e.preventDefault();
        e.stopPropagation();
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyM') {
      if (e.repeat) return;
      this.toggleMute();
      return;
    }

    // Block gameplay movement keys while paused so inputs never leak through
    if (this.state === 'PAUSED') {
      return;
    }

    if (e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'KeyJ') {
      this.shootingKeysHeld.add(e.code);
      if (this.state === 'BOSS_FIGHT' && !e.repeat) {
        e.preventDefault();
        this.handleInput('SHOOT');
      }
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.handleInput('JUMP');
      return;
    }

    if (
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyD'
    ) {
      this.handleInput('DASH');
      return;
    }

    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.handleInput('SLIDE');
      return;
    }

    if (e.code === 'Enter') {
      this.handleInput('CONFIRM');
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'KeyJ') {
      this.shootingKeysHeld.delete(e.code);
    }

    // Prevent Space/Enter keyup from triggering a synthetic click on any focused UI button during gameplay
    if (
      (this.state === 'PLAYING' || this.state === 'BOSS_FIGHT') &&
      (e.code === 'Space' ||
        e.code === 'Enter' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowRight')
    ) {
      e.preventDefault();
      e.stopPropagation();
      this.blurActiveButton();
    }
  }

  private tryJump(): void {
    const p = this.player;
    if (p.jumpsRemaining <= 0) return;

    // Reduce jump height by exact 20% while stuck in Sticky Gum (v * sqrt(0.8))
    const jumpScale =
      p.gumTimer > 0 ? Math.sqrt(CONFIG.GUM_JUMP_HEIGHT_SCALE) : 1.0;

    const isFirstJump = p.onGround || p.jumpsRemaining === CONFIG.MAX_JUMPS;

    // Cancel active ground slide/roll cleanly on jump
    p.slideTimer = 0;
    p.rollTimer = 0;
    p.queuedSlideAfterFastFall = false;

    if (isFirstJump) {
      p.vy = CONFIG.JUMP_VELOCITY * jumpScale;
      p.onGround = false;
      p.onObstacle = false;
      p.vaultTimer = 0;
      p.flipTimer = 0;
      p.jumpsRemaining = CONFIG.MAX_JUMPS - 1;
      p.scaleX = 0.82;
      p.scaleY = 1.22;
      this.audio.playJump();
      this.spawnDustBurst(
        p.x + p.width * 0.5,
        p.y + p.height,
        7,
        p.gumTimer > 0 ? '#e879f9' : '#7dd3fc'
      );
    } else {
      p.vy = CONFIG.DOUBLE_JUMP_VELOCITY * jumpScale;
      p.jumpsRemaining -= 1;
      p.vaultTimer = 0;
      p.flipTimer = CONFIG.FLIP_DURATION;
      p.usedDoubleJumpInAir = true;
      p.pose.spinAngle = 0;
      p.scaleX = 1.16;
      p.scaleY = 0.88;
      this.audio.playDoubleJump();
      this.audio.playFlipWhoosh();
      this.spawnDoubleJumpRing(p.x + p.width * 0.5, p.y + p.height - 6);
      this.awardStunt('FRONT FLIP!', CONFIG.STUNT_POINTS_FLIP, 0);
    }

    this.emitHud();
  }

  private trySlide(): void {
    const p = this.player;
    if (this.isDashing) return;

    if (!p.onGround) {
      // Mid-air press triggers snappy fast-fall into a slide on landing
      p.vy = Math.max(p.vy, 760);
      p.flipTimer = 0;
      p.vaultTimer = 0;
      p.queuedSlideAfterFastFall = true;
      return;
    }

    if (p.slideTimer > 0) return;

    p.slideTimer = CONFIG.SLIDE_DURATION;
    p.rollTimer = 0;
    p.vaultTimer = 0;
    p.scaleX = 1.15;
    p.scaleY = 0.9;
    this.audio.playSlideScrape();
    this.spawnDustBurst(
      p.x + p.width * 0.5,
      p.y + p.height,
      8,
      '#cbd5e1'
    );
    this.emitHud();
  }

  private tryDash(): void {
    if (this.isDashing) return;
    if (this.dashEnergy < 100) return;

    this.isDashing = true;
    this.dashReadyAnnounced = false;
    this.afterimageTimer = 0;

    // Dash overrides active stunts cleanly
    this.player.slideTimer = 0;
    this.player.rollTimer = 0;
    this.player.vaultTimer = 0;
    this.player.flipTimer = 0;
    this.player.queuedSlideAfterFastFall = false;

    // Activating Dash IMMEDIATELY breaks free from Sticky Gum!
    if (this.player.gumTimer > 0) {
      this.player.gumTimer = 0;
      this.spawnDustBurst(
        this.player.x + this.player.width * 0.5,
        this.player.y + this.player.height,
        12,
        '#f0abfc'
      );
      this.floatingTexts.push({
        x: this.player.x + this.player.width * 0.5,
        y: this.player.y - 24,
        vy: -75,
        text: 'BROKE FREE!',
        color: '#f0abfc',
        life: 0.75,
        maxLife: 0.75,
        scale: 1.05,
      });
    }

    if (!this.player.onGround && this.player.vy > 0) {
      this.player.vy *= 0.2;
    }

    this.player.scaleX = 1.28;
    this.player.scaleY = 0.82;
    this.triggerShake(0.12, 4.5);
    this.spawnDustBurst(
      this.player.x + this.player.width * 0.2,
      this.player.y + this.player.height * 0.5,
      14,
      '#38bdf8'
    );
    this.audio.playDash();
    this.emitHud();
  }

  private consumeDashEnergy(amount: number): void {
    this.dashEnergy = Math.max(0, this.dashEnergy - amount);
    if (this.dashEnergy <= 0) {
      this.isDashing = false;
      this.dashEnergy = 0;
    }
  }

  // ---------------------------------------------------------------------------
  // Main Tick
  // ---------------------------------------------------------------------------

  private tick(dt: number): void {
    // Completely freeze all simulation state, timers & animations while PAUSED
    if (this.state === 'PAUSED') {
      return;
    }

    this.worldTime += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.state === 'START') {
      const previewSpeed = 200 * this.getStageCfg().speedMultiplier;
      this.scrollDistancePx += previewSpeed * dt;
      this.player.runCycle += dt * 11;
      this.bandit.runCycle += dt * 11.4;
      this.positionCharactersForStart();
      this.updateParkourAnimation(dt, previewSpeed);
      this.updateParticles(dt);
      return;
    }

    if (this.state === 'CATCHING') {
      this.updateCatchSequence(dt);
      return;
    }

    if (this.state === 'BOSS_INTRO') {
      this.updateBossIntro(dt);
      return;
    }

    if (this.state === 'BOSS_DEFEATED') {
      this.updateBossDefeated(dt);
      return;
    }

    if (
      this.state === 'STAGE_COMPLETE' ||
      this.state === 'VICTORY' ||
      this.state === 'GAME_OVER'
    ) {
      this.endScreenLockTimer = Math.max(0, this.endScreenLockTimer - dt);
      this.updateParkourAnimation(dt, 0);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateAfterimages(dt);
      return;
    }

    if (this.bannerTimer > 0) {
      const wasVisible = this.bannerTimer > 0;
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (wasVisible && this.bannerTimer <= 0) {
        this.emitHud(true);
      }
    }

    if (this.pitBannerTimer > 0) {
      this.pitBannerTimer = Math.max(0, this.pitBannerTimer - dt);
      if (this.pitBannerTimer <= 0) {
        this.emitHud(true);
      }
    }

    if (this.safeRunwayTimer > 0) {
      this.safeRunwayTimer = Math.max(0, this.safeRunwayTimer - dt);
    }

    if (this.state === 'BOSS_FIGHT') {
      this.updateBossFight(dt);
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
      return;
    }

    this.updatePhysics(dt);
    this.updateCheckpoints(dt);
    this.spawnObstacles(dt);
    this.updateSlowGuns(dt);
    this.updateDronePickups(dt);
    this.updateBanditAI(dt);
    this.updateMissiles(dt);
    this.updateThrownHazards(dt);
    this.updateGumHazards(dt);
    this.updateShockwaves(dt);
    this.updateFreezeBeams(dt);
    this.updateSupportDrone(dt);
    this.checkCollisions();
    this.updateParkourAnimation(dt, this.speed);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  // ---------------------------------------------------------------------------
  // Physics & World Scrolling
  // ---------------------------------------------------------------------------

  public updatePhysics(dt: number): void {
    const cfg = this.getStageCfg();
    const p = this.player;
    this.survivalTime += dt;

    this.speed = Math.min(
      CONFIG.MAX_SPEED,
      (CONFIG.BASE_SPEED + this.survivalTime * CONFIG.SPEED_RAMP_PER_SEC) *
        cfg.speedMultiplier
    );

    if (this.slowdownTimer > 0) {
      this.slowdownTimer = Math.max(0, this.slowdownTimer - dt);
    }
    if (p.gumTimer > 0) {
      p.gumTimer = Math.max(0, p.gumTimer - dt);
    }

    const hitSlow = this.slowdownTimer > 0 ? CONFIG.HIT_SLOWDOWN_FACTOR : 1.0;
    const gumSlow = p.gumTimer > 0 && !this.isDashing ? CONFIG.GUM_SPEED_FACTOR : 1.0;
    const slowdownFactor = Math.min(hitSlow, gumSlow);

    let activeSpeed = this.speed * slowdownFactor;

    if (this.isDashing) {
      this.consumeDashEnergy(CONFIG.DASH_DRAIN_PER_SEC * dt);
      activeSpeed = this.speed * CONFIG.DASH_SPEED_MULTIPLIER;

      const maxLunge = this.isInStrikeRange()
        ? Math.max(125, this.bandit.x - this.computePlayerBaseX() + 24)
        : 98;
      this.dashLungingOffset +=
        (maxLunge - this.dashLungingOffset) * Math.min(1, dt * 12);

      if (Math.random() < 0.75) {
        this.speedLines.push({
          x: this.viewWidth + 20,
          y: 40 + Math.random() * (CONFIG.GROUND_Y - 50),
          length: 90 + Math.random() * 140,
          alpha: 0.25 + Math.random() * 0.35,
        });
      }
    } else {
      const vaultOffset = p.vaultBoostTimer > 0 ? 22 : 0;
      this.dashLungingOffset +=
        (vaultOffset - this.dashLungingOffset) * Math.min(1, dt * 8);
    }

    if (p.vaultBoostTimer > 0) {
      activeSpeed *= 1.12;
    }

    p.x = this.computePlayerBaseX() + this.dashLungingOffset;

    const dx = activeSpeed * dt;
    this.scrollDistancePx += dx;
    const deltaMeters = dx / CONFIG.PIXELS_PER_METER;
    this.stageDistanceMeters += deltaMeters;
    this.totalDistanceMeters += deltaMeters;

    // Chase gap update (boosted dramatically when bandit is frozen by Slow-Gun!)
    if (this.bandit.staggerTimer > 0) {
      // Bandit just broke free from Tackle #1 in Stage 10
    } else if (p.gumTimer > 0 && !this.isDashing) {
      // While stuck in gum, the bandit pulls away steadily
      this.banditGapMeters = Math.min(
        cfg.maxBanditGap,
        this.banditGapMeters + 3.4 * dt
      );
    } else if (this.slowdownTimer <= 0) {
      const dashBoost = this.isDashing ? 2.5 : 1.0;
      const slowGunBoost =
        this.bandit.slowTimer > 0 ? CONFIG.SLOW_GUN_CLOSE_MULT : 1.0;
      this.banditGapMeters = Math.max(
        CONFIG.MIN_HOLD_GAP,
        this.banditGapMeters - cfg.chaseCloseRate * dashBoost * slowGunBoost * dt
      );
    }

    // Recharge Dash Bar smoothly over distance while NOT dashing
    if (!this.isDashing && this.dashEnergy < 100) {
      const chargePercent = (deltaMeters / CONFIG.DASH_CHARGE_METERS) * 100;
      this.dashEnergy = Math.min(100, this.dashEnergy + chargePercent);
      if (this.dashEnergy >= 100 && !this.dashReadyAnnounced) {
        this.dashReadyAnnounced = true;
        this.audio.playDashReady();
        this.floatingTexts.push({
          x: p.x + p.width * 0.5,
          y: p.y - 18,
          vy: -55,
          text: 'DASH READY',
          color: '#38bdf8',
          life: 0.95,
          maxLife: 0.95,
          scale: 1,
        });
        this.emitHud();
      }
    }

    // Record previous frame Y before gravity (critical for safe top landings)
    p.prevY = p.y;

    const gravityFactor = this.isDashing && !p.onGround ? 0.35 : 1.0;
    p.vy += CONFIG.GRAVITY * gravityFactor * dt;
    p.y += p.vy * dt;

    if (!p.onGround && p.vy > p.peakFallVy) {
      p.peakFallVy = p.vy;
    }

    // Ground contact (respecting open pits)
    const floorTopY = CONFIG.GROUND_Y - p.height;
    const activePit = this.getPitUnder(p.x + p.width * 0.5);

    if (!activePit && p.y >= floorTopY && p.prevY <= floorTopY + 18) {
      const wasAirborne = !p.onGround;
      this.handlePlayerLanding(CONFIG.GROUND_Y, false, wasAirborne);
    } else if (activePit && !p.onObstacle) {
      p.onGround = false;
      if (p.y > CONFIG.GROUND_Y + 42) {
        this.handlePitFall(activePit);
        if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
      }
    } else {
      p.onGround = false;
    }

    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);
    p.runCycle += p.onGround ? dt * (activeSpeed / 29) : dt * 4.5;

    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }

    // Scroll world entities left
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      this.obstacles[i].x -= dx;
      if (this.obstacles[i].x + this.obstacles[i].width < -160) {
        this.obstacles.splice(i, 1);
      }
    }
    for (let i = this.pits.length - 1; i >= 0; i--) {
      this.pits[i].x -= dx;
      if (this.pits[i].x + this.pits[i].width < -220) {
        this.pits.splice(i, 1);
      }
    }
    for (let i = this.slowGuns.length - 1; i >= 0; i--) {
      this.slowGuns[i].x -= dx;
      if (this.slowGuns[i].x < -80) {
        this.slowGuns.splice(i, 1);
      }
    }
    for (let i = this.dronePickups.length - 1; i >= 0; i--) {
      this.dronePickups[i].x -= dx;
      if (this.dronePickups[i].x < -80) {
        this.dronePickups.splice(i, 1);
      }
    }
    for (let i = this.gumPuddles.length - 1; i >= 0; i--) {
      this.gumPuddles[i].x -= dx;
      if (this.gumPuddles[i].x + this.gumPuddles[i].width < -120) {
        this.gumPuddles.splice(i, 1);
      }
    }
    for (let i = this.speedLines.length - 1; i >= 0; i--) {
      const line = this.speedLines[i];
      line.x -= activeSpeed * 1.45 * dt;
      line.alpha -= dt * 1.3;
      if (line.alpha <= 0 || line.x + line.length < 0) {
        this.speedLines.splice(i, 1);
      }
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);
  }

  // ---------------------------------------------------------------------------
  // Checkpoint System & Safe Pit Respawn (ZERO Health Loss!)
  // ---------------------------------------------------------------------------

  private handlePitFall(_pit: Pit): void {
    const p = this.player;
    const cp = this.activeCheckpoint;

    // NEVER drain Health or trigger Game Over on a pit fall!
    this.triggerShake(0.24, 9);
    this.audio.playPitRespawn();

    // Clear all nearby hazards so respawn lands on a wide, flat, fair 2s runway
    this.pits = [];
    this.obstacles = [];
    this.missiles = [];
    this.thrownHazards = [];
    this.gumProjectiles = [];
    this.gumPuddles = [];
    this.shockwaves = [];
    this.bossBullets = [];

    if (!cp.inBossPhase && this.state === 'PLAYING') {
      // Restore distance and chase progress to the most recently reached checkpoint
      this.stageDistanceMeters = cp.stageDistanceMeters;
      this.totalDistanceMeters = cp.totalDistanceMeters;
      this.banditGapMeters = cp.banditGapMeters;
      this.bandit.x = this.computeBanditTargetX();
    }

    p.x = this.computePlayerBaseX();
    p.y = CONFIG.GROUND_Y - p.height - 6;
    p.prevY = p.y;
    p.vy = -210;
    p.onGround = false;
    p.onObstacle = false;
    p.jumpsRemaining = CONFIG.MAX_JUMPS;
    p.slideTimer = 0;
    p.vaultTimer = 0;
    p.flipTimer = 0;
    p.rollTimer = 0;
    p.gumTimer = 0;
    this.isDashing = false;
    this.slowdownTimer = 0;
    this.dashLungingOffset = 0;

    this.safeRunwayTimer = CONFIG.CHECKPOINT_SAFE_RUNWAY_TIME;
    this.invincibleTimer = CONFIG.PIT_INVINCIBLE_DURATION;
    this.pitBannerTimer = CONFIG.PIT_RESPAWN_BANNER_DURATION;
    this.spawnCooldownPx = 420;

    this.spawnDoubleJumpRing(p.x + p.width * 0.5, CONFIG.GROUND_Y - 4);
    this.spawnDustBurst(p.x + p.width * 0.5, CONFIG.GROUND_Y, 14, '#34d399');
    this.floatingTexts.push({
      x: p.x + p.width * 0.5 + 16,
      y: p.y - 22,
      vy: -65,
      text: cp.inBossPhase
        ? 'BACK TO BOSS START!'
        : cp.index >= 0
          ? `CHECKPOINT ${cp.index + 1}`
          : 'STAGE START',
      color: '#34d399',
      life: 1.0,
      maxLife: 1.0,
      scale: 1.15,
    });
    this.emitHud(true);
  }

  public updateCheckpoints(dt: number): void {
    const progress = this.getChaseProgress();
    const p = this.player;
    const dx =
      (this.isDashing ? this.speed * CONFIG.DASH_SPEED_MULTIPLIER : this.speed) *
      (this.slowdownTimer > 0 ? CONFIG.HIT_SLOWDOWN_FACTOR : 1) *
      (p.gumTimer > 0 && !this.isDashing ? CONFIG.GUM_SPEED_FACTOR : 1) *
      dt;

    // Spawn the next Checkpoint Gate slightly before its target chase progress
    if (this.nextCheckpointIndex < this.checkpointTargets.length) {
      const target = this.checkpointTargets[this.nextCheckpointIndex];
      if (progress >= target - 0.03) {
        const spawnX = this.viewWidth + 130;
        const gate: CheckpointGate = {
          id: this.nextEntityId++,
          index: this.nextCheckpointIndex,
          progressTarget: target,
          x: spawnX,
          activated: false,
          flashTimer: 0,
        };
        this.checkpointGates.push(gate);
        this.nextCheckpointIndex += 1;

        // Clear any pit/obstacle/gum inside the wide flat runway around the gate
        this.pits = this.pits.filter(
          (pit) => pit.x + pit.width < spawnX - 180 || pit.x > spawnX + 240
        );
        this.obstacles = this.obstacles.filter(
          (obs) => obs.x + obs.width < spawnX - 150 || obs.x > spawnX + 220
        );
        this.gumPuddles = this.gumPuddles.filter(
          (gp) => gp.x + gp.width < spawnX - 140 || gp.x > spawnX + 210
        );
        this.spawnCooldownPx = Math.max(this.spawnCooldownPx, 460);
      }
    }

    for (let i = this.checkpointGates.length - 1; i >= 0; i--) {
      const gate = this.checkpointGates[i];
      gate.x -= dx;
      if (gate.flashTimer > 0) {
        gate.flashTimer = Math.max(0, gate.flashTimer - dt);
      }

      if (!gate.activated && p.x + p.width * 0.5 >= gate.x) {
        gate.activated = true;
        gate.flashTimer = 1.4;
        this.activeCheckpoint = {
          index: gate.index,
          stageDistanceMeters: this.stageDistanceMeters,
          totalDistanceMeters: this.totalDistanceMeters,
          banditGapMeters: this.banditGapMeters,
          progress: this.getChaseProgress(),
          inBossPhase: false,
        };
        this.audio.playCheckpoint();
        this.spawnExplosion(gate.x, CONFIG.GROUND_Y - 76, '#34d399', '#67e8f9');
        this.floatingTexts.push({
          x: gate.x,
          y: CONFIG.GROUND_Y - 118,
          vy: -55,
          text: 'CHECKPOINT REACHED!',
          color: '#34d399',
          life: 1.35,
          maxLife: 1.35,
          scale: 1.25,
        });
        this.emitHud(true);
      }

      if (gate.x < -220) {
        this.checkpointGates.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 10 Grand Finale — Phase 2 Boss Fight: "THE MASTER"
  // ---------------------------------------------------------------------------

  private startBossIntro(): void {
    this.state = 'BOSS_INTRO';
    this.bossIntroTimer = CONFIG.BOSS_INTRO_DURATION;
    this.bossDefeated = false;
    this.isDashing = false;
    this.shootingKeysHeld.clear();
    this.shootingPointerHeld = false;
    this.playerBullets = [];
    this.bossBullets = [];
    this.missiles = [];
    this.thrownHazards = [];
    this.gumProjectiles = [];
    this.gumPuddles = [];
    this.shockwaves = [];
    this.obstacles = [];
    this.pits = [];
    this.slowGuns = [];
    this.dronePickups = [];

    // Bandit vanishes in a dramatic red smoke & spark burst!
    this.spawnExplosion(
      this.bandit.x + this.bandit.width * 0.5,
      this.bandit.y + this.bandit.height * 0.5,
      '#ef4444',
      '#fbbf24'
    );

    // Refill player HP to 5/5 & automatically save Boss Checkpoint
    this.health = CONFIG.MAX_HEALTH;
    this.invincibleTimer = 1.6;
    this.safeRunwayTimer = 1.6;
    this.spawnCooldownPx = 420;
    this.activeCheckpoint = {
      index: 99,
      stageDistanceMeters: this.stageDistanceMeters,
      totalDistanceMeters: this.totalDistanceMeters,
      banditGapMeters: 0,
      progress: 1,
      inBossPhase: true,
    };

    // Deploy the permanent hovering Tactical Support Drone for Phase 2!
    const d = this.supportDrone;
    d.active = true;
    d.permanent = true;
    d.leaving = false;
    d.timer = CONFIG.DRONE_DURATION;
    d.fireCooldown = 0.6;
    d.interceptCooldown = 0.1;
    d.x = this.player.x + 20;
    d.y = this.player.y - 95;
    d.beamTimer = 0;

    // Position the massive armored Master Drone above the right side to descend
    this.boss = this.createInitialBoss();
    this.boss.active = true;
    this.boss.x = this.viewWidth - 210;
    this.boss.y = -170;
    this.boss.targetY = 210;

    this.triggerShake(0.65, 10);
    this.audio.playBossAlarm();
    this.floatingTexts.push({
      x: this.viewWidth * 0.5,
      y: 195,
      vy: -22,
      text: 'THE MASTER ARRIVES!',
      color: '#f87171',
      life: 1.9,
      maxLife: 1.9,
      scale: 1.45,
    });
    this.emitHud(true);
  }

  private updateBossIntro(dt: number): void {
    this.bossIntroTimer = Math.max(0, this.bossIntroTimer - dt);
    const introSpeed = 280;
    this.scrollDistancePx += introSpeed * dt;
    this.player.x = this.computePlayerBaseX();
    this.player.y = CONFIG.GROUND_Y - this.player.height;
    this.player.onGround = true;
    this.player.runCycle += dt * 11;
    this.updateParkourAnimation(dt, introSpeed);

    // Descend The Master's giant armored drone dramatically onto the right side
    const b = this.boss;
    b.x = this.viewWidth - Math.min(220, this.viewWidth * 0.24);
    b.y += (b.targetY - b.y) * Math.min(1, dt * 3.1);
    b.hoverPhase += dt * 2.2;

    // Keep permanent Support Drone hovering smoothly
    this.supportDrone.rotorAngle += dt * 36;
    this.supportDrone.x += (this.player.x + 48 - this.supportDrone.x) * Math.min(1, dt * 6);
    this.supportDrone.y += (this.player.y - 76 - this.supportDrone.y) * Math.min(1, dt * 6);

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.bossIntroTimer <= 0) {
      this.state = 'BOSS_FIGHT';
      this.boss.attackCooldown = 1.1;
      this.speed = CONFIG.BASE_SPEED * 1.18;
      this.emitHud(true);
    }
  }

  /** World-space center of The Master drone's pulsing energy core. */
  private getBossCorePosition(): { x: number; y: number } {
    return {
      x: this.boss.x + this.boss.width * 0.36,
      y: this.boss.y + this.boss.height * 0.58,
    };
  }

  /** World-space anchor for the Hero's gun arm / rifle (exact shoulder, or torso center while flipping). */
  private getPlayerGunPivot(): { x: number; y: number } {
    const p = this.player;
    const isSpinning =
      p.animState === ANIM_STATES.FLIP || p.animState === ANIM_STATES.ROLL;
    if (isSpinning) {
      return {
        x: p.x + p.width * 0.52,
        y: p.y + p.height * (p.animState === ANIM_STATES.ROLL ? 0.62 : 0.45),
      };
    }
    const pivotX = p.x + p.width * 0.5;
    const pivotY = p.y + p.height;
    const hipY = pivotY + (-28 + p.pose.hipOffsetY) * p.scaleY;
    const torsoLen = 21;
    const shoulderX = pivotX + Math.sin(p.pose.torsoTilt) * torsoLen * p.scaleX;
    const shoulderY = hipY - Math.cos(p.pose.torsoTilt) * torsoLen * p.scaleY;
    return { x: shoulderX, y: shoulderY };
  }

  /** World-space angle from Hero's gun pivot straight to The Master's core. */
  private getBossAimAngle(pivot: { x: number; y: number }): number {
    const core = this.getBossCorePosition();
    return Math.atan2(core.y - pivot.y, core.x - pivot.x);
  }

  private firePlayerBlaster(): void {
    if (this.state !== 'BOSS_FIGHT' || this.playerBlasterCooldown > 0) return;
    if (!this.boss.active || this.bossDefeated) return;
    this.playerBlasterCooldown = CONFIG.PLAYER_BLASTER_COOLDOWN;
    this.playerMuzzleFlashTimer = 0.07;
    this.playerGunRecoil = 1;

    const pivot = this.getPlayerGunPivot();
    const angle = this.getBossAimAngle(pivot);
    const isSpinning =
      this.player.animState === ANIM_STATES.FLIP ||
      this.player.animState === ANIM_STATES.ROLL;
    const barrelLen = isSpinning ? 32 : 40;
    const muzzleX = pivot.x + Math.cos(angle) * barrelLen;
    const muzzleY = pivot.y + Math.sin(angle) * barrelLen;
    const speed = CONFIG.PLAYER_BLASTER_SPEED;

    this.playerBullets.push({
      id: this.nextEntityId++,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      age: 0,
      damage: CONFIG.PLAYER_BLASTER_DAMAGE,
    });
    this.audio.playPlayerBlaster();
  }

  private updateBossFight(dt: number): void {
    const p = this.player;
    const b = this.boss;
    const d = this.supportDrone;

    if (this.playerBlasterCooldown > 0) {
      this.playerBlasterCooldown = Math.max(0, this.playerBlasterCooldown - dt);
    }
    if (this.playerMuzzleFlashTimer > 0) {
      this.playerMuzzleFlashTimer = Math.max(0, this.playerMuzzleFlashTimer - dt);
    }
    if (this.playerGunRecoil > 0) {
      this.playerGunRecoil = Math.max(0, this.playerGunRecoil - dt * 9.5);
    }

    // Player-controlled hold-to-fire (F, E, J, left mouse click, or on-screen SHOOT button)
    if (this.shootingPointerHeld || this.shootingKeysHeld.size > 0) {
      this.firePlayerBlaster();
    }

    // Keep scrolling runner physics going cleanly beneath the player
    this.speed = CONFIG.BASE_SPEED * 1.18;
    const activeSpeed =
      this.speed * (this.slowdownTimer > 0 ? CONFIG.HIT_SLOWDOWN_FACTOR : 1.0);
    const dx = activeSpeed * dt;
    this.scrollDistancePx += dx;
    const deltaMeters = dx / CONFIG.PIXELS_PER_METER;
    this.stageDistanceMeters += deltaMeters;
    this.totalDistanceMeters += deltaMeters;

    if (this.slowdownTimer > 0) this.slowdownTimer = Math.max(0, this.slowdownTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);

    p.x = this.computePlayerBaseX();
    p.prevY = p.y;
    p.vy += CONFIG.GRAVITY * dt;
    p.y += p.vy * dt;
    if (!p.onGround && p.vy > p.peakFallVy) p.peakFallVy = p.vy;

    const floorTopY = CONFIG.GROUND_Y - p.height;
    const activePit = this.getPitUnder(p.x + p.width * 0.5);
    if (!activePit && p.y >= floorTopY && p.prevY <= floorTopY + 18) {
      this.handlePlayerLanding(CONFIG.GROUND_Y, false, !p.onGround);
    } else if (activePit && !p.onObstacle) {
      p.onGround = false;
      if (p.y > CONFIG.GROUND_Y + 42) {
        this.handlePitFall(activePit);
        return;
      }
    } else {
      p.onGround = false;
    }

    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);
    p.runCycle += p.onGround ? dt * (activeSpeed / 29) : dt * 4.5;

    // Scroll terrain hazards cleanly during Boss Fight (crates, slide barriers, fair pits)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      this.obstacles[i].x -= dx;
      if (this.obstacles[i].x + this.obstacles[i].width < -160) this.obstacles.splice(i, 1);
    }
    for (let i = this.pits.length - 1; i >= 0; i--) {
      this.pits[i].x -= dx;
      if (this.pits[i].x + this.pits[i].width < -220) this.pits.splice(i, 1);
    }

    if (this.safeRunwayTimer <= 0) {
      this.spawnCooldownPx -= dx;
      if (this.spawnCooldownPx <= 0) {
        const roll = Math.random();
        if (roll < 0.24 && this.consecutivePits < 1) {
          const pitWidth = 140 + Math.floor(Math.random() * 55);
          this.pits.push({ id: this.nextEntityId++, x: this.viewWidth + 80, width: pitWidth });
          this.consecutivePits = 1;
          this.spawnCooldownPx = pitWidth + 390;
        } else {
          this.consecutivePits = 0;
          const kind: ObstacleKind = roll < 0.62 ? 'SLIDE_BARRIER' : 'regular';
          const obs = this.createObstacle(kind, this.viewWidth + 72);
          this.obstacles.push(obs);
          this.spawnCooldownPx = obs.width + 380 + Math.random() * 140;
        }
      }
    }

    // Master Boss gliding & telegraphed attacks (Targeted Missiles + Energy Bullet Spread)
    b.hoverPhase += dt * 1.9;
    b.x = this.viewWidth - Math.min(220, this.viewWidth * 0.24);
    b.y = 195 + Math.sin(b.hoverPhase) * 95;
    if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);

    if (b.telegraphTimer > 0) {
      b.telegraphTimer = Math.max(0, b.telegraphTimer - dt);
      if (b.telegraphTimer <= 0) {
        if (b.pendingAttack === 'missile') {
          const lane: 'high' | 'mid' = Math.random() < 0.5 ? 'high' : 'mid';
          const my = lane === 'high' ? CONFIG.GROUND_Y - 126 : CONFIG.GROUND_Y - 56;
          this.missiles.push({
            id: this.nextEntityId++,
            phase: 'active',
            lane,
            warningTimer: 0,
            x: b.x - 18,
            y: my,
            width: 56,
            height: 19,
            speed: activeSpeed + 280,
          });
          this.audio.playMissileWarning();
        } else if (b.pendingAttack === 'spread') {
          const originX = b.x + 12;
          const originY = b.y + b.height * 0.56;
          const targetsY = [CONFIG.GROUND_Y - 18, CONFIG.GROUND_Y - 58, CONFIG.GROUND_Y - 120];
          for (const ty of targetsY) {
            const adx = p.x - originX;
            const ady = ty - originY;
            const dist = Math.hypot(adx, ady) || 1;
            const spd = 510;
            this.bossBullets.push({
              id: this.nextEntityId++,
              x: originX,
              y: originY,
              vx: (adx / dist) * spd,
              vy: (ady / dist) * spd,
              radius: 10,
            });
          }
          this.audio.playDroneSlowBurst();
        }
        b.pendingAttack = 'none';
        b.attackCooldown = 1.65;
      }
    } else {
      b.attackCooldown -= dt;
      if (b.attackCooldown <= 0) {
        b.attackCycle += 1;
        b.pendingAttack = b.attackCycle % 2 === 0 ? 'missile' : 'spread';
        b.telegraphTimer = 0.55;
      }
    }

    // Update missiles fired by The Master
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.x -= m.speed * dt;
      if (m.x + m.width < -100) this.missiles.splice(i, 1);
    }

    // Permanent Support Drone: assists by shooting Master Drone & intercepting occasional missiles
    d.rotorAngle += dt * 36;
    d.active = true;
    d.permanent = true;
    if (d.beamTimer > 0) d.beamTimer = Math.max(0, d.beamTimer - dt);
    if (d.interceptCooldown > 0) d.interceptCooldown = Math.max(0, d.interceptCooldown - dt);
    if (d.fireCooldown > 0) d.fireCooldown = Math.max(0, d.fireCooldown - dt);
    const dTargetX = p.x + 48;
    const dTargetY = Math.max(46, Math.min(p.y - 46, CONFIG.GROUND_Y - 122)) + Math.sin(this.worldTime * 5.2) * 5;
    d.x += (dTargetX - d.x) * Math.min(1, dt * 8);
    d.y += (dTargetY - d.y) * Math.min(1, dt * 8);

    let intercepted = false;
    if (d.interceptCooldown <= 0) {
      for (let i = this.missiles.length - 1; i >= 0; i--) {
        const m = this.missiles[i];
        if (m.x > p.x - 10 && m.x < p.x + CONFIG.DRONE_RANGE_PX) {
          this.missiles.splice(i, 1);
          d.interceptCooldown = 1.6;
          d.beamColor = '#34d399';
          d.beamX2 = m.x + m.width * 0.5;
          d.beamY2 = m.y;
          d.beamTimer = 0.18;
          d.beamMaxTimer = 0.18;
          this.spawnExplosion(m.x, m.y, '#34d399', '#a7f3d0');
          this.audio.playDroneIntercept();
          intercepted = true;
          break;
        }
      }
    }

    if (!intercepted && d.fireCooldown <= 0) {
      const core = this.getBossCorePosition();
      d.fireCooldown = CONFIG.BOSS_DRONE_FIRE_INTERVAL;
      d.beamColor = '#34d399';
      d.beamX2 = core.x;
      d.beamY2 = core.y;
      d.beamTimer = 0.24;
      d.beamMaxTimer = 0.24;
      this.damageMasterBoss(CONFIG.BOSS_DRONE_LASER_DAMAGE, core.x, core.y);
      if (this.state !== 'BOSS_FIGHT') return;
    }

    // Update Player homing cyan energy bolts (pass cleanly through all crates, piles & slide barriers)
    const bossCore = this.getBossCorePosition();
    const boltSpeed = CONFIG.PLAYER_BLASTER_SPEED;
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const pb = this.playerBullets[i];
      pb.age += dt;

      // Smooth mid-flight lock-on steering so vertical boss glides never dodge fired shots
      if (b.active && !this.bossDefeated) {
        const desiredAngle = Math.atan2(bossCore.y - pb.y, bossCore.x - pb.x);
        const currentAngle = Math.atan2(pb.vy, pb.vx);
        const diff = Math.atan2(
          Math.sin(desiredAngle - currentAngle),
          Math.cos(desiredAngle - currentAngle)
        );
        const maxTurn = (10.5 + pb.age * 16) * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
        const nextAngle = currentAngle + turn;
        pb.vx = Math.cos(nextAngle) * boltSpeed;
        pb.vy = Math.sin(nextAngle) * boltSpeed;
        pb.angle = nextAngle;
      }

      pb.x += pb.vx * dt;
      pb.y += pb.vy * dt;

      const distToCore = Math.hypot(pb.x - bossCore.x, pb.y - bossCore.y);
      const hitHull =
        pb.x >= b.x + 6 &&
        pb.x <= b.x + b.width - 6 &&
        pb.y >= b.y + 4 &&
        pb.y <= b.y + b.height - 4;
      if (hitHull || distToCore <= 28) {
        this.playerBullets.splice(i, 1);
        this.damageMasterBoss(pb.damage, pb.x, pb.y);
        if (this.state !== 'BOSS_FIGHT') return;
        continue;
      }
      if (
        pb.x > this.viewWidth + 80 ||
        pb.x < -80 ||
        pb.y < -80 ||
        pb.y > CONFIG.WORLD_HEIGHT + 80 ||
        pb.age > 2.4
      ) {
        this.playerBullets.splice(i, 1);
      }
    }

    // Update Master plasma spread bullets & player collisions
    const playerBox = this.getPlayerHitbox();
    for (let i = this.bossBullets.length - 1; i >= 0; i--) {
      const bb = this.bossBullets[i];
      bb.x += bb.vx * dt;
      bb.y += bb.vy * dt;
      const bbBox: Rect = {
        x: bb.x - bb.radius + 2,
        y: bb.y - bb.radius + 2,
        w: (bb.radius - 2) * 2,
        h: (bb.radius - 2) * 2,
      };
      if (this.invincibleTimer <= 0 && this.rectsOverlap(playerBox, bbBox)) {
        this.bossBullets.splice(i, 1);
        this.applyDamage(bb.x, bb.y);
        if (this.state !== 'BOSS_FIGHT') return;
        continue;
      }
      if (bb.x < -80 || bb.y < -80 || bb.y > CONFIG.WORLD_HEIGHT + 80) {
        this.bossBullets.splice(i, 1);
      }
    }

    // Check crate/barrier/missile collisions during Boss Fight
    this.checkCollisions();
    if (this.state !== 'BOSS_FIGHT') return;

    this.updateParkourAnimation(dt, activeSpeed);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);
  }

  private damageMasterBoss(amount: number, fx: number, fy: number): void {
    const b = this.boss;
    b.hp = Math.max(0, b.hp - amount);
    b.hitFlashTimer = 0.095;
    this.totalBonusPoints += 5;
    this.spawnDustBurst(fx, fy, 7, '#67e8f9');
    this.audio.playBossHit();

    if (b.hp <= 0) {
      this.startBossDefeatedSequence();
    }
  }

  private startBossDefeatedSequence(): void {
    this.state = 'BOSS_DEFEATED';
    this.bossDefeated = true;
    this.shootingKeysHeld.clear();
    this.shootingPointerHeld = false;
    this.playerBullets = [];
    this.bossBullets = [];
    this.missiles = [];
    this.obstacles = [];
    this.pits = [];
    this.boss.explosionTimer = CONFIG.BOSS_DEFEATED_DURATION;
    this.boss.explosionBurstCooldown = 0;
    this.totalBonusPoints += CONFIG.BOSS_BONUS;
    this.triggerShake(0.95, 15);
    this.audio.playBossExplosion();
    this.emitHud(true);
  }

  private updateBossDefeated(dt: number): void {
    const b = this.boss;
    b.explosionTimer = Math.max(0, b.explosionTimer - dt);
    b.explosionBurstCooldown -= dt;
    b.y += 45 * dt; // Slow dramatic descent while breaking apart

    if (b.explosionBurstCooldown <= 0 && b.explosionTimer > 0.2) {
      b.explosionBurstCooldown = 0.19;
      const ex = b.x + Math.random() * b.width;
      const ey = b.y + Math.random() * b.height;
      this.spawnExplosion(ex, ey, '#ef4444', '#fde047');
      this.triggerShake(0.22, 11);
    }

    this.updateParticles(dt * 0.65); // Dramatic slow-motion debris!
    this.updateFloatingTexts(dt);
    this.updateParkourAnimation(dt, 0);

    if (b.explosionTimer <= 0) {
      const finalScore = this.getTotalScore();
      if (finalScore > this.bestScore) {
        this.bestScore = finalScore;
        this.isNewBest = true;
        this.saveBestScore(this.bestScore);
      }
      this.endScreenLockTimer = CONFIG.END_SCREEN_LOCK_TIME;
      this.state = 'VICTORY';
      this.emitHud(true);
    }
  }

  private drawCheckpointGates(ctx: CanvasRenderingContext2D): void {
    for (const gate of this.checkpointGates) {
      const active = gate.activated;
      const glowColor = active ? '#34d399' : '#38bdf8';
      const pulse = 0.72 + 0.28 * Math.sin(this.worldTime * 7 + gate.index);
      const archH = 128;
      const archTop = CONFIG.GROUND_Y - archH;

      ctx.save();
      // Wide safe-runway deck glow under the arch
      ctx.fillStyle = active
        ? 'rgba(52, 211, 153, 0.16)'
        : 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(gate.x - 105, CONFIG.GROUND_Y - 4, 210, 8);

      // Left and right steel neon arch pillars
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 2.6;
      ctx.fillRect(gate.x - 30, archTop, 10, archH);
      ctx.strokeRect(gate.x - 30, archTop, 10, archH);
      ctx.fillRect(gate.x + 20, archTop, 10, archH);
      ctx.strokeRect(gate.x + 20, archTop, 10, archH);

      // Overhead glowing crossbeam
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = gate.flashTimer > 0 ? 22 : 12 * pulse;
      ctx.fillStyle = active ? '#064e3b' : '#0c4a6e';
      ctx.beginPath();
      ctx.roundRect(gate.x - 38, archTop - 26, 76, 30, 6);
      ctx.fill();
      ctx.stroke();

      // Crisp CP emblem
      ctx.shadowBlur = 0;
      ctx.fillStyle = active ? '#6ee7b7' : '#e0f2fe';
      ctx.font = '800 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`CP ${gate.index + 1}`, gate.x, archTop - 11);

      // Side neon pennant flags
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.moveTo(gate.x - 30, archTop + 14);
      ctx.lineTo(gate.x - 54, archTop + 22);
      ctx.lineTo(gate.x - 30, archTop + 30);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawMasterBoss(ctx: CanvasRenderingContext2D): void {
    const b = this.boss;
    if (!b.active) return;

    const flashWhite = b.hitFlashTimer > 0;
    ctx.save();
    ctx.translate(b.x, b.y);

    // Armored wings & thruster vents
    ctx.fillStyle = flashWhite ? '#f8fafc' : '#1f1018';
    ctx.strokeStyle = b.telegraphTimer > 0 ? '#fde047' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, b.height * 0.45);
    ctx.lineTo(28, 8);
    ctx.lineTo(b.width - 18, 0);
    ctx.lineTo(b.width, b.height * 0.4);
    ctx.lineTo(b.width - 16, b.height - 6);
    ctx.lineTo(28, b.height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy wing cannons
    ctx.fillStyle = '#334155';
    ctx.fillRect(-16, b.height * 0.24, 30, 12);
    ctx.fillRect(-20, b.height * 0.62, 34, 14);
    ctx.fillStyle = b.telegraphTimer > 0 ? '#fde047' : '#f43f5e';
    ctx.fillRect(-22, b.height * 0.65, 8, 8);

    // Glowing cockpit dome + shadowy silhouette of THE MASTER
    ctx.fillStyle = flashWhite ? '#ffffff' : 'rgba(244, 63, 94, 0.28)';
    ctx.beginPath();
    ctx.arc(b.width * 0.56, b.height * 0.36, 26, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Shadowy Master silhouette inside cockpit
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(b.width * 0.56, b.height * 0.26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(b.width * 0.56 - 9, b.height * 0.33, 18, 12);

    // Pulsing central red energy core
    const corePulse = 0.78 + 0.22 * Math.sin(this.worldTime * 11);
    ctx.shadowColor = b.telegraphTimer > 0 ? '#fde047' : '#ef4444';
    ctx.shadowBlur = b.telegraphTimer > 0 ? 28 : 18 * corePulse;
    ctx.fillStyle = b.telegraphTimer > 0 ? '#fde047' : '#f43f5e';
    ctx.beginPath();
    ctx.arc(b.width * 0.36, b.height * 0.58, 13 * corePulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Automatic Lock-On Target Reticle ([ + ] + tiny "LOCKED" tag) centered on the Master's core
    if (this.state === 'BOSS_INTRO' || this.state === 'BOSS_FIGHT') {
      const coreX = b.width * 0.36;
      const coreY = b.height * 0.58;
      const firingBoost =
        this.shootingPointerHeld || this.shootingKeysHeld.size > 0 ? 1 : 0;
      const retRadius = 26 + Math.sin(this.worldTime * 6) * 1.8 - firingBoost * 2.5;
      const bracketLen = 8.5;

      ctx.save();
      ctx.translate(coreX, coreY);

      // Subtle rotating corner brackets [ + ]
      ctx.save();
      ctx.rotate(this.worldTime * 0.95);
      ctx.strokeStyle = firingBoost
        ? 'rgba(165, 243, 252, 0.95)'
        : 'rgba(56, 189, 248, 0.78)';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = firingBoost ? 14 : 8;
      ctx.lineWidth = 2;

      for (let corner = 0; corner < 4; corner++) {
        ctx.save();
        ctx.rotate((corner * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(retRadius - bracketLen, -retRadius);
        ctx.lineTo(retRadius, -retRadius);
        ctx.lineTo(retRadius, -retRadius + bracketLen);
        ctx.stroke();
        ctx.restore();
      }

      // Fine outer dashed targeting ring
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.36)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, retRadius - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Inner upright crosshair ticks (+)
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-4, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, -4);
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 9);
      ctx.stroke();

      // Tiny upright "LOCKED" tag directly below reticle
      ctx.font = '800 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.beginPath();
      ctx.roundRect(-20, retRadius + 4, 40, 11.5, 2.5);
      ctx.fill();
      ctx.fillStyle = firingBoost ? '#a5f3fc' : '#67e8f9';
      ctx.fillText('LOCKED', 0, retRadius + 5.5);

      ctx.restore();
    }

    // Nameplate above boss
    ctx.fillStyle = '#fca5a5';
    ctx.font = '800 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('THE MASTER', b.width * 0.5, -14);

    ctx.restore();
  }

  private drawPlayerBullets(ctx: CanvasRenderingContext2D): void {
    for (const pb of this.playerBullets) {
      ctx.save();
      ctx.translate(pb.x, pb.y);
      ctx.rotate(pb.angle);

      // Glowing tapered wake tail emphasizing smooth homing curve
      const grad = ctx.createLinearGradient(-28, 0, 8, 0);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.65)');
      grad.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(4, -3.6);
      ctx.lineTo(10, 0);
      ctx.lineTo(4, 3.6);
      ctx.closePath();
      ctx.fill();

      // Bright cyan bolt core
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.roundRect(-10, -2.6, 20, 5.2, 2.6);
      ctx.fill();

      // Crisp white energy tip
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.ellipse(6.5, 0, 4.2, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawBossBullets(ctx: CanvasRenderingContext2D): void {
    for (const bb of this.bossBullets) {
      ctx.save();
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fecdd3';
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Slow-Gun Pickups (All Stages)
  // ---------------------------------------------------------------------------

  public updateSlowGuns(dt: number): void {
    const cfg = this.getStageCfg();
    this.slowGunCooldown -= dt;
    if (this.slowGunCooldown <= 0) {
      const spawnX = this.viewWidth + 70;
      // Place either at running height or jump height above the lane
      const high = Math.random() < 0.55;
      const spawnY = high
        ? CONFIG.GROUND_Y - (128 + Math.random() * 38)
        : CONFIG.GROUND_Y - 40;
      this.slowGuns.push({
        id: this.nextEntityId++,
        x: spawnX,
        y: spawnY,
        bobOffset: Math.random() * Math.PI * 2,
      });
      this.slowGunCooldown =
        cfg.slowGunIntervalMin +
        Math.random() * (cfg.slowGunIntervalMax - cfg.slowGunIntervalMin);
    }
  }

  // ---------------------------------------------------------------------------
  // Tactical Support Drone (Pickup, Dual-Action AI & Off-Screen Exit)
  // ---------------------------------------------------------------------------

  public updateDronePickups(dt: number): void {
    this.dronePickupCooldown -= dt;
    if (this.dronePickupCooldown <= 0) {
      const spawnX = this.viewWidth + 95;
      // Place slightly above running lane so player catches it easily on foot or mid-hop
      const spawnY = Math.random() < 0.45 ? CONFIG.GROUND_Y - 122 : CONFIG.GROUND_Y - 46;
      this.dronePickups.push({
        id: this.nextEntityId++,
        x: spawnX,
        y: spawnY,
        bobOffset: Math.random() * Math.PI * 2,
      });
      const stageFactor = Math.max(0.76, 1 - (this.stageIndex * 0.024));
      this.dronePickupCooldown =
        (CONFIG.DRONE_INTERVAL_MIN +
          Math.random() * (CONFIG.DRONE_INTERVAL_MAX - CONFIG.DRONE_INTERVAL_MIN)) *
        stageFactor;
    }
  }

  private deploySupportDrone(): void {
    const d = this.supportDrone;
    const p = this.player;
    const wasActive = d.active;

    d.active = true;
    d.leaving = false;
    d.timer = CONFIG.DRONE_DURATION;
    d.fireCooldown = Math.min(d.fireCooldown, 0.35);
    d.interceptCooldown = 0.08;
    if (!wasActive) {
      d.x = p.x - 16;
      d.y = Math.max(40, p.y - 110);
      d.burstTimer = 0;
      d.beamTimer = 0;
    }

    this.spawnExplosion(d.x, d.y, '#34d399', '#67e8f9');
    this.floatingTexts.push({
      x: p.x + p.width * 0.5 + 24,
      y: p.y - 34,
      vy: -78,
      text: wasActive ? 'DRONE REFRESHED!' : 'DRONE DEPLOYED!',
      color: '#34d399',
      life: 1.0,
      maxLife: 1.0,
      scale: 1.15,
    });
    this.audio.playDroneDeploy();
    this.emitHud();
  }

  /**
   * Dedicated Support Drone AI (cleanly portable to a C++ SupportDrone class).
   * Priority 1: Intercept incoming missiles, spiked bombs, and airborne sticky gum.
   * Priority 2: Fire rapid 0.5s cyan Slow-Gun laser bursts at the Bandit every 0.8s.
   */
  public updateSupportDrone(dt: number): void {
    const d = this.supportDrone;
    const p = this.player;
    const b = this.bandit;

    d.rotorAngle += dt * 36;
    if (d.beamTimer > 0) d.beamTimer = Math.max(0, d.beamTimer - dt);
    if (d.interceptCooldown > 0) d.interceptCooldown = Math.max(0, d.interceptCooldown - dt);
    if (d.fireCooldown > 0) d.fireCooldown = Math.max(0, d.fireCooldown - dt);
    if (d.burstTimer > 0) d.burstTimer = Math.max(0, d.burstTimer - dt);

    if (d.leaving) {
      d.x += 120 * dt;
      d.y -= 390 * dt;
      if (d.y < -120) {
        d.leaving = false;
      }
      return;
    }

    if (!d.active) return;

    // Permanent Support Drone never expires during Stage 10 Phase 2 Boss Fight
    if (!d.permanent) {
      d.timer = Math.max(0, d.timer - dt);
      if (d.timer <= 0) {
        d.active = false;
        d.leaving = true;
        d.beamTimer = 0;
        d.burstTimer = 0;
        this.audio.playDronePowerDown();
        this.emitHud(true);
        return;
      }
    }

    // Hover smoothly above and slightly ahead of the player
    const targetX = p.x + 48;
    const targetY =
      Math.max(46, Math.min(p.y - 46, CONFIG.GROUND_Y - 122)) +
      Math.sin(this.worldTime * 5.2) * 5;
    d.x += (targetX - d.x) * Math.min(1, dt * 8);
    d.y += (targetY - d.y) * Math.min(1, dt * 8);

    // PRIORITY 1: Automated Missile, Spiked Bomb & Airborne Gum Interception
    if (d.interceptCooldown <= 0) {
      const minX = p.x - 16;
      const maxX = p.x + CONFIG.DRONE_RANGE_PX;

      let bestMissileIdx = -1;
      let bestMissileX = Infinity;
      for (let i = 0; i < this.missiles.length; i++) {
        const m = this.missiles[i];
        if (m.phase === 'active' && m.x > minX && m.x < maxX && m.x < bestMissileX) {
          bestMissileX = m.x;
          bestMissileIdx = i;
        }
      }

      let bestBombIdx = -1;
      let bestBombX = Infinity;
      for (let i = 0; i < this.thrownHazards.length; i++) {
        const th = this.thrownHazards[i];
        if (th.x > minX && th.x < maxX && th.x < bestBombX) {
          bestBombX = th.x;
          bestBombIdx = i;
        }
      }

      let bestGumIdx = -1;
      let bestGumX = Infinity;
      for (let i = 0; i < this.gumProjectiles.length; i++) {
        const gp = this.gumProjectiles[i];
        if (gp.x > minX && gp.x < maxX && gp.x < bestGumX) {
          bestGumX = gp.x;
          bestGumIdx = i;
        }
      }

      const closestX = Math.min(bestMissileX, bestBombX, bestGumX);
      if (closestX < Infinity) {
        let tx = 0;
        let ty = 0;
        if (closestX === bestMissileX && bestMissileIdx >= 0) {
          const m = this.missiles.splice(bestMissileIdx, 1)[0];
          tx = m.x + m.width * 0.5;
          ty = m.y;
        } else if (closestX === bestBombX && bestBombIdx >= 0) {
          const th = this.thrownHazards.splice(bestBombIdx, 1)[0];
          tx = th.x;
          ty = th.y;
        } else if (bestGumIdx >= 0) {
          const gp = this.gumProjectiles.splice(bestGumIdx, 1)[0];
          tx = gp.x;
          ty = gp.y;
        }

        d.interceptCooldown = CONFIG.DRONE_INTERCEPT_COOLDOWN;
        d.burstTimer = 0;
        d.beamColor = '#34d399';
        d.beamX2 = tx;
        d.beamY2 = ty;
        d.beamTimer = 0.16;
        d.beamMaxTimer = 0.16;

        this.totalBonusPoints += CONFIG.DRONE_INTERCEPT_BONUS;
        this.totalSmashedCount += 1;
        this.stageSmashedCount += 1;
        this.spawnExplosion(tx, ty, '#34d399', '#a7f3d0');
        this.floatingTexts.push({
          x: tx,
          y: ty - 14,
          vy: -82,
          text: `DRONE INTERCEPT! +${CONFIG.DRONE_INTERCEPT_BONUS}`,
          color: '#34d399',
          life: 0.85,
          maxLife: 0.85,
          scale: 1.05,
        });
        this.audio.playDroneIntercept();
        this.emitHud();
        return;
      }
    }

    // PRIORITY 2: Overhead Rapid 0.5s Slow-Gun Laser Bursts on the Bandit (every 0.8s)
    if (d.burstTimer > 0 && !b.caught) {
      d.beamX2 = b.x + b.width * 0.5;
      d.beamY2 = b.y + b.height * 0.45;
      return;
    }

    if (d.fireCooldown <= 0 && !b.caught && b.x > p.x + 24) {
      d.fireCooldown = CONFIG.DRONE_FIRE_INTERVAL;
      d.burstTimer = CONFIG.DRONE_BURST_DURATION;
      d.beamColor = '#38bdf8';
      d.beamX2 = b.x + b.width * 0.5;
      d.beamY2 = b.y + b.height * 0.45;
      d.beamTimer = CONFIG.DRONE_BURST_DURATION;
      d.beamMaxTimer = CONFIG.DRONE_BURST_DURATION;

      b.slowTimer = Math.max(b.slowTimer, CONFIG.DRONE_SLOW_REFRESH);
      if (b.pushbackTelegraph > 0) {
        b.pushbackTelegraph = 0;
      }
      this.spawnDustBurst(b.x + b.width * 0.5, b.y + b.height * 0.45, 6, '#67e8f9');
      this.audio.playDroneSlowBurst();
    }
  }

  private fireSlowGun(): void {
    const p = this.player;
    const b = this.bandit;

    // Bright cyan freeze beam straight to the bandit
    this.freezeBeams.push({
      x1: p.x + p.width,
      y1: p.y + p.height * 0.42,
      x2: b.x + b.width * 0.5,
      y2: b.y + b.height * 0.45,
      timer: CONFIG.FREEZE_BEAM_DURATION,
      maxTimer: CONFIG.FREEZE_BEAM_DURATION,
    });

    // Freeze/slow bandit for 3.5 seconds & cancel any Pushback charge!
    b.slowTimer = CONFIG.SLOW_GUN_DURATION;
    if (b.pushbackTelegraph > 0) {
      b.pushbackTelegraph = 0;
      this.floatingTexts.push({
        x: b.x + b.width * 0.5,
        y: b.y - 42,
        vy: -70,
        text: 'PUSH CANCELLED!',
        color: '#67e8f9',
        life: 0.9,
        maxLife: 0.9,
        scale: 1.05,
      });
    }

    this.totalBonusPoints += CONFIG.SLOW_GUN_BONUS;
    this.spawnExplosion(
      b.x + b.width * 0.5,
      b.y + b.height * 0.45,
      '#67e8f9',
      '#e0f2fe'
    );
    this.floatingTexts.push({
      x: p.x + p.width * 0.5 + 32,
      y: p.y - 20,
      vy: -78,
      text: '+SLOW SHOT!',
      color: '#67e8f9',
      life: 0.95,
      maxLife: 0.95,
      scale: 1.18,
    });
    this.audio.playSlowGunShot();
    this.emitHud();
  }

  private updateFreezeBeams(dt: number): void {
    for (let i = this.freezeBeams.length - 1; i >= 0; i--) {
      const fb = this.freezeBeams[i];
      fb.timer -= dt;
      fb.x2 = this.bandit.x + this.bandit.width * 0.5;
      fb.y2 = this.bandit.y + this.bandit.height * 0.45;
      if (fb.timer <= 0) {
        this.freezeBeams.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Bandit AI (Obstacles, Pits, Bombs, Sticky Gum, Pushback)
  // ---------------------------------------------------------------------------

  public updateBanditAI(dt: number): void {
    const cfg = this.getStageCfg();
    const b = this.bandit;

    const targetX = this.computeBanditTargetX();
    b.x += (targetX - b.x) * Math.min(1, dt * 4.2);

    if (b.throwAnimTimer > 0) b.throwAnimTimer = Math.max(0, b.throwAnimTimer - dt);
    if (b.staggerTimer > 0) b.staggerTimer = Math.max(0, b.staggerTimer - dt);
    if (b.pushbackCooldown > 0) {
      b.pushbackCooldown = Math.max(0, b.pushbackCooldown - dt);
    }

    // Slow-Gun freeze particles & countdown
    if (b.slowTimer > 0) {
      b.slowTimer = Math.max(0, b.slowTimer - dt);
      if (Math.random() < 0.45) {
        this.particles.push({
          x: b.x + Math.random() * b.width,
          y: b.y + Math.random() * b.height * 0.7,
          vx: -30 - Math.random() * 50,
          vy: 20 + Math.random() * 45,
          size: 3.5 + Math.random() * 3.5,
          color: Math.random() < 0.5 ? '#67e8f9' : '#e0f2fe',
          alpha: 0.9,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          rotation: Math.random() * Math.PI,
          vRot: 4,
          gravityScale: 0.15,
          shape: 'rect',
        });
      }
    }

    const activeSpeed =
      this.speed *
      (this.slowdownTimer > 0 ? CONFIG.HIT_SLOWDOWN_FACTOR : 1) *
      (b.slowTimer > 0 ? 0.58 : 1);
    const lookAhead = Math.max(105, this.speed * 0.25);

    // 1. Jump cleanly across upcoming pits
    if (b.onGround && b.jumpsRemaining > 0) {
      for (const pit of this.pits) {
        const distToEdge = pit.x - (b.x + b.width * 0.5);
        if (distToEdge > -8 && distToEdge < Math.max(65, this.speed * 0.14)) {
          b.vy =
            pit.width > 185
              ? CONFIG.JUMP_VELOCITY * 1.07
              : CONFIG.JUMP_VELOCITY * 1.02;
          b.onGround = false;
          b.jumpsRemaining = CONFIG.MAX_JUMPS - 1;
          b.scaleX = 0.82;
          b.scaleY = 1.22;
          this.spawnDustBurst(b.x + b.width * 0.5, b.y + b.height, 4, '#f87171');
          break;
        }
      }
    }

    // 2. Jump over upcoming crates, double-jump huge stacks, and SLIDE under Slide Barriers!
    for (const obs of this.obstacles) {
      const distAhead = obs.x - (b.x + b.width * 0.65);

      if (obs.kind === 'SLIDE_BARRIER') {
        if (distAhead < 68 && distAhead > -obs.width + 10) {
          b.slideTimer = Math.max(b.slideTimer, 0.22);
        }
        continue;
      }

      if (distAhead < -obs.width * 0.3 || distAhead > lookAhead) continue;

      if (b.onGround && b.jumpsRemaining > 0 && distAhead < lookAhead * 0.92) {
        b.vy = CONFIG.JUMP_VELOCITY * 1.02;
        b.onGround = false;
        b.jumpsRemaining = CONFIG.MAX_JUMPS - 1;
        b.slideTimer = 0;
        b.scaleX = 0.82;
        b.scaleY = 1.2;
        this.spawnDustBurst(b.x + b.width * 0.5, b.y + b.height, 4, '#ef4444');
        break;
      }

      if (
        obs.kind === 'pile' &&
        !b.onGround &&
        b.jumpsRemaining > 0 &&
        b.vy > -180 &&
        b.y + b.height > obs.y + 8
      ) {
        b.vy = CONFIG.DOUBLE_JUMP_VELOCITY * 1.04;
        b.jumpsRemaining -= 1;
        b.flipTimer = 0.46;
        b.pose.spinAngle = 0;
        b.scaleX = 1.15;
        b.scaleY = 0.88;
        this.spawnDustBurst(b.x + b.width * 0.5, b.y + b.height, 5, '#f87171');
        break;
      }

      // Bandit Speed Vault over regular crates
      if (
        obs.kind === 'regular' &&
        !obs.banditVaulted &&
        !b.onGround &&
        b.x + b.width >= obs.x - 10 &&
        b.x <= obs.x + obs.width + 6 &&
        b.y + b.height <= obs.y + 46 &&
        b.y + b.height >= obs.y - 44
      ) {
        obs.banditVaulted = true;
        b.vaultTimer = 0.3;
        b.flipTimer = 0;
        this.spawnDustBurst(obs.x + obs.width * 0.45, obs.y, 4, '#ef4444');
      }
    }

    // Vertical physics + pit safety
    b.prevY = b.y;
    b.vy += CONFIG.GRAVITY * dt;
    b.y += b.vy * dt;

    if (!b.onGround && b.vy > b.peakFallVy) {
      b.peakFallVy = b.vy;
    }

    const floorTopY = CONFIG.GROUND_Y - b.height;
    const overPit = this.getPitUnder(b.x + b.width * 0.5);
    let landedOnSurface = false;

    if (!overPit && b.y >= floorTopY) {
      const wasAirborne = !b.onGround;
      b.y = floorTopY;
      b.vy = 0;
      b.onGround = true;
      b.jumpsRemaining = CONFIG.MAX_JUMPS;
      landedOnSurface = true;
      if (wasAirborne) {
        if (b.peakFallVy >= 560 || b.flipTimer > 0) {
          b.rollTimer = 0.32;
          b.pose.spinAngle = 0;
        }
        b.flipTimer = 0;
        b.peakFallVy = 0;
        b.scaleX = 1.16;
        b.scaleY = 0.86;
      }
    } else if (overPit && b.y + b.height > CONFIG.GROUND_Y - 10 && b.vy > 0) {
      b.vy = CONFIG.DOUBLE_JUMP_VELOCITY * 0.95;
      b.jumpsRemaining = Math.max(0, b.jumpsRemaining - 1);
    } else {
      const bPrevBottom = b.prevY + b.height;
      const bCurrBottom = b.y + b.height;
      for (const obs of this.obstacles) {
        const horizOverlap =
          b.x + b.width - 8 > obs.x + 2 && b.x + 8 < obs.x + obs.width - 2;
        if (
          horizOverlap &&
          b.vy >= 0 &&
          bPrevBottom <= obs.y + CONFIG.LANDING_TOLERANCE + 8 &&
          bCurrBottom >= obs.y
        ) {
          b.y = obs.y - b.height;
          b.vy = 0;
          b.onGround = true;
          b.jumpsRemaining = CONFIG.MAX_JUMPS;
          b.flipTimer = 0;
          b.peakFallVy = 0;
          landedOnSurface = true;
          break;
        }
      }
    }

    if (!landedOnSurface) b.onGround = false;

    b.scaleX += (1 - b.scaleX) * Math.min(1, dt * 14);
    b.scaleY += (1 - b.scaleY) * Math.min(1, dt * 14);
    b.runCycle += b.onGround ? dt * (activeSpeed / 28) : dt * 4.5;

    // Bandit CANNOT throw bombs, toss gum, or use Pushback while frozen by Slow-Gun!
    if (b.slowTimer > 0 || b.staggerTimer > 0) {
      b.pushbackTelegraph = 0;
      return;
    }

    const chaseProg = this.getChaseProgress();

    // 3. Stage 5+ Spiked Bomb Throws (when within 50% chase distance)
    if (cfg.banditBombs && chaseProg >= 0.5) {
      this.bombCooldown -= dt;
      if (this.bombCooldown <= 0) {
        this.spawnBanditBomb();
        this.bombCooldown =
          cfg.bombIntervalMin +
          Math.random() * (cfg.bombIntervalMax - cfg.bombIntervalMin);
      }
    }

    // 4. Stage 6+ Sticky Gum Traps
    if (cfg.stickyGum) {
      this.gumCooldown -= dt;
      if (this.gumCooldown <= 0) {
        this.spawnBanditGum();
        this.gumCooldown =
          cfg.gumIntervalMin +
          Math.random() * (cfg.gumIntervalMax - cfg.gumIntervalMin);
      }
    }

    // 5. Stage 7+ Proximity Pushback (when within 25% of chase distance!)
    if (cfg.banditPushback) {
      if (b.pushbackTelegraph > 0) {
        b.pushbackTelegraph -= dt;
        if (b.pushbackTelegraph <= 0) {
          this.releasePushbackShockwave();
        }
      } else if (
        chaseProg >= CONFIG.PUSHBACK_RANGE_PROGRESS &&
        b.pushbackCooldown <= 0 &&
        !this.isDashing
      ) {
        b.pushbackTelegraph = CONFIG.PUSHBACK_TELEGRAPH_TIME;
        this.audio.playPushbackCharge();
      }
    }
  }

  private spawnBanditBomb(): void {
    const b = this.bandit;
    b.throwAnimTimer = 0.45;
    const spawnX = b.x - 4;
    const spawnY = b.y + 18;
    const targetX = this.player.x + this.player.width * 0.5 + 15;
    const flightTime = 0.78 + Math.random() * 0.25;
    const bombGravity = 1420;
    const highArc = Math.random() < 0.48;
    const targetY = highArc ? CONFIG.GROUND_Y - 120 : CONFIG.GROUND_Y - 22;

    const vx = (targetX - spawnX) / flightTime;
    const vy =
      (targetY - spawnY - 0.5 * bombGravity * flightTime * flightTime) /
      flightTime;

    this.thrownHazards.push({
      id: this.nextEntityId++,
      x: spawnX,
      y: spawnY,
      vx: Math.min(-180, vx),
      vy: Math.max(-780, vy),
      radius: 14,
      rotation: 0,
      vRot: -11,
      bouncesLeft: 1,
    });

    this.audio.playBanditThrow();
  }

  private spawnBanditGum(): void {
    const b = this.bandit;
    b.throwAnimTimer = 0.4;
    const spawnX = b.x - 2;
    const spawnY = b.y + 22;
    // Target a solid landing spot between hero and bandit
    const midX =
      this.player.x + 180 + Math.random() * Math.max(90, (b.x - this.player.x) * 0.55);
    const clampedTargetX = Math.min(b.x - 40, midX);
    const flightTime = 0.58 + Math.random() * 0.2;
    const g = 1400;

    const vx = (clampedTargetX - spawnX) / flightTime;
    const vy =
      (CONFIG.GROUND_Y - spawnY - 0.5 * g * flightTime * flightTime) / flightTime;

    this.gumProjectiles.push({
      id: this.nextEntityId++,
      x: spawnX,
      y: spawnY,
      vx: Math.min(-120, vx),
      vy: Math.max(-620, vy),
      radius: 11,
    });

    this.audio.playBanditThrow();
  }

  private releasePushbackShockwave(): void {
    const b = this.bandit;
    const isStage10 = this.getStageCfg().stage === 10;
    b.pushbackCooldown = isStage10
      ? CONFIG.PUSHBACK_STAGE10_COOLDOWN
      : CONFIG.PUSHBACK_COOLDOWN;
    this.shockwaves.push({
      id: this.nextEntityId++,
      x: b.x + b.width * 0.2,
      y: b.y + b.height * 0.5,
      vx: -(this.speed * 0.95 + 260),
      radius: 34,
      alpha: 1,
      hitPlayer: false,
    });
    this.triggerShake(0.22, 8.5);
    this.audio.playPushbackBlast();
  }

  // ---------------------------------------------------------------------------
  // Gum Projectiles/Puddles & Shockwaves
  // ---------------------------------------------------------------------------

  public updateGumHazards(dt: number): void {
    const g = 1400;
    for (let i = this.gumProjectiles.length - 1; i >= 0; i--) {
      const gp = this.gumProjectiles[i];
      gp.vy += g * dt;
      gp.x += gp.vx * dt;
      gp.y += gp.vy * dt;

      if (gp.y >= CONFIG.GROUND_Y - 4) {
        // NEVER splat puddles over an open pit or underneath a Slide Barrier!
        if (
          !this.isAreaNearPit(gp.x, 42) &&
          !this.isAreaNearSlideBarrier(gp.x, 65)
        ) {
          this.gumPuddles.push({
            id: this.nextEntityId++,
            x: gp.x - 36,
            width: 72 + Math.floor(Math.random() * 20),
            bubbleSeed: Math.random() * 10,
          });
          this.spawnDustBurst(gp.x, CONFIG.GROUND_Y, 8, '#e879f9');
          this.audio.playGumSplat();
          this.gumProjectiles.splice(i, 1);
          continue;
        }
      }

      if (gp.y > CONFIG.GROUND_Y + 140 || gp.x < -80) {
        this.gumProjectiles.splice(i, 1);
      }
    }
  }

  public updateShockwaves(dt: number): void {
    const p = this.player;
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.x += sw.vx * dt;
      sw.radius += 110 * dt;
      sw.alpha -= dt * 1.1;

      // Check shockwave impact against player
      if (!sw.hitPlayer && Math.abs(sw.x - (p.x + p.width * 0.5)) < 34) {
        sw.hitPlayer = true;
        if (this.isDashing) {
          // Player dashes straight through & counters Pushback!
          this.spawnExplosion(sw.x, p.y + p.height * 0.5, '#38bdf8', '#fb923c');
          this.floatingTexts.push({
            x: p.x + p.width * 0.5,
            y: p.y - 22,
            vy: -80,
            text: 'COUNTERED!',
            color: '#38bdf8',
            life: 0.85,
            maxLife: 0.85,
            scale: 1.15,
          });
          this.audio.playSmash();
          this.shockwaves.splice(i, 1);
          continue;
        } else if (this.invincibleTimer <= 0) {
          // Pushes player back without removing health!
          const knockbackM =
            this.getStageCfg().stage === 10
              ? CONFIG.PUSHBACK_STAGE10_KNOCKBACK_M
              : CONFIG.PUSHBACK_KNOCKBACK_M;
          this.banditGapMeters = Math.min(
            this.getStageCfg().maxBanditGap,
            this.banditGapMeters + knockbackM
          );
          this.slowdownTimer = 0.65;
          p.vy = -260;
          p.onGround = false;
          this.triggerShake(0.24, 9);
          this.spawnDustBurst(p.x + p.width * 0.5, p.y + p.height * 0.5, 14, '#fb923c');
          this.floatingTexts.push({
            x: p.x + p.width * 0.5,
            y: p.y - 20,
            vy: -70,
            text: 'PUSHED BACK!',
            color: '#fb923c',
            life: 0.9,
            maxLife: 0.9,
            scale: 1.1,
          });
          this.emitHud();
        }
      }

      if (sw.alpha <= 0 || sw.x < -120) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stage-Driven Terrain Spawner (Pits + Obstacles + Combos)
  // ---------------------------------------------------------------------------

  public spawnObstacles(dt: number): void {
    // Keep wide flat runway completely free of hazards after checkpoint respawn or near a gate
    if (this.safeRunwayTimer > 0) {
      return;
    }

    const cfg = this.getStageCfg();
    const slowdownFactor =
      this.slowdownTimer > 0
        ? CONFIG.HIT_SLOWDOWN_FACTOR
        : this.player.gumTimer > 0 && !this.isDashing
          ? CONFIG.GUM_SPEED_FACTOR
          : 1.0;
    const activeSpeed = this.isDashing
      ? this.speed * CONFIG.DASH_SPEED_MULTIPLIER
      : this.speed * slowdownFactor;

    this.spawnCooldownPx -= activeSpeed * dt;
    if (this.spawnCooldownPx > 0) return;

    // Guarantee wide flat obstacle-free runway around any upcoming Checkpoint Gate
    for (const gate of this.checkpointGates) {
      if (gate.x > this.viewWidth - 200 && gate.x < this.viewWidth + 460) {
        this.spawnCooldownPx = 220;
        return;
      }
    }

    if (this.pendingComboObstacle) {
      const { kind } = this.pendingComboObstacle;
      this.pendingComboObstacle = null;
      const obs = this.createObstacle(kind, this.viewWidth + 70);
      this.obstacles.push(obs);
      this.obstaclesSpawned += 1;
      const gap =
        cfg.obstacleGapMin +
        Math.random() * (cfg.obstacleGapMax - cfg.obstacleGapMin);
      this.spawnCooldownPx = obs.width + gap + (kind === 'pile' ? 110 : 0);
      return;
    }

    const shouldSpawnPit =
      cfg.pits &&
      this.obstaclesSpawned >= 1 &&
      this.consecutivePits < 1 &&
      Math.random() < cfg.pitChance;

    if (shouldSpawnPit) {
      const pitWidth =
        cfg.pitMinWidth +
        Math.floor(Math.random() * (cfg.pitMaxWidth - cfg.pitMinWidth));
      this.pits.push({
        id: this.nextEntityId++,
        x: this.viewWidth + 80,
        width: pitWidth,
      });
      this.consecutivePits += 1;
      this.consecutivePiles = 0;

      const landingBuffer = Math.max(275, this.speed * 0.46);
      this.spawnCooldownPx = pitWidth + landingBuffer + Math.random() * 140;
      return;
    }

    this.consecutivePits = 0;
    let kind: ObstacleKind = 'regular';
    const roll = Math.random();
    if (
      this.obstaclesSpawned >= 1 &&
      this.consecutiveSlideBarriers < 1 &&
      roll < cfg.slideBarrierChance
    ) {
      kind = 'SLIDE_BARRIER';
    } else if (
      this.obstaclesSpawned >= 2 &&
      this.consecutivePiles < 2 &&
      roll < cfg.slideBarrierChance + cfg.pileChance
    ) {
      kind = 'pile';
    }

    const obs = this.createObstacle(kind, this.viewWidth + 72);
    this.obstacles.push(obs);
    this.obstaclesSpawned += 1;
    this.consecutivePiles = kind === 'pile' ? this.consecutivePiles + 1 : 0;
    this.consecutiveSlideBarriers =
      kind === 'SLIDE_BARRIER' ? this.consecutiveSlideBarriers + 1 : 0;

    if (
      kind === 'regular' &&
      cfg.comboChance > 0 &&
      Math.random() < cfg.comboChance
    ) {
      this.pendingComboObstacle = { kind: 'pile' };
      this.spawnCooldownPx = obs.width + 150 + Math.random() * 55;
      return;
    }

    const gap =
      cfg.obstacleGapMin +
      Math.random() * (cfg.obstacleGapMax - cfg.obstacleGapMin);
    const recovery = kind === 'pile' ? 115 : kind === 'SLIDE_BARRIER' ? 135 : 0;
    this.spawnCooldownPx = obs.width + gap + recovery;
  }

  private createObstacle(kind: ObstacleKind, spawnX: number): Obstacle {
    if (kind === 'SLIDE_BARRIER') {
      const width = 122 + Math.floor(Math.random() * 28);
      const height = CONFIG.SLIDE_BARRIER_TOP_HEIGHT;
      return {
        id: this.nextEntityId++,
        kind: 'SLIDE_BARRIER',
        x: spawnX,
        y: CONFIG.GROUND_Y - CONFIG.SLIDE_BARRIER_CLEARANCE - height,
        width,
        height,
        rows: 1,
        cols: 1,
        seed: Math.random(),
      };
    }

    if (kind === 'regular') {
      const width = 54 + Math.floor(Math.random() * 14);
      const height = 64 + Math.floor(Math.random() * 14);
      return {
        id: this.nextEntityId++,
        kind: 'regular',
        x: spawnX,
        y: CONFIG.GROUND_Y - height,
        width,
        height,
        rows: 1,
        cols: 1,
        seed: Math.random(),
      };
    }

    const cols = 2;
    const rows = Math.random() < 0.5 ? 2 : 3;
    const width = 114 + Math.floor(Math.random() * 20);
    const height = rows === 2 ? 150 : 166;
    return {
      id: this.nextEntityId++,
      kind: 'pile',
      x: spawnX,
      y: CONFIG.GROUND_Y - height,
      width,
      height,
      rows,
      cols,
      seed: Math.random(),
    };
  }

  // ---------------------------------------------------------------------------
  // Missiles (High & Mid Lanes) & Thrown Bombs
  // ---------------------------------------------------------------------------

  public updateMissiles(dt: number): void {
    const cfg = this.getStageCfg();
    if (cfg.highMissiles || cfg.midMissiles) {
      this.missileCooldown -= dt;
      if (this.missileCooldown <= 0) {
        this.spawnMissile(cfg);
        this.missileCooldown =
          cfg.missileIntervalMin +
          Math.random() * (cfg.missileIntervalMax - cfg.missileIntervalMin);
      }
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (m.phase === 'warning') {
        m.warningTimer -= dt;
        if (m.warningTimer <= 0) {
          m.phase = 'active';
          m.x = this.viewWidth + 45;
          this.audio.playMissileWhoosh();
        }
      } else {
        m.x -= m.speed * dt;
        if (Math.random() < 0.65) {
          this.particles.push({
            x: m.x + m.width - 2,
            y: m.y + (Math.random() - 0.5) * 6,
            vx: 110 + Math.random() * 90,
            vy: (Math.random() - 0.5) * 35,
            size: 4 + Math.random() * 4,
            color: m.lane === 'mid' ? '#e879f9' : Math.random() < 0.5 ? '#fb923c' : '#fde047',
            alpha: 0.85,
            life: 0.18 + Math.random() * 0.14,
            maxLife: 0.32,
            rotation: 0,
            vRot: 0,
            gravityScale: 0,
            shape: 'rect',
          });
        }
        if (m.x + m.width < -120) {
          this.missiles.splice(i, 1);
        }
      }
    }
  }

  private spawnMissile(cfg: StageConfig): void {
    const lane: 'high' | 'mid' =
      cfg.midMissiles && (!cfg.highMissiles || Math.random() < 0.42)
        ? 'mid'
        : 'high';

    // Mid-height missiles fly cleanly at standing-torso height so SLIDE ducks beneath them
    const alt =
      lane === 'mid'
        ? [48, 56, 66][Math.floor(Math.random() * 3)]
        : [152, 182, 212, 238][Math.floor(Math.random() * 4)];

    this.missiles.push({
      id: this.nextEntityId++,
      phase: 'warning',
      lane,
      warningTimer: CONFIG.MISSILE_WARNING_TIME,
      x: this.viewWidth + 40,
      y: CONFIG.GROUND_Y - alt,
      width: 54,
      height: 18,
      speed: this.speed + (lane === 'mid' ? 300 : 350),
    });

    this.audio.playMissileWarning();
  }

  public updateThrownHazards(dt: number): void {
    const bombGravity = 1420;
    for (let i = this.thrownHazards.length - 1; i >= 0; i--) {
      const th = this.thrownHazards[i];
      th.vy += bombGravity * dt;
      th.x += th.vx * dt;
      th.y += th.vy * dt;
      th.rotation += th.vRot * dt;

      if (!this.getPitUnder(th.x) && th.y + th.radius >= CONFIG.GROUND_Y) {
        if (th.bouncesLeft > 0) {
          th.y = CONFIG.GROUND_Y - th.radius;
          th.vy = -th.vy * 0.52;
          th.vx *= 0.88;
          th.bouncesLeft -= 1;
          this.spawnDustBurst(th.x, CONFIG.GROUND_Y, 4, '#fb923c');
        } else {
          th.y = CONFIG.GROUND_Y - th.radius;
          th.vy = 0;
        }
      }

      if (th.x < -80 || th.y > CONFIG.GROUND_Y + 180) {
        this.thrownHazards.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collision Detection
  // ---------------------------------------------------------------------------

  public checkCollisions(): void {
    const p = this.player;
    const playerBox = this.getPlayerHitbox();
    const prevBottomY = p.prevY + p.height;
    const currBottomY = p.y + p.height;
    const wasOnObstacle = p.onObstacle;
    p.onObstacle = false;

    // 1. Slow-Gun pickup collection
    for (let i = this.slowGuns.length - 1; i >= 0; i--) {
      const sg = this.slowGuns[i];
      const sgBox: Rect = { x: sg.x - 20, y: sg.y - 18, w: 40, h: 36 };
      if (this.rectsOverlap(playerBox, sgBox)) {
        this.slowGuns.splice(i, 1);
        this.fireSlowGun();
      }
    }

    // 1b. Support Drone pickup collection
    for (let i = this.dronePickups.length - 1; i >= 0; i--) {
      const dp = this.dronePickups[i];
      const dpBox: Rect = { x: dp.x - 24, y: dp.y - 22, w: 48, h: 44 };
      if (this.rectsOverlap(playerBox, dpBox)) {
        this.dronePickups.splice(i, 1);
        this.deploySupportDrone();
      }
    }

    // 2. Catching / tackling the Bandit during Dash Mode!
    if (this.isDashing && this.bandit.staggerTimer <= 0) {
      const banditBox: Rect = {
        x: this.bandit.x - 10,
        y: this.bandit.y - 12,
        w: this.bandit.width + 20,
        h: this.bandit.height + 18,
      };
      const dashReachBox: Rect = {
        x: playerBox.x,
        y: playerBox.y - 8,
        w: playerBox.w + 24,
        h: playerBox.h + 16,
      };
      if (this.rectsOverlap(dashReachBox, banditBox)) {
        this.handleBanditTackle();
        return;
      }
    }

    // 3. Sticky Gum puddles (ZERO health damage — slows & reduces jump 20%)
    for (let i = this.gumPuddles.length - 1; i >= 0; i--) {
      const gp = this.gumPuddles[i];
      const gpBox: Rect = {
        x: gp.x + 4,
        y: CONFIG.GROUND_Y - 12,
        w: gp.width - 8,
        h: 16,
      };
      if (!this.rectsOverlap(playerBox, gpBox)) continue;

      if (this.isDashing) {
        // Blast right through gum puddles cleanly while dashing!
        this.gumPuddles.splice(i, 1);
        this.spawnDustBurst(gp.x + gp.width * 0.5, CONFIG.GROUND_Y, 10, '#f0abfc');
      } else if (p.gumTimer < CONFIG.GUM_EFFECT_DURATION * 0.65) {
        p.gumTimer = CONFIG.GUM_EFFECT_DURATION;
        this.spawnDustBurst(p.x + p.width * 0.5, CONFIG.GROUND_Y, 8, '#e879f9');
        this.audio.playGumStep();
        this.emitHud();
      }
    }

    // 4. Obstacles (Dash Smash -25%, Slide Barriers, Safe Top Landing, or Side Hit)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];

      if (this.isDashing) {
        const obsFullBox: Rect = {
          x: obs.x + 2,
          y: obs.y,
          w: obs.width - 4,
          h: obs.height,
        };
        if (this.rectsOverlap(playerBox, obsFullBox)) {
          this.obstacles.splice(i, 1);
          this.rewardDashSmash(
            obs.x + obs.width * 0.5,
            obs.kind === 'SLIDE_BARRIER'
              ? CONFIG.GROUND_Y - CONFIG.SLIDE_BARRIER_CLEARANCE - 18
              : obs.y + Math.min(34, obs.height * 0.4)
          );
          this.spawnSmashDebris(obs);
        }
        continue;
      }

      if (obs.kind === 'SLIDE_BARRIER') {
        const barrierBox: Rect = {
          x: obs.x + 6,
          y: obs.y,
          w: obs.width - 12,
          h: obs.height,
        };
        if (this.invincibleTimer <= 0 && this.rectsOverlap(playerBox, barrierBox)) {
          this.applyDamage(
            playerBox.x + playerBox.w,
            CONFIG.GROUND_Y - CONFIG.SLIDE_BARRIER_CLEARANCE - 10
          );
          if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
        } else if (
          !obs.slidPast &&
          p.slideTimer > 0 &&
          p.x + p.width * 0.5 >= obs.x + obs.width * 0.4 &&
          p.x <= obs.x + obs.width + 12
        ) {
          obs.slidPast = true;
          this.spawnDustBurst(
            p.x + p.width * 0.6,
            CONFIG.GROUND_Y - 2,
            10,
            '#fde047'
          );
          this.audio.playBarrierSlideWhoosh();
          this.awardStunt(
            'CLEAN SLIDE!',
            CONFIG.SLIDE_BARRIER_BONUS,
            CONFIG.SLIDE_BARRIER_DASH_BONUS
          );
        }
        continue;
      }

      // Context-sensitive Speed / Kong Vault over regular crates!
      if (
        obs.kind === 'regular' &&
        !obs.vaulted &&
        !p.onGround &&
        p.x + p.width >= obs.x - 16 &&
        p.x <= obs.x + obs.width + 6 &&
        currBottomY <= obs.y + 46 &&
        currBottomY >= obs.y - 48 &&
        p.vy < 320
      ) {
        obs.vaulted = true;
        p.vaultTimer = CONFIG.VAULT_DURATION;
        p.vaultBoostTimer = 0.28;
        p.flipTimer = 0;
        p.slideTimer = 0;
        p.vy = Math.min(p.vy, -240);
        this.spawnDustBurst(obs.x + obs.width * 0.45, obs.y, 7, '#7dd3fc');
        this.audio.playVaultSlap();
        this.awardStunt(
          'SPEED VAULT!',
          CONFIG.STUNT_POINTS_VAULT,
          CONFIG.STUNT_DASH_BONUS
        );
      }

      const horizOverlap =
        playerBox.x + playerBox.w > obs.x + 4 &&
        playerBox.x < obs.x + obs.width - 4;
      if (!horizOverlap) continue;

      // Safe Top Landing (Platforming)
      const isTopLanding =
        p.vy >= 0 &&
        prevBottomY <= obs.y + CONFIG.LANDING_TOLERANCE &&
        currBottomY >= obs.y;

      if (isTopLanding) {
        const justLanded = !p.onGround && !wasOnObstacle;
        this.handlePlayerLanding(obs.y, true, justLanded);
        continue;
      }

      // Side Collision (Damage)
      const obsSideBox: Rect = {
        x: obs.x + 6,
        y: obs.y + 10,
        w: obs.width - 12,
        h: Math.max(0, obs.height - 10),
      };
      if (this.invincibleTimer <= 0 && this.rectsOverlap(playerBox, obsSideBox)) {
        this.applyDamage(playerBox.x + playerBox.w, playerBox.y + playerBox.h * 0.5);
        if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
      }
    }

    // 5. Aerial Missiles (with Clean Slide under reward!)
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (m.phase !== 'active') continue;
      const mBox: Rect = {
        x: m.x + 2,
        y: m.y - m.height * 0.5,
        w: m.width - 4,
        h: m.height,
      };
      if (!this.rectsOverlap(playerBox, mBox)) {
        // Check if player cleanly slid underneath a dangerous mid missile
        if (
          p.slideTimer > 0 &&
          !m.slidPast &&
          m.x + m.width * 0.5 < p.x + p.width * 0.5 &&
          m.x + m.width > p.x - 10 &&
          mBox.y + mBox.h <= playerBox.y + 8 &&
          mBox.y + mBox.h >= p.y - 10
        ) {
          m.slidPast = true;
          this.awardStunt(
            'CLEAN SLIDE!',
            CONFIG.STUNT_POINTS_SLIDE,
            CONFIG.STUNT_DASH_BONUS
          );
        }
        continue;
      }

      if (this.isDashing) {
        this.missiles.splice(i, 1);
        this.rewardDashSmash(m.x + m.width * 0.5, m.y);
        this.spawnExplosion(m.x + m.width * 0.5, m.y, '#38bdf8', '#fde047');
      } else if (this.invincibleTimer <= 0) {
        this.missiles.splice(i, 1);
        this.spawnExplosion(m.x + m.width * 0.5, m.y, '#ef4444', '#fb923c');
        this.applyDamage(m.x + m.width * 0.5, m.y);
        if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
      }
    }

    // 6. Bandit-Thrown Spiked Bombs (with Clean Slide under reward!)
    for (let i = this.thrownHazards.length - 1; i >= 0; i--) {
      const th = this.thrownHazards[i];
      const thBox: Rect = {
        x: th.x - th.radius + 2,
        y: th.y - th.radius + 2,
        w: (th.radius - 2) * 2,
        h: (th.radius - 2) * 2,
      };
      if (!this.rectsOverlap(playerBox, thBox)) {
        if (
          p.slideTimer > 0 &&
          !th.slidPast &&
          th.x < p.x + p.width * 0.5 &&
          th.x > p.x - 24 &&
          thBox.y + thBox.h <= playerBox.y + 8 &&
          thBox.y + thBox.h >= p.y - 14
        ) {
          th.slidPast = true;
          this.awardStunt(
            'CLEAN SLIDE!',
            CONFIG.STUNT_POINTS_SLIDE,
            CONFIG.STUNT_DASH_BONUS
          );
        }
        continue;
      }

      if (this.isDashing) {
        this.thrownHazards.splice(i, 1);
        this.rewardDashSmash(th.x, th.y);
        this.spawnExplosion(th.x, th.y, '#38bdf8', '#facc15');
      } else if (this.invincibleTimer <= 0) {
        this.thrownHazards.splice(i, 1);
        this.spawnExplosion(th.x, th.y, '#ef4444', '#fb923c');
        this.applyDamage(th.x, th.y);
        if (this.state !== 'PLAYING' && this.state !== 'BOSS_FIGHT') return;
      }
    }
  }

  private handlePlayerLanding(
    surfaceY: number,
    isObstacle: boolean,
    wasAirborne: boolean
  ): void {
    const p = this.player;
    p.y = surfaceY - p.height;
    p.vy = 0;
    p.onGround = true;
    p.onObstacle = isObstacle;
    p.jumpsRemaining = CONFIG.MAX_JUMPS;

    if (wasAirborne) {
      if (p.queuedSlideAfterFastFall && !this.isDashing) {
        p.queuedSlideAfterFastFall = false;
        p.slideTimer = CONFIG.SLIDE_DURATION;
        p.rollTimer = 0;
        p.scaleX = 1.16;
        p.scaleY = 0.88;
        this.audio.playSlideScrape();
        this.spawnDustBurst(p.x + p.width * 0.5, surfaceY, 10, '#cbd5e1');
      } else if (
        !this.isDashing &&
        p.slideTimer <= 0 &&
        (p.peakFallVy >= CONFIG.ROLL_FALL_VY_THRESHOLD || p.usedDoubleJumpInAir)
      ) {
        p.rollTimer = CONFIG.ROLL_DURATION;
        p.pose.spinAngle = 0;
        p.scaleX = 1.12;
        p.scaleY = 0.9;
        this.audio.playRollThud();
        this.spawnDustBurst(p.x + p.width * 0.5, surfaceY, 9, '#94a3b8');
        this.awardStunt('PARKOUR ROLL!', CONFIG.STUNT_POINTS_ROLL, 0);
      } else {
        p.scaleX = 1.2;
        p.scaleY = 0.82;
        this.spawnDustBurst(
          p.x + p.width * 0.5,
          surfaceY,
          6,
          isObstacle ? '#94a3b8' : '#64748b'
        );
        if (isObstacle) {
          this.audio.playPlatformLand();
        }
      }
    }

    p.peakFallVy = 0;
    p.usedDoubleJumpInAir = false;
    p.flipTimer = 0;
  }

  private awardStunt(label: string, points: number, dashBonus: number): void {
    this.totalBonusPoints += points;
    if (dashBonus > 0 && !this.isDashing && this.dashEnergy < 100) {
      this.dashEnergy = Math.min(100, this.dashEnergy + dashBonus);
      if (this.dashEnergy >= 100 && !this.dashReadyAnnounced) {
        this.dashReadyAnnounced = true;
        this.audio.playDashReady();
      }
    }

    if (this.player.stuntCalloutCooldown <= 0) {
      this.player.stuntCalloutCooldown = CONFIG.STUNT_CALLOUT_COOLDOWN;
      this.floatingTexts.push({
        x: this.player.x + this.player.width * 0.5 + 10,
        y: this.player.y - 22,
        vy: -76,
        text: `${label} +${points}`,
        color: '#7dd3fc',
        life: 0.78,
        maxLife: 0.78,
        scale: 1.0,
      });
    }
  }

  /**
   * Drives fluid parkour pose interpolation, trailing ribbon physics,
   * footstep/slide dust puffs, and ghost motion-blur afterimages.
   */
  private updateParkourAnimation(dt: number, scrollSpeed: number): void {
    const p = this.player;
    const b = this.bandit;

    // Decrement stunt & cooldown timers
    if (p.vaultTimer > 0) p.vaultTimer = Math.max(0, p.vaultTimer - dt);
    if (p.flipTimer > 0) p.flipTimer = Math.max(0, p.flipTimer - dt);
    if (p.rollTimer > 0) p.rollTimer = Math.max(0, p.rollTimer - dt);
    if (p.slideTimer > 0) {
      p.slideTimer = Math.max(0, p.slideTimer - dt);
      // Auto-extend Slide slightly if still directly underneath an Overhead Slide Barrier
      if (p.slideTimer <= 0.06 && this.isPlayerUnderSlideBarrier()) {
        p.slideTimer = 0.08;
      }
    }
    if (p.hitAnimTimer > 0) p.hitAnimTimer = Math.max(0, p.hitAnimTimer - dt);
    if (p.vaultBoostTimer > 0) p.vaultBoostTimer = Math.max(0, p.vaultBoostTimer - dt);
    if (p.stuntCalloutCooldown > 0) {
      p.stuntCalloutCooldown = Math.max(0, p.stuntCalloutCooldown - dt);
    }

    if (b.vaultTimer > 0) b.vaultTimer = Math.max(0, b.vaultTimer - dt);
    if (b.flipTimer > 0) b.flipTimer = Math.max(0, b.flipTimer - dt);
    if (b.rollTimer > 0) b.rollTimer = Math.max(0, b.rollTimer - dt);
    if (b.slideTimer > 0) b.slideTimer = Math.max(0, b.slideTimer - dt);

    // Resolve Player animation state (priority order)
    const isVictoryPose =
      this.state === 'CATCHING' ||
      this.state === 'STAGE_COMPLETE' ||
      this.state === 'VICTORY';

    if (isVictoryPose) {
      p.animState = ANIM_STATES.TACKLE;
    } else if (p.hitAnimTimer > 0) {
      p.animState = ANIM_STATES.HIT;
    } else if (this.isDashing) {
      p.animState = ANIM_STATES.DASH;
    } else if (p.slideTimer > 0) {
      p.animState = ANIM_STATES.SLIDE;
    } else if (p.vaultTimer > 0) {
      p.animState = ANIM_STATES.VAULT;
    } else if (p.flipTimer > 0) {
      p.animState = ANIM_STATES.FLIP;
    } else if (p.rollTimer > 0) {
      p.animState = ANIM_STATES.ROLL;
    } else if (!p.onGround) {
      p.animState = ANIM_STATES.JUMP;
    } else {
      p.animState = ANIM_STATES.RUN;
    }

    // Drive forward somersault / roll rotation smoothly
    if (p.animState === ANIM_STATES.FLIP) {
      const progress = 1 - p.flipTimer / CONFIG.FLIP_DURATION;
      p.pose.spinAngle = progress * Math.PI * 2;
    } else if (p.animState === ANIM_STATES.ROLL) {
      const progress = 1 - p.rollTimer / CONFIG.ROLL_DURATION;
      p.pose.spinAngle = progress * Math.PI * 2;
    } else {
      p.pose.spinAngle = 0;
    }

    const pTarget = computeTargetPose(p.animState, p.runCycle, p.vy);
    lerpPose(p.pose, pTarget, Math.min(1, dt * 16));

    // Resolve Bandit animation state
    if (b.caught) {
      b.animState = ANIM_STATES.HIT;
    } else if (b.slideTimer > 0) {
      b.animState = ANIM_STATES.SLIDE;
    } else if (b.vaultTimer > 0) {
      b.animState = ANIM_STATES.VAULT;
    } else if (b.flipTimer > 0) {
      b.animState = ANIM_STATES.FLIP;
    } else if (b.rollTimer > 0) {
      b.animState = ANIM_STATES.ROLL;
    } else if (!b.onGround) {
      b.animState = ANIM_STATES.JUMP;
    } else {
      b.animState = ANIM_STATES.RUN;
    }

    if (b.animState === ANIM_STATES.FLIP) {
      const progress = 1 - b.flipTimer / 0.46;
      b.pose.spinAngle = progress * Math.PI * 2;
    } else if (b.animState === ANIM_STATES.ROLL) {
      const progress = 1 - b.rollTimer / 0.32;
      b.pose.spinAngle = progress * Math.PI * 2;
    } else {
      b.pose.spinAngle = 0;
    }

    const bTarget = computeTargetPose(b.animState, b.runCycle, b.vy);
    lerpPose(b.pose, bTarget, Math.min(1, dt * 16));

    // Update trailing bandana/scarf cloth ribbons
    const pAnchor = getHeadAnchor(p.x, p.y, p.width, p.height, p.pose);
    updateRibbon(
      p.ribbon,
      pAnchor.x,
      pAnchor.y,
      this.isDashing ? scrollSpeed * 1.45 : scrollSpeed,
      this.worldTime,
      dt,
      this.isDashing ? 8.2 : 6.0
    );

    const bAnchor = getHeadAnchor(b.x, b.y, b.width, b.height, b.pose);
    updateRibbon(
      b.ribbon,
      bAnchor.x,
      bAnchor.y,
      scrollSpeed,
      this.worldTime,
      dt,
      6.4
    );

    // Subtle ground dust puffs during active gameplay
    if (this.state === 'PLAYING') {
      if (p.animState === ANIM_STATES.RUN && p.onGround) {
        p.footstepDustTimer -= dt;
        if (p.footstepDustTimer <= 0) {
          p.footstepDustTimer = 0.16;
          this.particles.push({
            x: p.x + p.width * 0.3,
            y: p.y + p.height - 2,
            vx: -90 - Math.random() * 60,
            vy: -18 - Math.random() * 34,
            size: 3 + Math.random() * 2.5,
            color: 'rgba(148, 163, 184, 0.7)',
            alpha: 0.55,
            life: 0.24,
            maxLife: 0.24,
            rotation: Math.random() * Math.PI,
            vRot: 2,
            gravityScale: 0.1,
            shape: 'rect',
          });
        }
      } else if (p.animState === ANIM_STATES.SLIDE && p.onGround) {
        p.footstepDustTimer -= dt;
        if (p.footstepDustTimer <= 0) {
          p.footstepDustTimer = 0.04;
          const isSpark = Math.random() < 0.35;
          this.particles.push({
            x: p.x + p.width * 0.65,
            y: p.y + p.height - 2,
            vx: -140 - Math.random() * 110,
            vy: -25 - Math.random() * 65,
            size: isSpark ? 4 : 3.5 + Math.random() * 3,
            color: isSpark ? '#7dd3fc' : '#94a3b8',
            alpha: 0.85,
            life: 0.22 + Math.random() * 0.12,
            maxLife: 0.34,
            rotation: Math.random() * Math.PI,
            vRot: 6,
            gravityScale: isSpark ? 0.2 : 0.08,
            shape: isSpark ? 'spark' : 'rect',
          });
        }
      } else if (p.animState === ANIM_STATES.ROLL && p.onGround) {
        p.footstepDustTimer -= dt;
        if (p.footstepDustTimer <= 0) {
          p.footstepDustTimer = 0.055;
          this.particles.push({
            x: p.x + p.width * 0.4,
            y: p.y + p.height - 4,
            vx: -110 - Math.random() * 60,
            vy: -30 - Math.random() * 45,
            size: 4 + Math.random() * 3,
            color: '#94a3b8',
            alpha: 0.65,
            life: 0.26,
            maxLife: 0.26,
            rotation: Math.random() * Math.PI,
            vRot: 4,
            gravityScale: 0.12,
            shape: 'rect',
          });
        }
      }

      // Motion-blur ghost afterimages during Dash, Flip, Vault & Slide!
      const emitGhost =
        this.isDashing ||
        p.animState === ANIM_STATES.FLIP ||
        p.animState === ANIM_STATES.VAULT ||
        p.animState === ANIM_STATES.SLIDE;

      if (emitGhost) {
        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = this.isDashing ? 0.028 : 0.052;
          this.afterimages.push({
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
            pose: { ...p.pose },
            animState: p.animState,
            scaleX: p.scaleX,
            scaleY: p.scaleY,
            role: 'hero',
            alpha: this.isDashing ? 0.72 : 0.44,
          });
        }
      }
    }
  }

  private handleBanditTackle(): void {
    const cfg = this.getStageCfg();
    this.tacklesDone += 1;

    // Stage 10 Boss Finale: First tackle breaks him free — require a 2nd tackle!
    if (this.tacklesDone < cfg.tacklesRequired) {
      this.isDashing = false;
      this.dashEnergy = 40; // Give partial recharge boost to keep finale thrilling
      this.dashReadyAnnounced = false;
      this.bandit.staggerTimer = 0.9;
      this.bandit.pushbackTelegraph = 0;
      this.banditGapMeters = cfg.initialBanditGap * 0.58;
      this.totalBonusPoints += CONFIG.TACKLE_BONUS;
      this.hitstopTimer = 0.05;
      this.triggerShake(0.26, 10);

      this.spawnVictoryBurst(
        this.bandit.x + this.bandit.width * 0.5,
        this.bandit.y + this.bandit.height * 0.45
      );
      this.floatingTexts.push({
        x: this.bandit.x + this.bandit.width * 0.5,
        y: this.bandit.y - 28,
        vy: -70,
        text: `TACKLE ${this.tacklesDone}/${cfg.tacklesRequired}! HE BROKE FREE!`,
        color: '#fde047',
        life: 1.35,
        maxLife: 1.35,
        scale: 1.18,
      });
      this.audio.playBossTackleBreak();
      this.emitHud();
      return;
    }

    this.startCatchSequence();
  }

  private rewardDashSmash(fx: number, fy: number): void {
    this.totalBonusPoints += CONFIG.DASH_SMASH_BONUS;
    this.totalSmashedCount += 1;
    this.stageSmashedCount += 1;
    this.consumeDashEnergy(CONFIG.DASH_SMASH_COST);
    this.hitstopTimer = CONFIG.HITSTOP_SMASH;
    this.triggerShake(CONFIG.SHAKE_SMASH_DURATION, CONFIG.SHAKE_SMASH_MAGNITUDE);
    this.floatingTexts.push({
      x: fx,
      y: fy,
      vy: -95,
      text: `+${CONFIG.DASH_SMASH_BONUS}`,
      color: '#38bdf8',
      life: 0.75,
      maxLife: 0.75,
      scale: 1.22,
    });
    this.audio.playSmash();
    this.emitHud();
  }

  private applyDamage(fx: number, fy: number): void {
    this.health = Math.max(0, this.health - 1);
    this.invincibleTimer = CONFIG.INVINCIBLE_DURATION;
    this.slowdownTimer = CONFIG.HIT_SLOWDOWN_DURATION;
    this.player.hitAnimTimer = CONFIG.HIT_ANIM_DURATION;
    this.player.slideTimer = 0;
    this.player.vaultTimer = 0;
    this.player.flipTimer = 0;
    this.player.rollTimer = 0;
    this.banditGapMeters = Math.min(
      this.getStageCfg().maxBanditGap,
      this.banditGapMeters + CONFIG.HIT_BANDIT_PULLBACK
    );

    this.triggerShake(CONFIG.SHAKE_HIT_DURATION, CONFIG.SHAKE_HIT_MAGNITUDE);
    this.spawnHitSparks(fx, fy);

    if (this.health <= 0) {
      this.triggerGameOver();
    } else {
      this.floatingTexts.push({
        x: this.player.x + this.player.width * 0.5,
        y: this.player.y - 14,
        vy: -70,
        text: '-1 HP',
        color: '#f87171',
        life: 0.85,
        maxLife: 0.85,
        scale: 1.1,
      });
      this.audio.playHit();
      this.emitHud();
    }
  }

  private startCatchSequence(): void {
    this.state = 'CATCHING';
    this.catchSequenceTimer = 0;
    this.catchDecelSpeed = this.speed * 0.85;
    this.isDashing = false;
    this.banditGapMeters = 0;
    this.bandit.caught = true;
    this.bandit.pushbackTelegraph = 0;
    this.bandit.vy = -440;
    this.bandit.onGround = false;
    this.player.vy = -260;
    this.player.onGround = false;
    this.player.gumTimer = 0;
    this.totalBonusPoints += CONFIG.TACKLE_BONUS;
    this.missiles = [];
    this.thrownHazards = [];
    this.gumProjectiles = [];
    this.shockwaves = [];
    this.hitstopTimer = 0.055;

    this.triggerShake(0.32, 12);
    this.spawnVictoryBurst(
      this.bandit.x + this.bandit.width * 0.5,
      this.bandit.y + this.bandit.height * 0.45
    );
    this.floatingTexts.push({
      x: this.bandit.x + this.bandit.width * 0.5,
      y: this.bandit.y - 26,
      vy: -65,
      text: `CAUGHT! +${CONFIG.TACKLE_BONUS}`,
      color: '#fde047',
      life: 1.2,
      maxLife: 1.2,
      scale: 1.35,
    });

    this.audio.playCatchTackle();
    this.emitHud();
  }

  private updateCatchSequence(dt: number): void {
    this.catchSequenceTimer += dt;
    this.catchDecelSpeed = Math.max(0, this.catchDecelSpeed - 900 * dt);
    const dx = this.catchDecelSpeed * dt;
    this.scrollDistancePx += dx;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      this.obstacles[i].x -= dx;
      if (this.obstacles[i].x + this.obstacles[i].width < -140) {
        this.obstacles.splice(i, 1);
      }
    }
    for (let i = this.pits.length - 1; i >= 0; i--) {
      this.pits[i].x -= dx;
      if (this.pits[i].x + this.pits[i].width < -220) {
        this.pits.splice(i, 1);
      }
    }
    for (let i = this.gumPuddles.length - 1; i >= 0; i--) {
      this.gumPuddles[i].x -= dx;
      if (this.gumPuddles[i].x + this.gumPuddles[i].width < -120) {
        this.gumPuddles.splice(i, 1);
      }
    }

    const p = this.player;
    p.vy += CONFIG.GRAVITY * 0.85 * dt;
    p.y += p.vy * dt;
    if (p.y >= CONFIG.GROUND_Y - p.height) {
      p.y = CONFIG.GROUND_Y - p.height;
      p.vy = 0;
      p.onGround = true;
    }

    const b = this.bandit;
    b.vy += CONFIG.GRAVITY * 0.85 * dt;
    b.y += b.vy * dt;
    if (b.y < CONFIG.GROUND_Y - b.height) {
      b.x += 115 * dt;
      b.tumbleAngle = Math.min(Math.PI * 0.42, b.tumbleAngle + dt * 5.2);
    } else {
      b.y = CONFIG.GROUND_Y - b.height;
      b.vy = 0;
      b.onGround = true;
      b.tumbleAngle = Math.PI * 0.42;
    }

    this.updateParkourAnimation(dt, this.catchDecelSpeed);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);

    if (this.catchSequenceTimer >= CONFIG.CATCH_SEQUENCE_DURATION) {
      this.finishCatchStage();
    }
  }

  private finishCatchStage(): void {
    const finalScore = this.getTotalScore();
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.isNewBest = true;
      this.saveBestScore(this.bestScore);
    }

    if (this.stageIndex >= STAGE_CONFIG.length - 1) {
      // Stage 10 Phase 1 complete — trigger THE MASTER Phase 2 Boss Fight!
      this.startBossIntro();
      return;
    }

    this.endScreenLockTimer = CONFIG.END_SCREEN_LOCK_TIME;
    this.state = 'STAGE_COMPLETE';
    this.emitHud(true);
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.isDashing = false;
    this.endScreenLockTimer = CONFIG.END_SCREEN_LOCK_TIME;

    const finalScore = this.getTotalScore();
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.isNewBest = true;
      this.saveBestScore(this.bestScore);
    }

    this.audio.playGameOver();
    this.emitHud();
  }

  // ---------------------------------------------------------------------------
  // Rendering (Canvas 2D)
  // ---------------------------------------------------------------------------

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    ctx.fillStyle = this.getStageCfg().skyTop;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0 && this.state !== 'PAUSED') {
      const intensity =
        this.shakeMagnitude *
        (this.shakeTimer /
          Math.max(CONFIG.SHAKE_HIT_DURATION, CONFIG.SHAKE_SMASH_DURATION));
      shakeX = (Math.random() * 2 - 1) * intensity;
      shakeY = (Math.random() * 2 - 1) * intensity;
    }

    ctx.translate(shakeX, this.groundScreenOffsetY + shakeY);
    ctx.scale(this.viewScale, this.viewScale);

    const topWorldY = -this.groundScreenOffsetY / this.viewScale;
    const bottomWorldY =
      (this.cssHeight - this.groundScreenOffsetY) / this.viewScale;

    this.drawParallaxBackground(ctx, topWorldY);
    this.drawGroundWithPits(ctx, bottomWorldY);
    this.drawCheckpointGates(ctx);
    this.drawGumPuddles(ctx);
    this.drawSpeedLines(ctx);
    this.drawObstacles(ctx);
    this.drawSlowGuns(ctx);
    this.drawDronePickups(ctx);
    this.drawAfterimages(ctx);
    if (
      this.state !== 'BOSS_INTRO' &&
      this.state !== 'BOSS_FIGHT' &&
      this.state !== 'BOSS_DEFEATED' &&
      !(this.stageIndex === STAGE_CONFIG.length - 1 && this.bossDefeated)
    ) {
      this.drawBandit(ctx);
    }
    this.drawPlayer(ctx);
    this.drawSupportDrone(ctx);
    this.drawMasterBoss(ctx);
    this.drawPlayerBullets(ctx);
    this.drawBossBullets(ctx);
    this.drawFreezeBeams(ctx);
    this.drawMissiles(ctx);
    this.drawThrownHazards(ctx);
    this.drawGumProjectiles(ctx);
    this.drawShockwaves(ctx);
    this.drawStatusPrompts(ctx);
    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);

    ctx.restore();
  }

  private drawParallaxBackground(
    ctx: CanvasRenderingContext2D,
    topWorldY: number
  ): void {
    const inBossArena =
      this.state === 'BOSS_INTRO' ||
      this.state === 'BOSS_FIGHT' ||
      this.state === 'BOSS_DEFEATED' ||
      (this.state === 'VICTORY' && this.bossDefeated);
    const cfg = this.getStageCfg();
    const skyGrad = ctx.createLinearGradient(0, topWorldY, 0, CONFIG.GROUND_Y);
    if (inBossArena) {
      skyGrad.addColorStop(0, '#0f0308');
      skyGrad.addColorStop(0.55, '#2a0714');
      skyGrad.addColorStop(1, '#4c0f1f');
    } else {
      skyGrad.addColorStop(0, cfg.skyTop);
      skyGrad.addColorStop(0.55, cfg.skyMid);
      skyGrad.addColorStop(1, cfg.skyBottom);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(
      -40,
      topWorldY - 40,
      this.viewWidth + 80,
      CONFIG.GROUND_Y - topWorldY + 50
    );

    if (inBossArena) {
      // Subtle electric-storm crimson lightning pulses across the boss sky
      const flash = Math.sin(this.worldTime * 4.1) * Math.sin(this.worldTime * 11.7);
      if (flash > 0.86) {
        ctx.save();
        ctx.fillStyle = `rgba(244, 63, 94, ${(flash - 0.86) * 0.65})`;
        ctx.fillRect(-40, topWorldY - 40, this.viewWidth + 80, CONFIG.GROUND_Y - topWorldY + 50);
        const boltX = this.viewWidth * (0.28 + ((Math.floor(this.worldTime * 2) * 37) % 52) / 100);
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(boltX, topWorldY);
        ctx.lineTo(boltX - 18, topWorldY + 120);
        ctx.lineTo(boltX + 12, topWorldY + 210);
        ctx.lineTo(boltX - 14, CONFIG.GROUND_Y - 120);
        ctx.stroke();
        ctx.restore();
      }
    }

    const moonX = this.viewWidth * 0.78;
    const moonY = Math.max(topWorldY + 95, 118);
    const halo = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 128);
    halo.addColorStop(0, 'rgba(186, 230, 253, 0.22)');
    halo.addColorStop(0.4, 'rgba(148, 163, 184, 0.08)');
    halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 128, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cfg.skyMid;
    ctx.beginPath();
    ctx.arc(moonX + 10, moonY - 5, 22, 0, Math.PI * 2);
    ctx.fill();

    for (const s of this.stars) {
      const sx = s.x * this.viewWidth;
      const sy = CONFIG.GROUND_Y - s.y;
      const twinkle =
        0.65 + 0.35 * Math.sin(this.worldTime * 1.9 + s.twinkleOffset);
      ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha * twinkle})`;
      ctx.fillRect(sx, sy, s.size, s.size);
    }

    const horizonGrad = ctx.createLinearGradient(
      0,
      CONFIG.GROUND_Y - 130,
      0,
      CONFIG.GROUND_Y
    );
    horizonGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    horizonGrad.addColorStop(1, cfg.horizonGlow);
    ctx.fillStyle = horizonGrad;
    ctx.fillRect(-40, CONFIG.GROUND_Y - 130, this.viewWidth + 80, 130);

    const farLoopW = 1400;
    const farOffset = (this.scrollDistancePx * 0.09) % farLoopW;
    ctx.fillStyle = '#121b2b';
    for (let copy = 0; copy < Math.ceil(this.viewWidth / farLoopW) + 2; copy++) {
      const baseX = copy * farLoopW - farOffset;
      for (const b of this.farSkyline) {
        const bx = baseX + b.x;
        if (bx + b.w < -40 || bx > this.viewWidth + 40) continue;
        ctx.fillRect(bx, CONFIG.GROUND_Y - b.h, b.w, b.h);
      }
    }

    const midLoopW = 1360;
    const midOffset = (this.scrollDistancePx * 0.22) % midLoopW;
    for (let copy = 0; copy < Math.ceil(this.viewWidth / midLoopW) + 2; copy++) {
      const baseX = copy * midLoopW - midOffset;
      for (const b of this.midSkyline) {
        const bx = baseX + b.x;
        if (bx + b.w < -40 || bx > this.viewWidth + 40) continue;
        ctx.fillStyle = '#182336';
        ctx.fillRect(bx, CONFIG.GROUND_Y - b.h, b.w, b.h);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.fillRect(bx, CONFIG.GROUND_Y - b.h, b.w, 2);

        for (const win of b.windows) {
          if (!win.lit) continue;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
          ctx.fillRect(bx + win.ox, CONFIG.GROUND_Y - b.h + win.oy, 5, 7);
        }
      }
    }

    const lampSpacing = 280;
    const lampOffset = (this.scrollDistancePx * 0.48) % lampSpacing;
    for (
      let x = -lampOffset - lampSpacing;
      x < this.viewWidth + lampSpacing;
      x += lampSpacing
    ) {
      ctx.fillStyle = '#243248';
      ctx.fillRect(x, CONFIG.GROUND_Y - 125, 5, 125);
      ctx.fillRect(x, CONFIG.GROUND_Y - 125, 22, 4);

      const cone = ctx.createRadialGradient(
        x + 19,
        CONFIG.GROUND_Y - 120,
        2,
        x + 19,
        CONFIG.GROUND_Y - 60,
        85
      );
      cone.addColorStop(0, 'rgba(251, 191, 36, 0.2)');
      cone.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.arc(x + 19, CONFIG.GROUND_Y - 70, 85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde68a';
      ctx.fillRect(x + 15, CONFIG.GROUND_Y - 121, 8, 3);
    }

    ctx.fillStyle = '#223045';
    ctx.fillRect(-40, CONFIG.GROUND_Y - 26, this.viewWidth + 80, 4);
    const postSpacing = 90;
    const postOffset = (this.scrollDistancePx * 0.65) % postSpacing;
    for (
      let x = -postOffset - postSpacing;
      x < this.viewWidth + postSpacing;
      x += postSpacing
    ) {
      ctx.fillStyle = '#1d293b';
      ctx.fillRect(x, CONFIG.GROUND_Y - 26, 4, 26);
    }
  }

  private drawGroundWithPits(
    ctx: CanvasRenderingContext2D,
    bottomWorldY: number
  ): void {
    const groundHeight = Math.max(180, bottomWorldY - CONFIG.GROUND_Y + 40);
    const sortedPits = [...this.pits].sort((a, b) => a.x - b.x);
    const segments: Array<{ start: number; end: number }> = [];
    let cursor = -40;
    for (const pit of sortedPits) {
      if (pit.x > cursor) {
        segments.push({ start: cursor, end: Math.min(this.viewWidth + 80, pit.x) });
      }
      cursor = Math.max(cursor, pit.x + pit.width);
    }
    if (cursor < this.viewWidth + 80) {
      segments.push({ start: cursor, end: this.viewWidth + 80 });
    }

    const deckGrad = ctx.createLinearGradient(
      0,
      CONFIG.GROUND_Y,
      0,
      CONFIG.GROUND_Y + groundHeight
    );
    deckGrad.addColorStop(0, '#1e293b');
    deckGrad.addColorStop(0.28, '#131c2b');
    deckGrad.addColorStop(1, '#090e17');

    for (const pit of sortedPits) {
      const pitGrad = ctx.createLinearGradient(
        0,
        CONFIG.GROUND_Y,
        0,
        CONFIG.GROUND_Y + groundHeight
      );
      pitGrad.addColorStop(0, 'rgba(6, 9, 15, 0.92)');
      pitGrad.addColorStop(1, '#03050a');
      ctx.fillStyle = pitGrad;
      ctx.fillRect(pit.x, CONFIG.GROUND_Y, pit.width, groundHeight);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.fillRect(pit.x, CONFIG.GROUND_Y, 8, groundHeight);
      ctx.fillRect(pit.x + pit.width - 8, CONFIG.GROUND_Y, 8, groundHeight);
    }

    for (const seg of segments) {
      const segW = seg.end - seg.start;
      if (segW <= 0) continue;

      ctx.save();
      ctx.beginPath();
      ctx.rect(seg.start, CONFIG.GROUND_Y, segW, groundHeight);
      ctx.clip();

      ctx.fillStyle = deckGrad;
      ctx.fillRect(seg.start, CONFIG.GROUND_Y, segW, groundHeight);

      ctx.fillStyle = this.isDashing ? '#38bdf8' : '#475569';
      ctx.fillRect(seg.start, CONFIG.GROUND_Y, segW, 3);
      if (this.isDashing) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(seg.start, CONFIG.GROUND_Y - 2, segW, 10);
      }

      const tileW = 120;
      const offset = this.scrollDistancePx % tileW;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 2;
      for (let x = -offset - tileW; x < this.viewWidth + tileW; x += tileW) {
        ctx.beginPath();
        ctx.moveTo(x, CONFIG.GROUND_Y + 3);
        ctx.lineTo(x - 16, CONFIG.GROUND_Y + 58);
        ctx.stroke();

        ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
        ctx.fillRect(x + 28, CONFIG.GROUND_Y + 20, 44, 4);
      }

      const tenMeterPx = CONFIG.PIXELS_PER_METER * 10;
      const tickOffset = this.scrollDistancePx % tenMeterPx;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      for (
        let x = -tickOffset - tenMeterPx;
        x < this.viewWidth + tenMeterPx;
        x += tenMeterPx
      ) {
        ctx.fillRect(x, CONFIG.GROUND_Y + 3, 2, 10);
      }
      ctx.restore();
    }

    for (const pit of sortedPits) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(pit.x - 18, CONFIG.GROUND_Y, 18, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(pit.x - 4, CONFIG.GROUND_Y + 5, 4, groundHeight);

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(pit.x + pit.width, CONFIG.GROUND_Y, 18, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(pit.x + pit.width, CONFIG.GROUND_Y + 5, 4, groundHeight);
    }
  }

  private drawGumPuddles(ctx: CanvasRenderingContext2D): void {
    for (const gp of this.gumPuddles) {
      const cx = gp.x + gp.width * 0.5;
      // Glowing purple/pink sticky puddle base
      ctx.save();
      ctx.fillStyle = 'rgba(217, 70, 239, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, CONFIG.GROUND_Y + 1, gp.width * 0.56, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d946ef';
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, CONFIG.GROUND_Y - 1, gp.width * 0.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Animated popping gum bubbles
      for (let b = 0; b < 3; b++) {
        const bx = gp.x + 16 + b * ((gp.width - 32) / 2);
        const phase = (this.worldTime * 3.2 + gp.bubbleSeed + b * 1.4) % 2;
        const r = 2.5 + Math.sin(Math.min(1, phase) * Math.PI) * 4.5;
        ctx.fillStyle = '#f0abfc';
        ctx.beginPath();
        ctx.arc(bx, CONFIG.GROUND_Y - 4 - r * 0.5, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawGumProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const gp of this.gumProjectiles) {
      ctx.save();
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#fdf4ff';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#d946ef';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, gp.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSlowGuns(ctx: CanvasRenderingContext2D): void {
    for (const sg of this.slowGuns) {
      const y = sg.y + Math.sin(this.worldTime * 5 + sg.bobOffset) * 6;
      ctx.save();
      ctx.translate(sg.x, y);

      // Soft icy glow halo
      const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 32);
      halo.addColorStop(0, 'rgba(103, 232, 249, 0.55)');
      halo.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();

      // Rotating crisp border ring
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 22, this.worldTime * 2, this.worldTime * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stylized ice blaster silhouette
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.8;
      // Handle
      ctx.beginPath();
      ctx.roundRect(-8, 1, 7, 11, 2);
      ctx.fill();
      ctx.stroke();
      // Main barrel
      ctx.beginPath();
      ctx.roundRect(-12, -7, 26, 10, 3);
      ctx.fill();
      ctx.stroke();
      // Glowing muzzle crystal
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(10, -5, 5, 6);

      ctx.restore();
    }
  }

  private drawDronePickups(ctx: CanvasRenderingContext2D): void {
    for (const dp of this.dronePickups) {
      const y = dp.y + Math.sin(this.worldTime * 4.5 + dp.bobOffset) * 6.5;
      ctx.save();
      ctx.translate(dp.x, y);

      // Emerald/cyan glow halo
      const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 36);
      halo.addColorStop(0, 'rgba(52, 211, 153, 0.52)');
      halo.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
      halo.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed ring
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 24, -this.worldTime * 2.4, -this.worldTime * 2.4 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Spinning side rotor blades
      const bladeW = 10 + Math.abs(Math.sin(this.worldTime * 26)) * 5;
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(-19 - bladeW * 0.5, -10, bladeW, 2.5);
      ctx.fillRect(19 - bladeW * 0.5, -10, bladeW, 2.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-19, -8, 2, 7);
      ctx.fillRect(17, -8, 2, 7);

      // Sleek drone pod body
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -5, 32, 13, 6);
      ctx.fill();
      ctx.stroke();

      // Glowing visor eye
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(4, 1.5, 4, 0, Math.PI * 2);
      ctx.fill();

      // Crisp DRONE stencil label below pod
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRONE', 0, 17);

      ctx.restore();
    }
  }

  /**
   * Renders the hovering Tactical Support Drone, laser lock-on beams,
   * spinning rotors, and overhead countdown timer ring.
   */
  public drawSupportDrone(ctx: CanvasRenderingContext2D): void {
    const d = this.supportDrone;
    if (!d.active && !d.leaving) return;

    // Laser beam (intercept = emerald green, Slow-Gun burst = cyan)
    if (d.beamTimer > 0 && d.active) {
      const ratio = d.beamTimer / Math.max(0.01, d.beamMaxTimer);
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.strokeStyle = d.beamColor;
      ctx.lineWidth = d.beamColor === '#34d399' ? 7 * ratio + 2 : 9 * (0.45 + 0.55 * Math.sin(this.worldTime * 48) ** 2);
      ctx.lineCap = 'round';
      ctx.shadowColor = d.beamColor;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(d.x + 12, d.y + 5);
      ctx.lineTo(d.beamX2, d.beamY2);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(d.x + 12, d.y + 5);
      ctx.lineTo(d.beamX2, d.beamY2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(d.x, d.y);

    // Subtle emerald-cyan thruster halo
    const glow = ctx.createRadialGradient(0, 2, 4, 0, 2, 32);
    glow.addColorStop(0, 'rgba(52, 211, 153, 0.35)');
    glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 2, 32, 0, Math.PI * 2);
    ctx.fill();

    // Spinning rotor masts & translucent blur blades
    const bladeLen = 10 + Math.abs(Math.sin(d.rotorAngle)) * 7;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, -1);
    ctx.lineTo(-22, -8);
    ctx.moveTo(14, -1);
    ctx.lineTo(22, -8);
    ctx.stroke();

    ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
    ctx.fillRect(-22 - bladeLen * 0.5, -10.5, bladeLen, 2.8);
    ctx.fillRect(22 - bladeLen * 0.5, -10.5, bladeLen, 2.8);

    // Drone hull
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-18, -6, 36, 15, 7);
    ctx.fill();
    ctx.stroke();

    // Under-slung blaster turret
    ctx.fillStyle = '#334155';
    ctx.fillRect(4, 8, 12, 4.5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(14, 8.8, 3.5, 2.8);

    // Sensor eye
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.arc(8, 1.5, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Compact countdown bar directly above the drone (steady emerald when permanent)
    if (d.active) {
      const pct = d.permanent
        ? 1
        : Math.max(0, Math.min(1, d.timer / CONFIG.DRONE_DURATION));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = d.permanent
        ? 'rgba(110, 231, 183, 0.85)'
        : 'rgba(52, 211, 153, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-18, -22, 36, 5.5, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = !d.permanent && pct < 0.3 ? '#fbbf24' : '#34d399';
      ctx.beginPath();
      ctx.roundRect(-17, -21, 34 * pct, 3.5, 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawFreezeBeams(ctx: CanvasRenderingContext2D): void {
    for (const fb of this.freezeBeams) {
      const ratio = fb.timer / fb.maxTimer;
      ctx.save();
      ctx.globalAlpha = ratio;

      // Wide icy glow beam
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 14 * ratio;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#67e8f9';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(fb.x1, fb.y1);
      ctx.lineTo(fb.x2, fb.y2);
      ctx.stroke();

      // Crisp white-cyan inner laser core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 5 * ratio;
      ctx.beginPath();
      ctx.moveTo(fb.x1, fb.y1);
      ctx.lineTo(fb.x2, fb.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 7;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x + 6, sw.y, Math.max(10, sw.radius - 6), Math.PI * 0.65, Math.PI * 1.35);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSpeedLines(ctx: CanvasRenderingContext2D): void {
    if (this.speedLines.length === 0) return;
    ctx.save();
    for (const line of this.speedLines) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${line.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(line.x, line.y);
      ctx.lineTo(line.x + line.length, line.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawObstacles(ctx: CanvasRenderingContext2D): void {
    for (const obs of this.obstacles) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(
        obs.x + obs.width * 0.5,
        CONFIG.GROUND_Y + 2,
        obs.width * 0.54,
        6,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (obs.kind === 'SLIDE_BARRIER') {
        this.drawSlideBarrier(ctx, obs);
      } else if (obs.kind === 'regular') {
        this.drawCrate(ctx, obs.x, obs.y, obs.width, obs.height, '#f59e0b', false);
      } else {
        const rowH = obs.height / obs.rows;
        const colW = obs.width / obs.cols;
        for (let r = 0; r < obs.rows; r++) {
          const cy = obs.y + r * rowH;
          for (let c = 0; c < obs.cols; c++) {
            const cx = obs.x + c * colW;
            this.drawCrate(ctx, cx, cy, colW, rowH + 1, '#f97316', true);
          }
        }
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(obs.x + 2, obs.y, obs.width - 4, 3);

        const cx = obs.x + obs.width * 0.5;
        const cy = obs.y - 12 + Math.sin(this.worldTime * 8 + obs.id) * 2.5;
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 2);
        ctx.lineTo(cx, cy - 4);
        ctx.lineTo(cx + 7, cy + 2);
        ctx.moveTo(cx - 7, cy + 8);
        ctx.lineTo(cx, cy + 2);
        ctx.lineTo(cx + 7, cy + 8);
        ctx.stroke();
      }
    }
  }

  /**
   * Renders a tall Vector-inspired Overhead Slide Barrier (industrial gantry +
   * yellow/black hazard stripes + glowing downward slide chevrons).
   */
  private drawSlideBarrier(ctx: CanvasRenderingContext2D, obs: Obstacle): void {
    const bottomY = obs.y + obs.height; // CONFIG.GROUND_Y - SLIDE_BARRIER_CLEARANCE

    // Thin background support poles anchored to the rooftop deck
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(obs.x + 6, bottomY, 6, CONFIG.SLIDE_BARRIER_CLEARANCE);
    ctx.fillRect(obs.x + obs.width - 12, bottomY, 6, CONFIG.SLIDE_BARRIER_CLEARANCE);
    ctx.fillStyle = '#334155';
    ctx.fillRect(obs.x + 7, bottomY, 2, CONFIG.SLIDE_BARRIER_CLEARANCE);
    ctx.fillRect(obs.x + obs.width - 11, bottomY, 2, CONFIG.SLIDE_BARRIER_CLEARANCE);

    // Tall overhead industrial housing (visually un-jumpable)
    ctx.fillStyle = '#151c29';
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

    // Subtle steel ribbing / louver lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 2;
    for (let ry = obs.y + 22; ry < bottomY - 26; ry += 28) {
      ctx.beginPath();
      ctx.moveTo(obs.x + 6, ry);
      ctx.lineTo(obs.x + obs.width - 6, ry);
      ctx.stroke();
    }

    // Outer steel frame border
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.strokeRect(obs.x + 1.5, obs.y + 1.5, obs.width - 3, obs.height - 3);

    // Yellow-and-black diagonal hazard stripe beam along lower clearance edge
    const beamH = 22;
    const beamY = bottomY - beamH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(obs.x + 2, beamY, obs.width - 4, beamH);
    ctx.clip();
    ctx.fillStyle = '#111827';
    ctx.fillRect(obs.x + 2, beamY, obs.width - 4, beamH);
    ctx.fillStyle = '#facc15';
    for (let sx = obs.x - beamH; sx < obs.x + obs.width + beamH; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx, beamY + beamH);
      ctx.lineTo(sx + 10, beamY + beamH);
      ctx.lineTo(sx + 10 + beamH * 0.7, beamY);
      ctx.lineTo(sx + beamH * 0.7, beamY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Glowing cyan/amber lower warning rail
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(obs.x, bottomY - 2, obs.width, 3);

    // Crisp low-clearance SLIDE sign plate above hazard bar
    const plateY = beamY - 28;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(obs.x + obs.width * 0.5 - 32, plateY, 64, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '800 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SLIDE', obs.x + obs.width * 0.5, plateY + 10.5);

    // Subtle animated downward arrows (v v) pointing into the low gap
    const bob = Math.sin(this.worldTime * 9 + obs.id) * 2.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    [-16, 16].forEach((offsetX) => {
      const ax = obs.x + obs.width * 0.5 + offsetX;
      const ay = bottomY + 11 + bob;
      ctx.beginPath();
      ctx.moveTo(ax - 6, ay - 3);
      ctx.lineTo(ax, ay + 3);
      ctx.lineTo(ax + 6, ay - 3);
      ctx.stroke();
    });
  }

  private drawCrate(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    accent: string,
    isHeavy: boolean
  ): void {
    ctx.fillStyle = isHeavy ? '#2c2220' : '#263142';
    ctx.fillRect(x, y, w, h);

    const pad = 5;
    ctx.fillStyle = isHeavy ? '#1c191b' : '#1b2433';
    ctx.fillRect(x + pad, y + pad, Math.max(0, w - pad * 2), Math.max(0, h - pad * 2));

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + pad, y + pad, Math.max(0, w - pad * 2), Math.max(0, h - pad * 2));
    ctx.clip();

    ctx.fillStyle = accent;
    const stripeStep = 16;
    for (let sx = x - h; sx < x + w + h; sx += stripeStep) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + 7, y + h);
      ctx.lineTo(sx + 7 + h * 0.55, y);
      ctx.lineTo(sx + h * 0.55, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(11, 16, 25, 0.58)';
    ctx.fillRect(x + pad, y + pad + h * 0.25, w - pad * 2, h * 0.5);
    ctx.restore();

    ctx.strokeStyle = isHeavy ? '#57403a' : '#3d4d63';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);

    ctx.fillStyle = isHeavy ? accent : '#7dd3fc';
    ctx.fillRect(x, y, w, 3);

    ctx.fillStyle = '#94a3b8';
    const rOff = 7;
    ctx.fillRect(x + rOff - 1.5, y + rOff - 1.5, 3, 3);
    ctx.fillRect(x + w - rOff - 1.5, y + rOff - 1.5, 3, 3);
    ctx.fillRect(x + rOff - 1.5, y + h - rOff - 1.5, 3, 3);
    ctx.fillRect(x + w - rOff - 1.5, y + h - rOff - 1.5, 3, 3);
  }

  private drawMissiles(ctx: CanvasRenderingContext2D): void {
    for (const m of this.missiles) {
      if (m.phase === 'warning') {
        const blink = Math.floor(this.worldTime * 16) % 2 === 0;
        const alertX = this.viewWidth - 46;
        const isMid = m.lane === 'mid';

        ctx.save();
        ctx.strokeStyle = blink
          ? isMid
            ? 'rgba(232, 121, 249, 0.45)'
            : 'rgba(239, 68, 68, 0.42)'
          : 'rgba(239, 68, 68, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(0, m.y);
        ctx.lineTo(alertX - 24, m.y);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.fillStyle = blink
          ? isMid
            ? 'rgba(192, 38, 211, 0.92)'
            : 'rgba(220, 38, 38, 0.92)'
          : 'rgba(127, 29, 29, 0.85)';
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(alertX - 20, m.y - 16, 40, 32, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = blink ? (isMid ? '#e879f9' : '#ef4444') : '#991b1b';
        ctx.beginPath();
        ctx.moveTo(alertX - 22, m.y - 7);
        ctx.lineTo(alertX - 33, m.y);
        ctx.lineTo(alertX - 22, m.y + 7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 18px "Outfit", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', alertX, m.y + 1);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(m.x, m.y);
        const flameLen = 16 + (Math.sin(this.worldTime * 42 + m.id) * 0.5 + 0.5) * 14;
        ctx.fillStyle = m.lane === 'mid' ? '#e879f9' : '#fb923c';
        ctx.beginPath();
        ctx.moveTo(m.width - 2, -6);
        ctx.lineTo(m.width + flameLen, 0);
        ctx.lineTo(m.width - 2, 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(m.width - 2, -3);
        ctx.lineTo(m.width + flameLen * 0.55, 0);
        ctx.lineTo(m.width - 2, 3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = m.lane === 'mid' ? '#a21caf' : '#dc2626';
        ctx.beginPath();
        ctx.moveTo(m.width - 14, -7);
        ctx.lineTo(m.width, -14);
        ctx.lineTo(m.width - 2, -7);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(m.width - 14, 7);
        ctx.lineTo(m.width, 14);
        ctx.lineTo(m.width - 2, 7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(12, -8, m.width - 14, 16, 3);
        ctx.fill();

        ctx.fillStyle = m.lane === 'mid' ? '#d946ef' : '#ef4444';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(15, -8);
        ctx.lineTo(15, 8);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(26, -8, 6, 16);
        ctx.restore();
      }
    }
  }

  private drawThrownHazards(ctx: CanvasRenderingContext2D): void {
    for (const th of this.thrownHazards) {
      ctx.save();
      ctx.translate(th.x, th.y);
      ctx.rotate(th.rotation);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, th.radius + 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI * 2) / 6;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(-4, -th.radius + 2);
        ctx.lineTo(0, -th.radius - 7);
        ctx.lineTo(4, -th.radius + 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, th.radius - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = Math.floor(this.worldTime * 18) % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(-2, -3, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D): void {
    for (const img of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.55;
      drawParkourStickman(ctx, {
        x: img.x,
        y: img.y,
        width: img.width,
        height: img.height,
        pose: img.pose,
        animState: img.animState,
        scaleX: img.scaleX,
        scaleY: img.scaleY,
        role: img.role,
        worldTime: this.worldTime,
        dashing: this.isDashing,
        silhouetteOnly: true,
      });
      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const overPit = this.getPitUnder(p.x + p.width * 0.5);
    if (!overPit) {
      const heightAboveGround = Math.max(0, CONFIG.GROUND_Y - (p.y + p.height));
      const shadowScale = Math.max(0.32, 1 - heightAboveGround / 280);
      ctx.fillStyle = this.isDashing
        ? 'rgba(56, 189, 248, 0.38)'
        : 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(
        p.x + p.width * 0.5,
        CONFIG.GROUND_Y + 2,
        (p.slideTimer > 0 ? 28 : 21) * shadowScale,
        5.5 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    if (
      this.invincibleTimer > 0 &&
      this.state === 'PLAYING' &&
      Math.floor(this.invincibleTimer * 16) % 2 === 0
    ) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      this.drawPlayerTransformed(ctx);
      ctx.restore();
      return;
    }

    if (this.isDashing) {
      ctx.save();
      const cx = p.x + p.width * 0.56;
      const cy = p.y + p.height * 0.48;
      const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
      aura.addColorStop(0, 'rgba(224, 242, 254, 0.52)');
      aura.addColorStop(0.45, 'rgba(56, 189, 248, 0.34)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.fill();

      // Intense Aero-Sprint impact shock-ring around shoulder
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx + 10, cy, 35, -Math.PI * 0.46, Math.PI * 0.46);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx + 2, cy, 43, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    this.drawPlayerTransformed(ctx);
  }

  private drawPlayerTransformed(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const isVictoryPose =
      this.state === 'CATCHING' ||
      this.state === 'STAGE_COMPLETE' ||
      this.state === 'VICTORY';

    const lockOnActive =
      (this.state === 'BOSS_FIGHT' || this.state === 'BOSS_INTRO') &&
      this.boss.active &&
      !this.bossDefeated;
    const gunPivot = lockOnActive ? this.getPlayerGunPivot() : null;
    const aimAngle =
      gunPivot !== null ? this.getBossAimAngle(gunPivot) : undefined;

    drawParkourStickman(ctx, {
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      pose: p.pose,
      animState: isVictoryPose ? ANIM_STATES.TACKLE : p.animState,
      scaleX: p.scaleX,
      scaleY: p.scaleY,
      role: 'hero',
      ribbon: p.ribbon,
      worldTime: this.worldTime,
      dashing: this.isDashing,
      caught: false,
      gummed: p.gumTimer > 0,
      aimAngle,
    });

    // Equipped glowing cyan energy rifle dynamically angled toward The Master's core
    if (lockOnActive && gunPivot && aimAngle !== undefined) {
      const recoilOffset = this.playerGunRecoil * 5.5;
      const isSpinning =
        p.animState === ANIM_STATES.FLIP || p.animState === ANIM_STATES.ROLL;
      const armReach = isSpinning ? 10 : 18;

      ctx.save();
      ctx.translate(gunPivot.x, gunPivot.y);
      ctx.rotate(aimAngle);

      // Rifle body anchored near Hero's extended aiming hand (subtle kickback on each shot)
      const rx = armReach - recoilOffset;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.roundRect(rx - 7, -4, 27, 7.2, 2.2);
      ctx.fill();
      ctx.stroke();

      // Glowing cyan barrel core
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(rx + 6, -2.1, 14, 3);
      // Barrel tip fin
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(rx + 18, -3.2, 4, 5.2);

      // Crisp muzzle flash star burst
      if (this.playerMuzzleFlashTimer > 0) {
        const flashR = 8.5 + (this.playerMuzzleFlashTimer / 0.07) * 5;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(rx + 22 + flashR * 1.3, -0.4);
        ctx.lineTo(rx + 22 + flashR * 0.25, -0.4 - flashR * 0.35);
        ctx.lineTo(rx + 22, -0.4 - flashR * 0.85);
        ctx.lineTo(rx + 22 - flashR * 0.2, -0.4 - flashR * 0.25);
        ctx.lineTo(rx + 22, -0.4 + flashR * 0.85);
        ctx.lineTo(rx + 22 + flashR * 0.25, -0.4 + flashR * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }
  }

  private drawBandit(ctx: CanvasRenderingContext2D): void {
    const b = this.bandit;
    if (!this.getPitUnder(b.x + b.width * 0.5)) {
      const heightAboveGround = Math.max(0, CONFIG.GROUND_Y - (b.y + b.height));
      const shadowScale = Math.max(0.32, 1 - heightAboveGround / 280);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(
        b.x + b.width * 0.5,
        CONFIG.GROUND_Y + 2,
        21 * shadowScale,
        5.5 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Expanding orange warning ring during Pushback telegraph (0.6s)
    if (b.pushbackTelegraph > 0 && !b.caught) {
      const progress = 1 - b.pushbackTelegraph / CONFIG.PUSHBACK_TELEGRAPH_TIME;
      const rcx = b.x + b.width * 0.5;
      const rcy = b.y + b.height * 0.5;
      ctx.save();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(rcx, rcy, 22 + progress * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Cyan strike targeting reticle when in range & Dash is ready
    if (
      this.state === 'PLAYING' &&
      this.isInStrikeRange() &&
      this.dashEnergy >= 100 &&
      b.pushbackTelegraph <= 0
    ) {
      const pulse = 1 + Math.sin(this.worldTime * 11) * 0.08;
      const rcx = b.x + b.width * 0.5;
      const rcy = b.y + b.height * 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(rcx, rcy, 38 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const isFrozen = b.slowTimer > 0;
    const isChargingPush = b.pushbackTelegraph > 0 && !b.caught;
    const throwingBack = (b.throwAnimTimer > 0 || isChargingPush) && !b.caught;

    drawParkourStickman(ctx, {
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      pose: b.pose,
      animState: b.animState,
      scaleX: b.scaleX,
      scaleY: b.scaleY,
      role: 'bandit',
      ribbon: b.ribbon,
      worldTime: this.worldTime,
      frozen: isFrozen,
      chargingPush: isChargingPush,
      throwingBack,
      caught: b.caught,
      tumbleAngle: b.tumbleAngle,
    });

    if (b.caught) {
      const starCx = b.x + b.width * 0.72;
      const starCy = b.y + b.height - 34;
      for (let i = 0; i < 3; i++) {
        const angle = this.worldTime * 6 + (i * Math.PI * 2) / 3;
        const sx = starCx + Math.cos(angle) * 16;
        const sy = starCy + Math.sin(angle) * 6;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Renders contextual in-world callouts: Stuck in Gum, Push Incoming, Dash to Tackle! */
  private drawStatusPrompts(ctx: CanvasRenderingContext2D): void {
    if (this.state !== 'PLAYING') return;

    // 1. Player "STUCK IN GUM!" flashing badge
    if (this.player.gumTimer > 0 && !this.isDashing) {
      const blink = Math.floor(this.worldTime * 10) % 2 === 0;
      const px = this.player.x + this.player.width * 0.5;
      const py = this.player.y - 26;
      ctx.save();
      ctx.font = '800 12px "Outfit", system-ui, sans-serif';
      const label = 'STUCK IN GUM!';
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = blink ? '#d946ef' : 'rgba(134, 25, 143, 0.9)';
      ctx.strokeStyle = '#fdf4ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px - tw * 0.5, py - 11, tw, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, py + 0.5);
      ctx.restore();
    }

    // 2. Bandit Pushback telegraph warning ("PUSH INCOMING!")
    if (this.bandit.pushbackTelegraph > 0) {
      const b = this.bandit;
      const px = b.x + b.width * 0.5;
      const py = b.y - 42;
      ctx.save();
      ctx.font = '800 13px "Outfit", system-ui, sans-serif';
      const label = 'PUSH INCOMING!';
      const tw = ctx.measureText(label).width + 20;
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.roundRect(px - tw * 0.5, py - 12, tw, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, py + 0.5);
      ctx.restore();
      return;
    }

    // 3. Bandit "DASH TO TACKLE!" prompt in strike range
    if (!this.isInStrikeRange()) return;
    const b = this.bandit;
    const bob = Math.sin(this.worldTime * 9) * 3.5;
    const px = b.x + b.width * 0.5;
    const py = b.y - 36 + bob;
    const dashReady = this.dashEnergy >= 100 || this.isDashing;

    ctx.save();
    const label = dashReady ? 'DASH TO TACKLE!' : 'CHARGE DASH TO TACKLE';
    ctx.font = '800 14px "Outfit", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const boxW = textW + 24;
    const boxH = 26;

    ctx.fillStyle = dashReady
      ? 'rgba(14, 165, 233, 0.92)'
      : 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = dashReady ? '#e0f2fe' : '#64748b';
    ctx.lineWidth = 1.5;
    if (dashReady) {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
    }

    ctx.beginPath();
    ctx.roundRect(px - boxW * 0.5, py - boxH * 0.5, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(px - 6, py + boxH * 0.5);
    ctx.lineTo(px + 6, py + boxH * 0.5);
    ctx.lineTo(px, py + boxH * 0.5 + 7);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dashReady ? '#082f49' : '#e2e8f0';
    ctx.fillText(label, px, py + 0.5);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      const ratio = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.alpha * ratio);

      if (pt.shape === 'ring') {
        const radius = pt.size * (1.8 - ratio * 0.9);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3 * ratio;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, radius * 1.4, radius * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.shape === 'coin') {
        ctx.translate(pt.x, pt.y);
        ctx.scale(Math.cos(pt.rotation) * 0.65 + 0.35, 1);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pt.shape === 'spark') {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation);
        ctx.fillRect(-pt.size, -pt.size * 0.35, pt.size * 2, pt.size * 0.7);
      } else {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation);
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      const ratio = ft.life / ft.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.font = `700 ${Math.round(20 * ft.scale)}px "Outfit", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0b1019';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Particle Spawners & Helpers
  // ---------------------------------------------------------------------------

  private spawnDustBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 6,
        vx: -80 - Math.random() * 140 + (Math.random() - 0.5) * 100,
        vy: -40 - Math.random() * 110,
        size: 3.5 + Math.random() * 4.5,
        color,
        alpha: 0.85,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 8,
        gravityScale: 0.25,
        shape: 'rect',
      });
    }
  }

  private spawnDoubleJumpRing(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: -60,
      vy: 15,
      size: 20,
      color: '#38bdf8',
      alpha: 0.9,
      life: 0.34,
      maxLife: 0.34,
      rotation: 0,
      vRot: 0,
      gravityScale: 0,
      shape: 'ring',
    });
    this.spawnDustBurst(x, y, 10, '#7dd3fc');
  }

  private spawnSmashDebris(obs: Obstacle): void {
    const cx = obs.x + obs.width * 0.5;
    const cy = obs.y + obs.height * 0.5;
    const palette =
      obs.kind === 'pile'
        ? ['#f97316', '#fb923c', '#334155', '#e0f2fe', '#38bdf8']
        : ['#f59e0b', '#fbbf24', '#334155', '#e0f2fe', '#38bdf8'];

    const count = obs.kind === 'pile' ? 30 : 22;
    for (let i = 0; i < count; i++) {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const isSpark = i % 3 === 0;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * obs.width * 0.8,
        y: cy + (Math.random() - 0.5) * obs.height * 0.8,
        vx: 220 + Math.random() * 520,
        vy: -420 + Math.random() * 340,
        size: isSpark ? 8 + Math.random() * 8 : 7 + Math.random() * 11,
        color,
        alpha: 1,
        life: 0.45 + Math.random() * 0.42,
        maxLife: 0.87,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 18,
        gravityScale: isSpark ? 0.35 : 0.78,
        shape: isSpark ? 'spark' : 'rect',
      });
    }
  }

  private spawnExplosion(x: number, y: number, primary: string, secondary: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 24,
      color: primary,
      alpha: 0.9,
      life: 0.32,
      maxLife: 0.32,
      rotation: 0,
      vRot: 0,
      gravityScale: 0,
      shape: 'ring',
    });

    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 140 + Math.random() * 300;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 6 + Math.random() * 7,
        color: i % 2 === 0 ? primary : secondary,
        alpha: 1,
        life: 0.32 + Math.random() * 0.25,
        maxLife: 0.57,
        rotation: angle,
        vRot: (Math.random() - 0.5) * 12,
        gravityScale: 0.25,
        shape: 'spark',
      });
    }
  }

  private spawnHitSparks(x: number, y: number): void {
    const palette = ['#ef4444', '#f87171', '#fbbf24', '#fef2f2'];
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 90,
        size: 5 + Math.random() * 6,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        rotation: angle,
        vRot: (Math.random() - 0.5) * 12,
        gravityScale: 0.45,
        shape: 'spark',
      });
    }
  }

  private spawnVictoryBurst(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 36,
      color: '#38bdf8',
      alpha: 0.95,
      life: 0.48,
      maxLife: 0.48,
      rotation: 0,
      vRot: 0,
      gravityScale: 0,
      shape: 'ring',
    });

    for (let i = 0; i < 20; i++) {
      const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 180 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 80,
        size: 6 + Math.random() * 3,
        color: '#facc15',
        alpha: 1,
        life: 1.0 + Math.random() * 0.5,
        maxLife: 1.5,
        rotation: Math.random() * Math.PI * 2,
        vRot: 8 + Math.random() * 10,
        gravityScale: 0.65,
        shape: 'coin',
      });
    }

    const palette = ['#38bdf8', '#e0f2fe', '#ef4444', '#fde047'];
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 140 + Math.random() * 320;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 100,
        size: 6 + Math.random() * 7,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        rotation: angle,
        vRot: (Math.random() - 0.5) * 14,
        gravityScale: 0.45,
        shape: 'spark',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += CONFIG.GRAVITY * pt.gravityScale * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rotation += pt.vRot * dt;

      if (
        (pt.shape === 'rect' || pt.shape === 'coin') &&
        !this.getPitUnder(pt.x) &&
        pt.y > CONFIG.GROUND_Y - pt.size * 0.5
      ) {
        pt.y = CONFIG.GROUND_Y - pt.size * 0.5;
        pt.vy *= -0.42;
        pt.vx *= 0.78;
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateAfterimages(dt: number): void {
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const img = this.afterimages[i];
      img.x -= this.speed * 0.42 * dt;
      img.alpha -= dt * 3.1;
      if (img.alpha <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
  }

  private getPitUnder(centerX: number): Pit | null {
    for (const pit of this.pits) {
      if (centerX > pit.x + 12 && centerX < pit.x + pit.width - 12) {
        return pit;
      }
    }
    return null;
  }

  private isAreaNearPit(centerX: number, margin: number): boolean {
    for (const pit of this.pits) {
      if (centerX > pit.x - margin && centerX < pit.x + pit.width + margin) {
        return true;
      }
    }
    return false;
  }

  private isAreaNearSlideBarrier(centerX: number, margin: number): boolean {
    for (const obs of this.obstacles) {
      if (
        obs.kind === 'SLIDE_BARRIER' &&
        centerX > obs.x - margin &&
        centerX < obs.x + obs.width + margin
      ) {
        return true;
      }
    }
    return false;
  }

  private isPlayerUnderSlideBarrier(): boolean {
    const p = this.player;
    for (const obs of this.obstacles) {
      if (
        obs.kind === 'SLIDE_BARRIER' &&
        p.x + p.width - 6 > obs.x &&
        p.x + 6 < obs.x + obs.width
      ) {
        return true;
      }
    }
    return false;
  }

  private createInitialDrone(): SupportDrone {
    return {
      active: false,
      permanent: false,
      timer: 0,
      fireCooldown: 0.4,
      interceptCooldown: 0,
      burstTimer: 0,
      x: 120,
      y: 260,
      rotorAngle: 0,
      leaving: false,
      beamTimer: 0,
      beamMaxTimer: 0.5,
      beamColor: '#38bdf8',
      beamX2: 0,
      beamY2: 0,
    };
  }

  private createInitialBoss(): MasterBoss {
    return {
      active: false,
      hp: CONFIG.BOSS_MAX_HP,
      maxHp: CONFIG.BOSS_MAX_HP,
      x: 920,
      y: -180,
      targetY: 220,
      width: CONFIG.BOSS_WIDTH,
      height: CONFIG.BOSS_HEIGHT,
      hitFlashTimer: 0,
      attackCooldown: 1.4,
      telegraphTimer: 0,
      pendingAttack: 'none',
      attackCycle: 0,
      hoverPhase: 0,
      explosionTimer: 0,
      explosionBurstCooldown: 0,
    };
  }

  private triggerShake(duration: number, magnitude: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }

  private createInitialPlayer(): Player {
    const height = 66;
    const x = 160;
    const y = CONFIG.GROUND_Y - height;
    return {
      x,
      y,
      prevY: y,
      width: 40,
      height,
      vy: 0,
      jumpsRemaining: CONFIG.MAX_JUMPS,
      onGround: true,
      onObstacle: false,
      runCycle: 0,
      scaleX: 1,
      scaleY: 1,
      gumTimer: 0,
      animState: ANIM_STATES.RUN,
      pose: createNeutralPose(),
      ribbon: createRibbon(6, x + 16, y + 10),
      vaultTimer: 0,
      flipTimer: 0,
      rollTimer: 0,
      slideTimer: 0,
      hitAnimTimer: 0,
      queuedSlideAfterFastFall: false,
      usedDoubleJumpInAir: false,
      peakFallVy: 0,
      stuntCalloutCooldown: 0,
      footstepDustTimer: 0.1,
      vaultBoostTimer: 0,
    };
  }

  private createInitialBandit(): Bandit {
    const height = 66;
    const x = 680;
    const y = CONFIG.GROUND_Y - height;
    return {
      x,
      y,
      prevY: y,
      width: 40,
      height,
      vy: 0,
      jumpsRemaining: CONFIG.MAX_JUMPS,
      onGround: true,
      runCycle: 1.2,
      scaleX: 1,
      scaleY: 1,
      caught: false,
      tumbleAngle: 0,
      throwAnimTimer: 0,
      slowTimer: 0,
      pushbackTelegraph: 0,
      pushbackCooldown: 2.0,
      staggerTimer: 0,
      animState: ANIM_STATES.RUN,
      pose: createNeutralPose(),
      ribbon: createRibbon(6, x + 16, y + 10),
      vaultTimer: 0,
      flipTimer: 0,
      rollTimer: 0,
      slideTimer: 0,
      peakFallVy: 0,
      footstepDustTimer: 0.1,
    };
  }

  private positionCharactersForStart(): void {
    this.player.x = this.computePlayerBaseX();
    this.bandit.x = Math.min(
      this.viewWidth - 130,
      this.player.x + Math.max(300, this.viewWidth * 0.5)
    );
  }

  private computePlayerBaseX(): number {
    return Math.min(200, Math.max(68, this.viewWidth * 0.16));
  }

  private computeBanditTargetX(): number {
    const cfg = this.getStageCfg();
    const minBanditX = this.computePlayerBaseX() + 148;
    const maxBanditX = Math.max(minBanditX + 80, this.viewWidth - 115);
    const t = Math.max(
      0,
      Math.min(
        1,
        (this.banditGapMeters - CONFIG.MIN_HOLD_GAP) /
          (cfg.maxBanditGap - CONFIG.MIN_HOLD_GAP)
      )
    );
    return minBanditX + (maxBanditX - minBanditX) * t;
  }

  private isInStrikeRange(): boolean {
    return this.banditGapMeters <= CONFIG.STRIKE_RANGE_METERS;
  }

  private getChaseProgress(): number {
    const cfg = this.getStageCfg();
    return Math.max(
      0,
      Math.min(
        1,
        1 -
          Math.max(0, this.banditGapMeters - CONFIG.MIN_HOLD_GAP) /
            (cfg.initialBanditGap - CONFIG.MIN_HOLD_GAP)
      )
    );
  }

  /**
   * Fixed, stable, forgiving collision hitbox.
   * ONLY shrinks vertically during an active SLIDE (bottom stays anchored to feet).
   */
  private getPlayerHitbox(): Rect {
    const p = this.player;
    if (p.slideTimer > 0) {
      return {
        x: p.x + 6,
        y: p.y + p.height - CONFIG.SLIDE_HITBOX_HEIGHT,
        w: p.width - 8,
        h: CONFIG.SLIDE_HITBOX_HEIGHT,
      };
    }
    return {
      x: p.x + 6,
      y: p.y + 6,
      w: p.width - 12,
      h: p.height - 6,
    };
  }

  private rectsOverlap(a: Rect, b: Rect): boolean {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  private getTotalScore(): number {
    return Math.floor(this.totalDistanceMeters) + this.totalBonusPoints;
  }

  private emitHud(force: boolean = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 55) {
      return;
    }
    this.lastHudEmitMs = now;

    const cfg = this.getStageCfg();
    const totalScore = this.getTotalScore();
    const dashPercent = Math.min(100, Math.max(0, this.dashEnergy));

    this.onHudUpdate({
      state: this.state,
      stage: cfg.stage,
      totalStages: STAGE_CONFIG.length,
      stageName: cfg.title,
      bannerVisible: this.state === 'PLAYING' && this.bannerTimer > 0,
      bannerTitle: cfg.bannerTitle,
      bannerSubtitle: cfg.bannerSubtitle,
      health: this.health,
      maxHealth: CONFIG.MAX_HEALTH,
      distance: Math.floor(this.totalDistanceMeters),
      stageDistance: Math.floor(this.stageDistanceMeters),
      score: totalScore,
      stageScore: Math.max(0, totalScore - this.stageStartScore),
      bestScore: Math.max(this.bestScore, totalScore),
      isNewBest: this.isNewBest,
      dashPercent,
      dashReady: dashPercent >= 100 && !this.isDashing,
      isDashing: this.isDashing,
      jumpsRemaining: this.player.jumpsRemaining,
      smashedCount: this.totalSmashedCount,
      stageSmashedCount: this.stageSmashedCount,
      tacklesDone: this.tacklesDone,
      tacklesRequired: cfg.tacklesRequired,
      banditGapMeters: Math.max(0, Math.round(this.banditGapMeters)),
      chaseProgress: this.getChaseProgress(),
      inStrikeRange: this.isInStrikeRange(),
      isSlowed: this.slowdownTimer > 0,
      isGummed: this.player.gumTimer > 0,
      isSliding: this.player.slideTimer > 0,
      banditFrozen: this.bandit.slowTimer > 0,
      droneActive: this.supportDrone.active,
      dronePermanent: this.supportDrone.permanent,
      droneTimer: this.supportDrone.active
        ? this.supportDrone.permanent
          ? CONFIG.DRONE_DURATION
          : Math.max(0, Number(this.supportDrone.timer.toFixed(1)))
        : 0,
      checkpointsTotal: this.checkpointTargets.length,
      checkpointsReached: this.checkpointGates.filter((g) => g.activated).length,
      checkpointPositions: this.checkpointTargets,
      pitBannerVisible: this.pitBannerTimer > 0,
      inBossPhase:
        this.state === 'BOSS_INTRO' ||
        this.state === 'BOSS_FIGHT' ||
        this.state === 'BOSS_DEFEATED' ||
        (this.state === 'VICTORY' && this.bossDefeated),
      bossHp: Math.max(0, Math.ceil(this.boss.hp)),
      bossMaxHp: this.boss.maxHp,
      bossDefeated: this.bossDefeated,
      muted: this.audio.isMuted(),
    });
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    const rawW = parent?.clientWidth || window.innerWidth;
    const rawH = parent?.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextCssWidth = Math.max(320, rawW);
    const nextCssHeight = Math.max(320, rawH);
    const nextPixelWidth = Math.floor(nextCssWidth * dpr);
    const nextPixelHeight = Math.floor(nextCssHeight * dpr);

    // Only update canvas display scaling and backing store; never reset match state
    this.cssWidth = nextCssWidth;
    this.cssHeight = nextCssHeight;

    if (
      this.canvas.width !== nextPixelWidth ||
      this.canvas.height !== nextPixelHeight
    ) {
      this.canvas.width = nextPixelWidth;
      this.canvas.height = nextPixelHeight;
    }

    const styleW = `${this.cssWidth}px`;
    const styleH = `${this.cssHeight}px`;
    if (this.canvas.style.width !== styleW) {
      this.canvas.style.width = styleW;
    }
    if (this.canvas.style.height !== styleH) {
      this.canvas.style.height = styleH;
    }

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.viewScale = Math.max(
      0.1,
      Math.min(
        this.cssHeight / CONFIG.WORLD_HEIGHT,
        this.cssWidth / CONFIG.MIN_VIEW_WIDTH
      )
    );
    this.viewWidth = this.cssWidth / this.viewScale;

    const isShortLandscape =
      this.cssHeight <= 520 && this.cssWidth > this.cssHeight;
    const desiredGroundScreenY = this.cssHeight * (isShortLandscape ? 0.75 : 0.78);
    this.groundScreenOffsetY = desiredGroundScreenY - CONFIG.GROUND_Y * this.viewScale;
  }

  private generateScenery(): void {
    this.stars = [];
    for (let i = 0; i < 65; i++) {
      this.stars.push({
        x: Math.random(),
        y: 120 + Math.random() * 440,
        size: Math.random() < 0.3 ? 2.5 : 1.5,
        twinkleOffset: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.65,
      });
    }

    this.farSkyline = [];
    let fx = 0;
    while (fx < 1400) {
      const w = 54 + Math.floor(Math.random() * 78);
      const h = 100 + Math.floor(Math.random() * 195);
      this.farSkyline.push({ x: fx, w, h, windows: [] });
      fx += w + 8 + Math.floor(Math.random() * 24);
    }

    this.midSkyline = [];
    let mx = 0;
    while (mx < 1360) {
      const w = 68 + Math.floor(Math.random() * 88);
      const h = 70 + Math.floor(Math.random() * 145);
      const windows: Building['windows'] = [];
      for (let wy = 18; wy < h - 22; wy += 20) {
        for (let wx = 12; wx < w - 16; wx += 16) {
          windows.push({ ox: wx, oy: wy, lit: Math.random() < 0.24 });
        }
      }
      this.midSkyline.push({ x: mx, w, h, windows });
      mx += w + 24 + Math.floor(Math.random() * 48);
    }
  }

  private loadBestScore(): number {
    try {
      const raw = window.localStorage.getItem(CONFIG.BEST_SCORE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(value: number): void {
    try {
      window.localStorage.setItem(CONFIG.BEST_SCORE_KEY, String(Math.floor(value)));
    } catch {
      // Ignore storage errors
    }
  }
}
