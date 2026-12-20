/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Flag,
  Home,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BanditChaseEngine } from './game/engine';
import { CONFIG, HudSnapshot, STAGE_CONFIG } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  state: 'START',
  stage: 1,
  totalStages: STAGE_CONFIG.length,
  stageName: STAGE_CONFIG[0].title,
  bannerVisible: false,
  bannerTitle: STAGE_CONFIG[0].bannerTitle,
  bannerSubtitle: STAGE_CONFIG[0].bannerSubtitle,
  health: CONFIG.MAX_HEALTH,
  maxHealth: CONFIG.MAX_HEALTH,
  distance: 0,
  stageDistance: 0,
  score: 0,
  stageScore: 0,
  bestScore: 0,
  isNewBest: false,
  dashPercent: 0,
  dashReady: false,
  isDashing: false,
  jumpsRemaining: CONFIG.MAX_JUMPS,
  smashedCount: 0,
  stageSmashedCount: 0,
  tacklesDone: 0,
  tacklesRequired: STAGE_CONFIG[0].tacklesRequired,
  banditGapMeters: STAGE_CONFIG[0].initialBanditGap,
  chaseProgress: 0,
  inStrikeRange: false,
  isSlowed: false,
  isGummed: false,
  isSliding: false,
  banditFrozen: false,
  droneActive: false,
  dronePermanent: false,
  droneTimer: 0,
  checkpointsTotal: 2,
  checkpointsReached: 0,
  checkpointPositions: [0.33, 0.66],
  pitBannerVisible: false,
  inBossPhase: false,
  bossHp: CONFIG.BOSS_MAX_HP,
  bossMaxHp: CONFIG.BOSS_MAX_HP,
  bossDefeated: false,
  muted: false,
};

interface GameRuntimeRef {
  engine: BanditChaseEngine | null;
  selectedStage: number;
  lastHud: HudSnapshot;
}

function isSameHud(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.state === b.state &&
    a.stage === b.stage &&
    a.bannerVisible === b.bannerVisible &&
    a.health === b.health &&
    a.distance === b.distance &&
    a.stageDistance === b.stageDistance &&
    a.score === b.score &&
    a.stageScore === b.stageScore &&
    a.bestScore === b.bestScore &&
    a.isNewBest === b.isNewBest &&
    Math.floor(a.dashPercent) === Math.floor(b.dashPercent) &&
    a.dashReady === b.dashReady &&
    a.isDashing === b.isDashing &&
    a.jumpsRemaining === b.jumpsRemaining &&
    a.smashedCount === b.smashedCount &&
    a.stageSmashedCount === b.stageSmashedCount &&
    a.tacklesDone === b.tacklesDone &&
    a.banditGapMeters === b.banditGapMeters &&
    Math.round(a.chaseProgress * 100) === Math.round(b.chaseProgress * 100) &&
    a.inStrikeRange === b.inStrikeRange &&
    a.isSlowed === b.isSlowed &&
    a.isGummed === b.isGummed &&
    a.isSliding === b.isSliding &&
    a.banditFrozen === b.banditFrozen &&
    a.droneActive === b.droneActive &&
    a.dronePermanent === b.dronePermanent &&
    a.droneTimer === b.droneTimer &&
    a.checkpointsTotal === b.checkpointsTotal &&
    a.checkpointsReached === b.checkpointsReached &&
    a.checkpointPositions.length === b.checkpointPositions.length &&
    a.pitBannerVisible === b.pitBannerVisible &&
    a.inBossPhase === b.inBossPhase &&
    a.bossHp === b.bossHp &&
    a.bossMaxHp === b.bossMaxHp &&
    a.bossDefeated === b.bossDefeated &&
    a.muted === b.muted
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Single ref isolating the engine and all mutable match state (player, bandit,
  // obstacles, projectiles, drone, timers, score, stage) from React re-renders.
  const gameStateRef = useRef<GameRuntimeRef>({
    engine: null,
    selectedStage: 1,
    lastHud: INITIAL_HUD,
  });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedStage, setSelectedStage] = useState<number>(1);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < window.innerHeight && window.innerWidth <= 900;
  });
  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);

  const requestLandscapeLock = () => {
    if (typeof window === 'undefined') return;
    try {
      const rootEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const docEl = document as Document & {
        fullscreenElement?: Element | null;
        webkitFullscreenElement?: Element | null;
      };
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: 'landscape') => Promise<void>;
      };

      const isAlreadyFs = Boolean(
        docEl.fullscreenElement || docEl.webkitFullscreenElement
      );
      const tryLock = () => {
        if (orientation && typeof orientation.lock === 'function') {
          orientation.lock('landscape').catch(() => {});
        }
      };

      if (!isAlreadyFs && typeof rootEl.requestFullscreen === 'function') {
        rootEl
          .requestFullscreen()
          .then(tryLock)
          .catch(tryLock);
      } else if (
        !isAlreadyFs &&
        typeof rootEl.webkitRequestFullscreen === 'function'
      ) {
        Promise.resolve(rootEl.webkitRequestFullscreen())
          .then(tryLock)
          .catch(tryLock);
      } else {
        tryLock();
      }
    } catch {
      // Orientation lock/fullscreen is unsupported on some mobile browsers (e.g. iOS Safari / iframes)
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const runtime = gameStateRef.current;
    const engine = new BanditChaseEngine(canvas, (snapshot) => {
      if (isSameHud(runtime.lastHud, snapshot)) {
        return;
      }
      runtime.lastHud = snapshot;
      setHud(snapshot);
    });

    runtime.engine = engine;
    engine.start();

    return () => {
      engine.destroy();
      runtime.engine = null;
    };
  }, []);

  useEffect(() => {
    const updateOrientation = () => {
      const portrait =
        window.innerWidth < window.innerHeight && window.innerWidth <= 900;
      setIsPortraitMobile(portrait);
      if (!portrait) {
        setPortraitDismissed(false);
      } else {
        const isTouchPhone = window.matchMedia('(pointer: coarse)').matches;
        const activeState = gameStateRef.current.lastHud.state;
        if (
          isTouchPhone &&
          (activeState === 'PLAYING' || activeState === 'BOSS_FIGHT')
        ) {
          gameStateRef.current.engine?.pauseGame();
        }
      }
    };

    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  const handleSelectStage = (
    e: React.MouseEvent<HTMLButtonElement>,
    stageNum: number
  ) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.selectedStage = stageNum;
    setSelectedStage(stageNum);
    gameStateRef.current.engine?.previewStage(stageNum);
  };

  const handleStart = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    if (window.matchMedia('(pointer: coarse)').matches) {
      requestLandscapeLock();
    }
    gameStateRef.current.engine?.startFromStage(
      gameStateRef.current.selectedStage
    );
  };

  const handleNextStage = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.startNextStage();
  };

  const handlePlayAgain = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.selectedStage = 1;
    setSelectedStage(1);
    gameStateRef.current.engine?.startFromStage(1);
  };

  const handleMuteToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.toggleMute();
  };

  const handleJumpPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.handleInput('JUMP');
  };

  const handleDashPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.handleInput('DASH');
  };

  const handleSlidePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.handleInput('SLIDE');
  };

  const preventMouseFocus = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  const handlePauseToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.togglePause();
  };

  const handleResume = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.resumeGame();
  };

  const handleRestartStage = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.restartStage();
  };

  const handleMainMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    const currentStage = gameStateRef.current.lastHud.stage;
    gameStateRef.current.selectedStage = currentStage;
    setSelectedStage(currentStage);
    gameStateRef.current.engine?.returnToMenu();
  };

  const handleShootPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLButtonElement).blur();
    gameStateRef.current.engine?.setShootHeld(true);
  };

  const handleShootPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    gameStateRef.current.engine?.setShootHeld(false);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (gameStateRef.current.lastHud.state !== 'BOSS_FIGHT') return;
    gameStateRef.current.engine?.setShootHeld(true);
  };

  const handleCanvasPointerUp = () => {
    gameStateRef.current.engine?.setShootHeld(false);
  };

  const handleTryLandscape = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    requestLandscapeLock();
  };

  const handleDismissPortrait = (e: React.MouseEvent<HTMLButtonElement>) => {
    (e.currentTarget as HTMLButtonElement).blur();
    setPortraitDismissed(true);
  };

  const isStart = hud.state === 'START';
  const isPlaying = hud.state === 'PLAYING';
  const isPaused = hud.state === 'PAUSED';
  const isBossIntro = hud.state === 'BOSS_INTRO';
  const isBossFight = hud.state === 'BOSS_FIGHT';
  const isBossDefeated = hud.state === 'BOSS_DEFEATED';
  const isStageComplete = hud.state === 'STAGE_COMPLETE';
  const isVictory = hud.state === 'VICTORY';
  const isGameOver = hud.state === 'GAME_OVER';
  const showDashTackle = hud.inStrikeRange && (hud.dashReady || hud.isDashing);
  const selectedCfg = STAGE_CONFIG[selectedStage - 1];
  const bossHpRatio = Math.max(0, Math.min(1, hud.bossHp / Math.max(1, hud.bossMaxHp)));
  const showRotateOverlay = isPortraitMobile && !portraitDismissed;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0b1019] font-sans text-slate-100 select-none touch-none">
      {/* Live Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className={`block h-full w-full touch-none ${isBossFight ? 'cursor-crosshair' : ''}`}
        aria-label="Bandit Chase game canvas"
      />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-3.5 short-landscape:pt-[max(0.35rem,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-6xl items-start justify-between gap-2.5 sm:gap-5 short-landscape:items-center short-landscape:gap-3">
          {/* Left: Stage Badge + 5-Segment Health Bar + Depleting Dash Bar */}
          <div
            className={`flex flex-col gap-1.5 short-landscape:gap-0.5 transition-opacity duration-200 ${
              isStart ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold tracking-wide text-amber-300 short-landscape:text-[10px]">
              <span className="font-mono whitespace-nowrap">
                STAGE {hud.stage}/{hud.totalStages}
              </span>
              <span aria-hidden="true" className="text-slate-500">
                —
              </span>
              <span className="text-slate-200 font-medium truncate max-w-[130px] sm:max-w-none short-landscape:max-w-[125px]">
                {hud.stageName}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-5 short-landscape:flex-nowrap short-landscape:gap-2.5">
              {/* 5-Segment Health Bar */}
              <div className="flex flex-col gap-1 short-landscape:gap-0.5">
                <div className="flex items-baseline gap-1.5 text-[11px] font-medium text-slate-300 short-landscape:text-[10px]">
                  <span>Health</span>
                  <span className="font-mono tabular-nums text-slate-100">
                    {hud.health}/{hud.maxHealth}
                  </span>
                </div>
                <div
                  className="flex items-center gap-1 short-landscape:gap-0.5"
                  role="meter"
                  aria-label="Health"
                  aria-valuenow={hud.health}
                  aria-valuemin={0}
                  aria-valuemax={hud.maxHealth}
                >
                  {Array.from({ length: hud.maxHealth }).map((_, idx) => {
                    const filled = idx < hud.health;
                    return (
                      <div
                        key={idx}
                        className={`h-3 w-4.5 sm:w-7 short-landscape:h-2.5 short-landscape:w-4 rounded-[2px] border transition-all duration-150 ${
                          filled
                            ? 'border-rose-300/60 bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
                            : 'border-slate-700/80 bg-slate-900/70'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Distance-Charged Depleting Dash Bar */}
              <div className="flex flex-col gap-1 short-landscape:gap-0.5">
                <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium short-landscape:text-[10px]">
                  <span
                    className={
                      hud.dashReady || hud.isDashing
                        ? 'text-sky-300'
                        : 'text-slate-300'
                    }
                  >
                    Dash
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      hud.isDashing
                        ? 'text-sky-200 font-semibold'
                        : hud.dashReady
                          ? 'text-sky-300 font-semibold'
                          : 'text-slate-400'
                    }`}
                  >
                    {hud.isDashing
                      ? `${Math.ceil(hud.dashPercent)}%`
                      : hud.dashReady
                        ? 'Ready'
                        : `${Math.floor(hud.dashPercent)}%`}
                  </span>
                </div>
                <div
                  className={`relative h-3 w-20 sm:w-32 short-landscape:h-2.5 short-landscape:w-20 overflow-hidden rounded-[2px] border bg-slate-900/80 transition-colors ${
                    hud.dashReady
                      ? 'border-sky-300 dash-ready-glow'
                      : hud.isDashing
                        ? 'border-sky-200'
                        : 'border-slate-700/80'
                  }`}
                  role="meter"
                  aria-label="Dash Smash energy"
                  aria-valuenow={Math.floor(hud.dashPercent)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full origin-left transition-transform duration-75 ${
                      hud.isDashing
                        ? 'bg-sky-200'
                        : hud.dashReady
                          ? 'bg-sky-400'
                          : 'bg-sky-500/85'
                    }`}
                    style={{
                      transform: `scaleX(${hud.dashPercent / 100})`,
                    }}
                  />
                </div>
              </div>

              {/* Active Support Drone Countdown Meter (Permanent during Boss Phase) */}
              {hud.droneActive && !isStart && (
                <div className="flex flex-col gap-1 short-landscape:gap-0.5">
                  <div className="flex items-baseline justify-between gap-1.5 text-[11px] font-medium short-landscape:text-[10px]">
                    <span className="text-emerald-300 font-semibold tracking-wide">
                      <span className="short-landscape:hidden">DRONE ACTIVE</span>
                      <span className="hidden short-landscape:inline">DRONE</span>
                    </span>
                    <span className="font-mono tabular-nums text-emerald-200 font-semibold">
                      {hud.dronePermanent ? '∞' : `${hud.droneTimer.toFixed(1)}s`}
                    </span>
                  </div>
                  <div
                    className="relative h-3 w-20 sm:w-28 short-landscape:h-2.5 short-landscape:w-16 overflow-hidden rounded-[2px] border border-emerald-400/80 bg-slate-900/80 shadow-[0_0_10px_rgba(52,211,153,0.3)]"
                    role="meter"
                    aria-label={
                      hud.dronePermanent
                        ? 'Support Drone active permanently for Boss Fight'
                        : 'Support Drone active time remaining'
                    }
                    aria-valuenow={
                      hud.dronePermanent
                        ? CONFIG.DRONE_DURATION
                        : Number(hud.droneTimer.toFixed(1))
                    }
                    aria-valuemin={0}
                    aria-valuemax={CONFIG.DRONE_DURATION}
                  >
                    <div
                      className="h-full origin-left bg-emerald-400 transition-transform duration-75"
                      style={{
                        transform: `scaleX(${
                          hud.dronePermanent
                            ? 1
                            : Math.max(0, Math.min(1, hud.droneTimer / CONFIG.DRONE_DURATION))
                        })`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center: Chase Progress (with Checkpoints) OR Boss HP Bar (Desktop + Short Landscape Inline) */}
          {!isStart && (
            hud.inBossPhase ? (
              <div className="hidden lg:flex short-landscape:flex flex-col gap-1.5 short-landscape:gap-0.5 min-w-[160px] lg:min-w-[270px] max-w-sm flex-1 px-1 lg:px-2 pt-4 short-landscape:pt-0">
                <div className="flex items-baseline justify-between gap-2 text-[11px] short-landscape:text-[10px] font-semibold">
                  <span className="font-display tracking-wider text-rose-400 truncate">
                    THE MASTER — BOSS HP
                  </span>
                  <span className="font-mono tabular-nums text-rose-200 shrink-0">
                    {hud.bossDefeated ? 'DEFEATED' : `${hud.bossHp}/${hud.bossMaxHp}`}
                  </span>
                </div>
                <div
                  className="relative h-4 short-landscape:h-3 overflow-hidden rounded-[3px] border border-rose-500/85 bg-slate-950/90 shadow-[0_0_14px_rgba(244,63,94,0.4)]"
                  role="meter"
                  aria-label="The Master Boss HP"
                  aria-valuenow={hud.bossHp}
                  aria-valuemin={0}
                  aria-valuemax={hud.bossMaxHp}
                >
                  <div
                    className="h-full origin-left bg-gradient-to-r from-rose-700 via-rose-500 to-red-400 transition-transform duration-100"
                    style={{ transform: `scaleX(${bossHpRatio})` }}
                  />
                </div>
              </div>
            ) : (
              <div className="hidden lg:flex short-landscape:flex flex-col gap-1.5 short-landscape:gap-0.5 min-w-[150px] lg:min-w-[250px] max-w-xs flex-1 px-1 lg:px-2 pt-5 short-landscape:pt-0">
                <div className="flex items-baseline justify-between gap-2 text-[11px] short-landscape:text-[10px] font-medium">
                  <span className="text-slate-300 truncate">
                    {hud.tacklesRequired > 1
                      ? `Tackles ${hud.tacklesDone}/${hud.tacklesRequired}`
                      : hud.banditFrozen
                        ? 'Bandit Frozen!'
                        : 'Chase'}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      hud.state === 'CATCHING' || isStageComplete || isVictory
                        ? 'text-amber-300'
                        : hud.banditFrozen
                          ? 'text-cyan-300'
                          : hud.inStrikeRange
                            ? 'text-sky-300'
                            : hud.isGummed
                              ? 'text-fuchsia-300'
                              : hud.isSlowed
                                ? 'text-rose-400'
                                : 'text-slate-200'
                    }`}
                  >
                    {hud.state === 'CATCHING' || isStageComplete || isVictory
                      ? 'Caught!'
                      : hud.inStrikeRange
                        ? 'Strike Range'
                        : `${hud.banditGapMeters} m away`}
                  </span>
                </div>
                <div className="relative flex h-3 items-center rounded-[2px] border border-slate-700/80 bg-slate-900/80 px-1.5">
                  <div
                    className={`h-1 rounded-full transition-all duration-150 ${
                      hud.banditFrozen ? 'bg-cyan-300/85' : 'bg-sky-400/70'
                    }`}
                    style={{
                      width: `${Math.max(4, Math.min(100, hud.chaseProgress * 100))}%`,
                    }}
                  />
                  {/* Checkpoint Markers */}
                  {hud.checkpointPositions.map((pos, idx) => {
                    const reached = idx < hud.checkpointsReached;
                    return (
                      <div
                        key={idx}
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-1.5 rounded-[1px] border transition-colors ${
                          reached
                            ? 'border-emerald-200 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                            : 'border-slate-500 bg-slate-700'
                        }`}
                        style={{ left: `calc(${Math.max(8, Math.min(90, pos * 90 + 5))}%)` }}
                        title={`Checkpoint ${idx + 1}${reached ? ' (Reached)' : ''}`}
                        aria-hidden="true"
                      />
                    );
                  })}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full border border-white bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)] transition-all duration-150"
                    style={{
                      left: `calc(${Math.max(5, Math.min(92, hud.chaseProgress * 90 + 5))}%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div
                    className={`absolute right-1 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border transition-colors ${
                      hud.banditFrozen
                        ? 'border-cyan-100 bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.85)]'
                        : 'border-rose-200 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.65)]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </div>
            )
          )}

          {/* Right: Live Metrics & Mute Toggle */}
          <div className="flex items-center gap-2.5 sm:gap-5 short-landscape:gap-2 pt-0.5 short-landscape:pt-0 shrink-0">
            {!isStart && (
              <div className="flex items-center gap-2.5 sm:gap-5 short-landscape:gap-2.5 text-right">
                <div className="hidden sm:block short-landscape:hidden">
                  <div className="text-[11px] font-medium text-slate-400">
                    Distance
                  </div>
                  <div className="font-mono text-base sm:text-lg font-semibold tabular-nums leading-tight text-slate-100">
                    {hud.distance} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] short-landscape:text-[9px] font-medium text-slate-400 leading-none">
                    Score
                  </div>
                  <div className="font-mono text-base sm:text-lg short-landscape:text-sm font-semibold tabular-nums leading-tight text-amber-400">
                    {hud.score.toLocaleString()}
                  </div>
                </div>
                <div className="hidden md:block short-landscape:hidden">
                  <div className="text-[11px] font-medium text-slate-400">
                    Best
                  </div>
                  <div className="font-mono text-base sm:text-lg font-semibold tabular-nums leading-tight text-slate-300">
                    {hud.bestScore.toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2">
              {(isPlaying || isBossFight || isPaused) && (
                <button
                  type="button"
                  onMouseDown={preventMouseFocus}
                  onClick={handlePauseToggle}
                  className="pointer-events-auto flex h-10 short-landscape:h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-600/80 bg-slate-900/80 px-2.5 sm:px-3 short-landscape:px-2.5 text-xs font-semibold tracking-wide text-slate-100 backdrop-blur-sm transition-colors hover:border-sky-400/70 hover:bg-slate-800 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer"
                  aria-label={isPaused ? 'Resume match' : 'Pause and open menu'}
                  title="Pause / Menu (Esc or P)"
                >
                  {isPaused ? (
                    <Play className="h-3.5 w-3.5 fill-current text-sky-300" />
                  ) : (
                    <Pause className="h-3.5 w-3.5 fill-current text-sky-300" />
                  )}
                  <span className="font-display short-landscape:hidden">MENU</span>
                </button>
              )}

              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleMuteToggle}
                className="pointer-events-auto flex h-10 w-10 short-landscape:h-8.5 short-landscape:w-8.5 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/75 text-slate-200 backdrop-blur-sm transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
              >
                {hud.muted ? (
                  <VolumeX className="h-4.5 w-4.5 text-slate-400" />
                ) : (
                  <Volume2 className="h-4.5 w-4.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Compact Chase Bar (with Checkpoints) OR Boss HP on Portrait/Narrow Screens */}
        {!isStart && (
          hud.inBossPhase ? (
            <div className="mt-2 flex flex-col gap-1 lg:hidden short-landscape:hidden">
              <div className="flex items-baseline justify-between text-xs font-semibold">
                <span className="font-display tracking-wide text-rose-400">
                  THE MASTER — BOSS HP
                </span>
                <span className="font-mono tabular-nums text-rose-200">
                  {hud.bossDefeated ? 'DEFEATED' : `${hud.bossHp}/${hud.bossMaxHp}`}
                </span>
              </div>
              <div className="relative h-3 w-full max-w-sm overflow-hidden rounded-[2px] border border-rose-500/85 bg-slate-950/90">
                <div
                  className="h-full origin-left bg-gradient-to-r from-rose-700 via-rose-500 to-red-400 transition-transform duration-100"
                  style={{ transform: `scaleX(${bossHpRatio})` }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-2 flex flex-col gap-1 lg:hidden short-landscape:hidden">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-slate-300 font-medium">
                  {hud.state === 'CATCHING' || isStageComplete || isVictory
                    ? 'Bandit Caught!'
                    : hud.banditFrozen
                      ? `Frozen · ${hud.banditGapMeters} m away`
                      : hud.inStrikeRange
                        ? 'Strike Range — Dash to Tackle!'
                        : `Bandit: ${hud.banditGapMeters} m${hud.tacklesRequired > 1 ? ` · Tackles ${hud.tacklesDone}/${hud.tacklesRequired}` : ''}`}
                </span>
                <span className="font-mono tabular-nums text-slate-400 sm:hidden">
                  {hud.distance} m
                </span>
              </div>
              <div className="relative flex h-2.5 w-full max-w-sm items-center rounded-[2px] border border-slate-700/80 bg-slate-900/80 px-1">
                <div
                  className={`h-1 rounded-full transition-all duration-150 ${
                    hud.banditFrozen ? 'bg-cyan-300/85' : 'bg-sky-400/70'
                  }`}
                  style={{
                    width: `${Math.max(4, Math.min(100, hud.chaseProgress * 100))}%`,
                  }}
                />
                {hud.checkpointPositions.map((pos, idx) => {
                  const reached = idx < hud.checkpointsReached;
                  return (
                    <div
                      key={idx}
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-1.5 rounded-[1px] border ${
                        reached
                          ? 'border-emerald-200 bg-emerald-400'
                          : 'border-slate-500 bg-slate-700'
                      }`}
                      style={{ left: `calc(${Math.max(7, Math.min(91, pos * 91 + 4))}%)` }}
                      aria-hidden="true"
                    />
                  );
                })}
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full border border-white bg-sky-400"
                  style={{
                    left: `calc(${Math.max(4, Math.min(93, hud.chaseProgress * 91 + 4))}%)`,
                  }}
                  aria-hidden="true"
                />
                <div
                  className={`absolute right-0.5 top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border ${
                    hud.banditFrozen
                      ? 'border-cyan-100 bg-cyan-300'
                      : 'border-rose-200 bg-rose-500'
                  }`}
                  aria-hidden="true"
                />
              </div>
            </div>
          )
        )}
      </header>

      {/* Non-blocking Stage Intro / Checkpoint Banner */}
      {hud.bannerVisible && !isBossIntro && !isBossDefeated && (
        <div className="pointer-events-none fixed inset-x-0 top-24 sm:top-28 short-landscape:top-13 z-20 flex justify-center px-4">
          <div className="rounded-xl border border-slate-600/70 bg-slate-950/80 px-6 py-3 short-landscape:px-4 short-landscape:py-1.5 text-center backdrop-blur-sm shadow-xl transition-opacity duration-300">
            <div className="font-display text-lg sm:text-xl short-landscape:text-sm font-extrabold tracking-wide text-amber-300">
              {hud.bannerTitle}
            </div>
            <div className="mt-0.5 text-xs sm:text-sm short-landscape:text-[11px] font-medium text-slate-200">
              {hud.bannerSubtitle}
            </div>
          </div>
        </div>
      )}

      {/* Brief Pit Fall -> Safe Checkpoint Respawn Banner */}
      {hud.pitBannerVisible && (
        <div className="pointer-events-none fixed inset-x-0 top-36 sm:top-40 short-landscape:top-16 z-20 flex justify-center px-4">
          <div className="rounded-lg border border-emerald-400/75 bg-slate-950/90 px-5 py-2 short-landscape:py-1 text-center shadow-[0_0_20px_rgba(52,211,153,0.3)]">
            <div className="font-display text-sm sm:text-base short-landscape:text-xs font-extrabold tracking-wider text-emerald-300">
              BACK TO CHECKPOINT
            </div>
          </div>
        </div>
      )}

      {/* Stage 10 Phase 2 Dramatic Boss Intro Banner */}
      {isBossIntro && (
        <div className="pointer-events-none fixed inset-x-0 top-24 sm:top-28 short-landscape:top-13 z-20 flex justify-center px-4">
          <div className="rounded-xl border border-rose-500/80 bg-slate-950/90 px-6 py-4 short-landscape:px-4 short-landscape:py-2 text-center backdrop-blur-sm shadow-[0_0_32px_rgba(244,63,94,0.45)]">
            <div className="font-display text-lg sm:text-2xl short-landscape:text-sm font-extrabold tracking-wide text-rose-400">
              BANDIT CAUGHT! ...WAIT — THE MASTER ARRIVES!
            </div>
            <div className="mt-1 text-xs sm:text-sm short-landscape:text-[11px] font-medium text-slate-200">
              <span className="short-landscape:hidden">
                Hold <kbd className="keycap mx-0.5">F</kbd>,{' '}
                <kbd className="keycap mx-0.5">E</kbd>,{' '}
                <kbd className="keycap mx-0.5">J</kbd>, or Left Click to fire!{' '}
              </span>
              <span className="hidden short-landscape:inline">
                Hold SHOOT to fire!{' '}
              </span>
              Health refilled 5/5 · Drone locked in.
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay Touch / Pointer Controls */}
      {(isPlaying || isBossFight) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6 short-landscape:pb-[max(0.5rem,env(safe-area-inset-bottom))] touch-none">
          {isBossFight ? (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={preventMouseFocus}
              onPointerDown={handleShootPointerDown}
              onPointerUp={handleShootPointerUp}
              onPointerLeave={handleShootPointerUp}
              onPointerCancel={handleShootPointerUp}
              className="pointer-events-auto flex h-15 min-w-[132px] sm:h-16 sm:min-w-[152px] short-landscape:h-13 short-landscape:min-w-[126px] items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-cyan-400 px-5 short-landscape:px-4 font-display text-sm sm:text-base font-bold tracking-wide text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.55)] transition-all hover:bg-cyan-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 whitespace-nowrap cursor-pointer touch-none"
              aria-label="Hold to Shoot Energy Rifle"
            >
              <Crosshair className="h-5 w-5 shrink-0" />
              <span>SHOOT</span>
            </button>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={preventMouseFocus}
              onPointerDown={handleDashPointerDown}
              disabled={!hud.dashReady && !hud.isDashing}
              className={`pointer-events-auto flex h-15 min-w-[120px] sm:h-16 sm:min-w-[138px] short-landscape:h-13 short-landscape:min-w-[116px] items-center justify-center gap-2 rounded-xl border px-5 short-landscape:px-4 font-display text-sm sm:text-base font-semibold tracking-wide transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap touch-none ${
                hud.isDashing
                  ? 'border-sky-200 bg-sky-300 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.6)]'
                  : hud.dashReady
                    ? 'border-sky-200 bg-sky-400 text-slate-950 hover:bg-sky-300 dash-ready-glow cursor-pointer'
                    : 'border-slate-700/80 bg-slate-900/75 text-slate-400 backdrop-blur-sm cursor-not-allowed'
              }`}
              aria-label={showDashTackle ? 'Dash to Tackle' : 'Dash Smash'}
            >
              <Zap className="h-4.5 w-4.5 shrink-0" />
              <span>
                {showDashTackle
                  ? 'Tackle!'
                  : hud.dashReady
                    ? hud.isGummed
                      ? 'Break Free'
                      : 'Dash'
                    : `${Math.floor(hud.dashPercent)}%`}
              </span>
            </button>
          )}

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={preventMouseFocus}
              onPointerDown={handleSlidePointerDown}
              className={`pointer-events-auto flex h-15 min-w-[100px] sm:h-16 sm:min-w-[122px] short-landscape:h-13 short-landscape:min-w-[102px] items-center justify-center gap-2 rounded-xl border px-4 short-landscape:px-3.5 font-display text-sm sm:text-base font-semibold tracking-wide backdrop-blur-sm transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer touch-none ${
                hud.isSliding
                  ? 'border-sky-200 bg-sky-300 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.5)]'
                  : 'border-slate-500/70 bg-slate-900/80 text-slate-200 hover:border-sky-300 hover:bg-slate-800/90 active:bg-sky-400 active:text-slate-950'
              }`}
              aria-label="Slide"
            >
              <ArrowDown className="h-4.5 w-4.5 shrink-0" />
              <span>Slide</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onMouseDown={preventMouseFocus}
              onPointerDown={handleJumpPointerDown}
              className="pointer-events-auto flex h-15 min-w-[112px] sm:h-16 sm:min-w-[132px] short-landscape:h-13 short-landscape:min-w-[112px] items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-slate-900/80 px-5 short-landscape:px-4 font-display text-sm sm:text-base font-semibold tracking-wide text-sky-300 backdrop-blur-sm transition-all hover:border-sky-300 hover:bg-slate-800/90 active:scale-95 active:bg-sky-400 active:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer touch-none"
              aria-label="Jump"
            >
              <ArrowUp className="h-4.5 w-4.5 shrink-0" />
              <span>{hud.jumpsRemaining === 1 ? 'Jump ×2' : 'Jump'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Start Screen Overlay with 10-Stage Selector (2-column compact card on short landscape phones) */}
      {isStart && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/32 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-3 backdrop-blur-[2px] overflow-y-auto">
          <div className="w-full max-w-md short-landscape:max-w-2xl rounded-2xl border border-slate-700/70 bg-[#0f1726]/92 p-6 sm:p-7 short-landscape:p-4 short-landscape:grid short-landscape:grid-cols-[1fr_1.15fr] short-landscape:gap-5 short-landscape:items-center shadow-2xl">
            <div className="text-center short-landscape:text-left flex flex-col justify-center">
              <div className="text-xs font-medium tracking-wide text-sky-300 short-landscape:text-[11px]">
                10-Stage Rooftop Campaign
              </div>
              <h1 className="mt-1 font-display text-4xl sm:text-5xl short-landscape:text-3xl font-extrabold tracking-tight text-slate-50 text-balance">
                Bandit Chase
              </h1>
              <p className="mt-2 short-landscape:mt-1.5 text-xs sm:text-sm short-landscape:text-xs text-slate-300 leading-relaxed">
                Vault crates, slide under overhead barriers, deploy Support
                Drones, and Dash to tackle the bandit across 10 stages.
              </p>

              {/* Short-landscape primary CTA lives cleanly in left column */}
              <div className="hidden short-landscape:flex mt-3.5 flex-col gap-2">
                <button
                  type="button"
                  onMouseDown={preventMouseFocus}
                  onClick={handleStart}
                  className="w-full rounded-xl bg-sky-400 px-5 py-2.5 font-display text-sm font-bold tracking-wide text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 whitespace-nowrap cursor-pointer"
                >
                  {selectedStage === 1
                    ? 'Start Chase'
                    : `Start Stage ${selectedStage}`}
                </button>
                {hud.bestScore > 0 && (
                  <div className="text-[11px] text-slate-400 text-center">
                    Best:{' '}
                    <span className="font-mono tabular-nums text-slate-200">
                      {hud.bestScore.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div>
              {/* Stage 1–10 Selector Grid */}
              <div className="mt-5 short-landscape:mt-0 border-t short-landscape:border-t-0 border-slate-800/90 pt-4 short-landscape:pt-0">
                <div className="flex items-baseline justify-between gap-2 text-xs mb-2 short-landscape:mb-1.5">
                  <span className="font-medium text-slate-300 shrink-0">
                    Stage {selectedCfg.stage}
                  </span>
                  <span className="text-slate-400 truncate">
                    {selectedCfg.title} · {selectedCfg.shortNote}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2 short-landscape:gap-1.5">
                  {STAGE_CONFIG.map((cfg) => {
                    const active = cfg.stage === selectedStage;
                    const isBoss = cfg.stage === 10;
                    return (
                      <button
                        key={cfg.stage}
                        type="button"
                        onMouseDown={preventMouseFocus}
                        onClick={(e) => handleSelectStage(e, cfg.stage)}
                        className={`flex h-9 short-landscape:h-8 items-center justify-center rounded-lg border font-mono text-sm short-landscape:text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                          active
                            ? isBoss
                              ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                              : 'border-sky-300 bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.4)]'
                            : isBoss
                              ? 'border-amber-500/45 bg-slate-900/75 text-amber-300 hover:border-amber-400'
                              : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                        aria-label={`Stage ${cfg.stage}: ${cfg.title}`}
                        aria-pressed={active}
                      >
                        {cfg.stage}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Touch Controls Pill Strip on Short Landscape */}
              <div className="hidden short-landscape:flex flex-wrap items-center justify-between gap-2 mt-3 border-t border-slate-800/90 pt-2.5 text-[11px] text-slate-300">
                <span>Left: Dash / Shoot</span>
                <span>Right: Slide & Jump ×2</span>
              </div>

              {/* Controls Reference (Desktop / Taller Screens) */}
              <div className="mt-4 space-y-2 border-y border-slate-800/90 py-3.5 text-sm short-landscape:hidden">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">Jump / Double Jump</span>
                  <div className="flex items-center gap-1.5">
                    <kbd className="keycap">Space</kbd>
                    <kbd className="keycap">↑</kbd>
                    <kbd className="keycap">W</kbd>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">Dash / Tackle / Break Gum</span>
                  <div className="flex items-center gap-1.5">
                    <kbd className="keycap">Shift</kbd>
                    <kbd className="keycap">→</kbd>
                    <kbd className="keycap">D</kbd>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">
                    Slide Under Overhead Barriers / Fast-Fall
                  </span>
                  <div className="flex items-center gap-1.5">
                    <kbd className="keycap">↓</kbd>
                    <kbd className="keycap">S</kbd>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">Pause / Options Menu</span>
                  <div className="flex items-center gap-1.5">
                    <kbd className="keycap">Esc</kbd>
                    <kbd className="keycap">P</kbd>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">Toggle Audio</span>
                  <kbd className="keycap">M</kbd>
                </div>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2.5 short-landscape:hidden">
                <button
                  type="button"
                  onMouseDown={preventMouseFocus}
                  onClick={handleStart}
                  className="w-full rounded-xl bg-sky-400 px-6 py-3.5 font-display text-base font-bold tracking-wide text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 whitespace-nowrap cursor-pointer"
                >
                  {selectedStage === 1
                    ? 'Start Chase'
                    : `Start Stage ${selectedStage}`}
                </button>
                {hud.bestScore > 0 && (
                  <div className="text-xs text-slate-400">
                    Best score:{' '}
                    <span className="font-mono tabular-nums text-slate-200">
                      {hud.bestScore.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pause & Options Overlay Menu */}
      {isPaused && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-menu-title"
        >
          <div className="w-full max-w-md short-landscape:max-w-lg rounded-2xl border border-slate-600/80 bg-[#0f1726]/95 p-6 sm:p-8 short-landscape:p-4 shadow-2xl">
            <div className="text-center">
              <div className="text-xs font-semibold tracking-wide text-sky-300">
                Match Frozen
              </div>
              <h2
                id="pause-menu-title"
                className="mt-1 font-display text-2xl sm:text-3xl short-landscape:text-xl font-extrabold tracking-tight text-slate-50 text-balance"
              >
                PAUSED — STAGE {hud.stage}: {hud.stageName}
              </h2>
            </div>

            <div className="mt-6 short-landscape:mt-3.5 flex flex-col short-landscape:grid short-landscape:grid-cols-2 gap-3 short-landscape:gap-2.5">
              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleResume}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-6 py-3.5 short-landscape:py-2.5 font-display text-base short-landscape:text-sm font-bold tracking-wide text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4.5 w-4.5 fill-current" />
                <span>Resume Match</span>
              </button>

              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleRestartStage}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-900/90 px-6 py-3 short-landscape:py-2.5 font-display text-sm sm:text-base short-landscape:text-sm font-semibold tracking-wide text-slate-100 transition-all hover:border-amber-400/70 hover:bg-slate-800 hover:text-amber-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4.5 w-4.5" />
                <span>Restart Stage</span>
              </button>

              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleMuteToggle}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/75 px-6 py-3 short-landscape:py-2.5 font-display text-sm sm:text-base short-landscape:text-sm font-semibold tracking-wide text-slate-200 transition-all hover:border-slate-500 hover:bg-slate-800 hover:text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer"
              >
                {hud.muted ? (
                  <VolumeX className="h-4.5 w-4.5 text-slate-400" />
                ) : (
                  <Volume2 className="h-4.5 w-4.5 text-sky-300" />
                )}
                <span>{hud.muted ? 'Sound: Off' : 'Sound: On'}</span>
              </button>

              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleMainMenu}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/60 px-6 py-3 short-landscape:py-2.5 font-display text-sm sm:text-base short-landscape:text-sm font-semibold tracking-wide text-slate-300 transition-all hover:border-rose-400/60 hover:bg-slate-800/90 hover:text-rose-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer"
              >
                <Home className="h-4.5 w-4.5" />
                <span>Main Menu</span>
              </button>
            </div>

            <div className="mt-5 text-center text-xs text-slate-400 short-landscape:hidden">
              Press <kbd className="keycap mx-0.5">Esc</kbd> or{' '}
              <kbd className="keycap mx-0.5">P</kbd> to resume
            </div>
          </div>
        </div>
      )}

      {/* Between-Stage Screen (Stages 1–9 Complete) */}
      {isStageComplete && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md short-landscape:max-w-lg rounded-2xl border border-sky-400/45 bg-[#0f1726]/95 p-7 sm:p-8 short-landscape:p-4 shadow-2xl">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 short-landscape:h-9 short-landscape:w-9 items-center justify-center rounded-xl bg-sky-400/15 border border-sky-400/35 text-sky-300 mb-3 short-landscape:mb-1.5">
                <Flag className="h-6 w-6 short-landscape:h-4.5 short-landscape:w-4.5" />
              </div>
              <div className="text-xs font-medium tracking-wide text-sky-300">
                {hud.stageName}
              </div>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl short-landscape:text-2xl font-extrabold tracking-tight text-amber-300 text-balance">
                STAGE {hud.stage} COMPLETE!
              </h2>
              <p className="mt-2 short-landscape:mt-1 text-sm short-landscape:text-xs text-slate-300">
                The bandit broke free! Health refilled to 5/5 for{' '}
                <span className="text-slate-100 font-medium">
                  Stage {hud.stage + 1}: {STAGE_CONFIG[hud.stage]?.title}
                </span>
                .
              </p>
            </div>

            <div className="mt-6 short-landscape:mt-3 grid grid-cols-2 short-landscape:grid-cols-4 gap-4 short-landscape:gap-2 border-y border-slate-800/90 py-5 short-landscape:py-2.5 short-landscape:text-center">
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Total Score
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-2xl short-landscape:text-lg font-bold tabular-nums text-amber-400">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Stage Distance
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-2xl short-landscape:text-lg font-bold tabular-nums text-slate-100">
                  {hud.stageDistance} m
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Stage Bonus
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl short-landscape:text-lg font-semibold tabular-nums text-slate-200">
                  +{hud.stageScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Hazards Smashed
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl short-landscape:text-lg font-semibold tabular-nums text-sky-300">
                  {hud.stageSmashedCount}
                </div>
              </div>
            </div>

            <div className="mt-6 short-landscape:mt-3 flex flex-col items-center gap-3 short-landscape:gap-1.5">
              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleNextStage}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-6 py-3.5 short-landscape:py-2.5 font-display text-base short-landscape:text-sm font-bold tracking-wide text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 whitespace-nowrap cursor-pointer"
              >
                <span>Next Stage</span>
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
              <div className="text-xs text-slate-400 short-landscape:hidden">
                Or press <kbd className="keycap mx-0.5">Space</kbd> /{' '}
                <kbd className="keycap mx-0.5">Enter</kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Final Victory Screen (The Master Defeated — All 10 Stages Complete!) */}
      {isVictory && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md short-landscape:max-w-lg rounded-2xl border border-amber-400/50 bg-[#0f1726]/95 p-7 sm:p-8 short-landscape:p-4 shadow-2xl">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 short-landscape:h-10 short-landscape:w-10 items-center justify-center rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 mb-3 short-landscape:mb-1.5">
                <Trophy className="h-7 w-7 short-landscape:h-5 short-landscape:w-5" />
              </div>
              <div className="text-xs short-landscape:text-[10px] font-semibold tracking-wide text-sky-300">
                STAGE 10 GRAND FINALE CLEARED
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl short-landscape:text-xl font-extrabold tracking-tight text-amber-300 text-balance">
                THE MASTER DEFEATED — ALL 10 STAGES COMPLETE!
              </h2>
              <p className="mt-2 short-landscape:mt-1 text-sm short-landscape:text-xs text-slate-300">
                {hud.isNewBest
                  ? 'New best score recorded — the Master Drone is down and the city is safe!'
                  : 'You caught the bandit and destroyed The Master battle drone.'}
              </p>
            </div>

            <div className="mt-6 short-landscape:mt-3 grid grid-cols-3 gap-3 border-y border-slate-800/90 py-5 short-landscape:py-2.5 text-center">
              <div>
                <div className="text-[11px] short-landscape:text-[10px] font-medium text-slate-400">
                  Final Score
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl sm:text-2xl short-landscape:text-lg font-bold tabular-nums text-amber-400">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] short-landscape:text-[10px] font-medium text-slate-400">
                  Total Distance
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl sm:text-2xl short-landscape:text-lg font-bold tabular-nums text-slate-100">
                  {hud.distance} m
                </div>
              </div>
              <div>
                <div className="text-[11px] short-landscape:text-[10px] font-medium text-slate-400">
                  Best Score
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl sm:text-2xl short-landscape:text-lg font-bold tabular-nums text-sky-300">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-6 short-landscape:mt-3 flex flex-col items-center gap-3">
              <div className="flex w-full gap-2.5">
                <button
                  type="button"
                  onMouseDown={preventMouseFocus}
                  onClick={handlePlayAgain}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 short-landscape:py-2.5 font-display text-sm sm:text-base font-bold tracking-wide text-slate-950 transition-all hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-4.5 w-4.5" />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onMouseDown={preventMouseFocus}
                  onClick={handleMainMenu}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-900/90 px-5 py-3.5 short-landscape:py-2.5 font-display text-sm sm:text-base font-semibold tracking-wide text-slate-100 transition-all hover:border-sky-400/70 hover:bg-slate-800 hover:text-sky-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap cursor-pointer"
                >
                  <Home className="h-4.5 w-4.5" />
                  <span>Home / Stages</span>
                </button>
              </div>
              <div className="text-xs text-slate-400 short-landscape:hidden">
                Or press <kbd className="keycap mx-0.5">Space</kbd> /{' '}
                <kbd className="keycap mx-0.5">Enter</kbd> to play again
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {isGameOver && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md short-landscape:max-w-lg rounded-2xl border border-rose-500/35 bg-[#0f1726]/95 p-7 sm:p-8 short-landscape:p-4 shadow-2xl">
            <div className="text-center">
              <div className="text-xs short-landscape:text-[10px] font-medium tracking-wide text-rose-300">
                Stage {hud.stage} / {hud.totalStages} — {hud.stageName}
              </div>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl short-landscape:text-2xl font-extrabold tracking-tight text-rose-400 text-balance">
                YOU HAVE GOTTEN HIT!
              </h2>
              <p className="mt-2 short-landscape:mt-1 text-sm short-landscape:text-xs text-slate-300">
                {hud.isNewBest
                  ? 'New best score recorded — the bandit escaped.'
                  : `The bandit escaped ${hud.banditGapMeters} m ahead.`}
              </p>
            </div>

            <div className="mt-6 short-landscape:mt-3 grid grid-cols-2 short-landscape:grid-cols-4 gap-4 short-landscape:gap-2 border-y border-slate-800/90 py-5 short-landscape:py-2.5 short-landscape:text-center">
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Final Score
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-2xl short-landscape:text-lg font-bold tabular-nums text-amber-400">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Distance
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-2xl short-landscape:text-lg font-bold tabular-nums text-slate-100">
                  {hud.distance} m
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Best Score
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl short-landscape:text-lg font-semibold tabular-nums text-slate-200">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs short-landscape:text-[10px] font-medium text-slate-400">
                  Smashed
                </div>
                <div className="mt-1 short-landscape:mt-0.5 font-mono text-xl short-landscape:text-lg font-semibold tabular-nums text-sky-300">
                  {hud.smashedCount}
                </div>
              </div>
            </div>

            <div className="mt-6 short-landscape:mt-3 flex flex-col items-center gap-3">
              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handlePlayAgain}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 short-landscape:py-2.5 font-display text-base short-landscape:text-sm font-bold tracking-wide text-slate-950 transition-all hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4.5 w-4.5" />
                <span>Play Again</span>
              </button>
              <div className="text-xs text-slate-400 short-landscape:hidden">
                Or press <kbd className="keycap mx-0.5">Space</kbd> /{' '}
                <kbd className="keycap mx-0.5">Enter</kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Portrait Rotate-to-Landscape Overlay */}
      {showRotateOverlay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1019]/96 px-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rotate-landscape-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-sky-500/40 bg-[#0f1726]/95 p-7 text-center shadow-2xl">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-400/12 text-sky-300">
              <Smartphone className="h-9 w-9 animate-rotate-phone" />
            </div>
            <h2
              id="rotate-landscape-title"
              className="font-display text-2xl font-extrabold tracking-tight text-slate-50 text-balance"
            >
              Rotate to Landscape
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Turn your phone sideways for the full widescreen rooftop chase and
              thumb controls.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleTryLandscape}
                className="w-full rounded-xl bg-sky-400 px-5 py-3 font-display text-sm font-bold tracking-wide text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] cursor-pointer"
              >
                Switch to Landscape
              </button>
              <button
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={handleDismissPortrait}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/75 px-5 py-2.5 font-display text-xs font-semibold tracking-wide text-slate-300 transition-all hover:border-slate-500 hover:text-white active:scale-[0.98] cursor-pointer"
              >
                Continue in Portrait
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
