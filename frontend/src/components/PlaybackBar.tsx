import type { CSSProperties } from "react";
import { useRef } from "react";
import { computeStepMotionTiming, gsap, useGSAP, usePrefersReducedMotion } from "../lib/gsapSetup";
import { TraceStep } from "../types/mst";
import { PlayPauseMorphIcon, ResetIcon, StepBackIcon, StepForwardIcon } from "./Icons";

interface PlaybackBarProps {
  steps: TraceStep[];
  currentStep: TraceStep | null;
  totalSteps: number;
  stepIndex: number;
  isPlaying: boolean;
  speed: number;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
  onScrubStep: (stepIndex: number) => void;
}

export function PlaybackBar({
  steps,
  currentStep,
  totalSteps,
  stepIndex,
  isPlaying,
  speed,
  onTogglePlay,
  onStepBack,
  onStepForward,
  onReset,
  onSpeedChange,
  onScrubStep,
}: PlaybackBarProps) {
  const dockRef = useRef<HTMLElement>(null);
  const captionLeadRef = useRef<HTMLDivElement>(null);
  const opChipRef = useRef<HTMLElement>(null);
  const lastStepTsRef = useRef<number>(0);
  const reduceMotion = usePrefersReducedMotion();

  const atStart = stepIndex <= 0;
  const atEnd = totalSteps === 0 || stepIndex >= totalSteps - 1;
  const isReplay = !isPlaying && atEnd && totalSteps > 0;

  let captionModifier = "";
  if (currentStep) {
    if (currentStep.action === "complete" || currentStep.action === "accept") {
      captionModifier = "caption-bar--complete";
    } else if (currentStep.action === "reject") {
      captionModifier = "caption-bar--reject";
    } else if (
      currentStep.action === "consider" ||
      currentStep.action === "relax" ||
      currentStep.action === "decrease_key"
    ) {
      captionModifier = "caption-bar--active";
    }
  }

  // Smooth speed-scaled caption + operation chip feedback (skipped during rapid scrub bursts)
  useGSAP(
    () => {
      if (!currentStep || reduceMotion) return;
      const now = performance.now();
      const elapsed = now - lastStepTsRef.current;
      lastStepTsRef.current = now;
      if (elapsed < 95) {
        if (captionLeadRef.current) gsap.set(captionLeadRef.current, { opacity: 1, y: 0 });
        if (opChipRef.current) gsap.set(opChipRef.current, { scale: 1 });
        return;
      }
      const timing = computeStepMotionTiming(speed);
      if (captionLeadRef.current) {
        gsap.fromTo(
          captionLeadRef.current,
          { opacity: 0.78, y: 3 },
          {
            opacity: 1,
            y: 0,
            duration: Math.min(0.22, 0.18 * timing.scale),
            ease: "power2.out",
            overwrite: "auto",
            clearProps: "transform",
          },
        );
      }
      if (opChipRef.current) {
        gsap.fromTo(
          opChipRef.current,
          { scale: 0.94 },
          {
            scale: 1,
            duration: Math.min(0.2, 0.17 * timing.scale),
            ease: "back.out(1.6)",
            overwrite: "auto",
            clearProps: "transform",
          },
        );
      }
    },
    { scope: dockRef, dependencies: [currentStep?.index, speed, reduceMotion] },
  );

  const sliderProgress = `${((speed - 0.5) / 2.0) * 100}%`;
  const maxStepIndex = Math.max(1, totalSteps - 1);
  const timelineRatio = totalSteps > 1 ? stepIndex / maxStepIndex : 0;
  const fillWidth = totalSteps > 1
    ? `calc(0.5rem + (100% - 1rem) * ${timelineRatio})`
    : "0%";

  return (
    <section ref={dockRef} className="playback-dock" aria-label="Algorithm playback controls">
      <div className={`caption-bar ${captionModifier}`} role="status" aria-live="polite">
        <div ref={captionLeadRef} className="caption-lead">
          <span className="caption-beacon" aria-hidden="true" />
          {currentStep?.operationSummary ? (
            <code ref={opChipRef} className="caption-op-chip tabular" translate="no">
              {currentStep.operationSummary}
            </code>
          ) : null}
          <p className="caption-text">
            {currentStep
              ? currentStep.caption
              : "Choose Prim's or Kruskal's and press Play to optimize the fiber-optic backbone."}
          </p>
        </div>
        <span className="step-badge tabular">
          Step {totalSteps > 0 ? stepIndex + 1 : 0} / {totalSteps}
        </span>
      </div>

      {/* Interactive Semantic Event Timeline Scrubber */}
      <div className="timeline-scrubber">
        <div className="timeline-track" aria-hidden="true">
          <div
            className={`timeline-fill${currentStep?.action === "complete" ? " timeline-fill--complete" : ""}`}
            style={{ width: fillWidth }}
          />
          {totalSteps > 1 ? (
            <div className="timeline-ticks">
              {steps.map((s) => {
                if (
                  s.action !== "accept" &&
                  s.action !== "decrease_key" &&
                  s.action !== "reject" &&
                  s.action !== "component_jump" &&
                  s.action !== "complete"
                ) {
                  return null;
                }
                const pct = (s.index / maxStepIndex) * 100;
                return (
                  <span
                    key={s.index}
                    className={`timeline-tick timeline-tick--${s.action}`}
                    style={{ left: `${pct}%` }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>
        <input
          id="timeline-scrubber-input"
          className="timeline-range"
          type="range"
          min={0}
          max={Math.max(0, totalSteps - 1)}
          step={1}
          value={totalSteps > 0 ? stepIndex : 0}
          disabled={totalSteps <= 1}
          aria-label="Algorithm step timeline"
          aria-valuetext={
            currentStep
              ? `Step ${stepIndex + 1} of ${totalSteps}: ${currentStep.operationSummary}`
              : "No steps loaded"
          }
          onChange={(e) => onScrubStep(Number(e.target.value))}
        />
      </div>

      <div className="controls-row">
        <div className="transport-buttons">
          <button
            type="button"
            className="btn-primary"
            onClick={onTogglePlay}
            disabled={totalSteps === 0}
          >
            {isReplay ? <ResetIcon /> : <PlayPauseMorphIcon isPlaying={isPlaying} />}
            <span>{isPlaying ? "Pause" : atEnd ? "Replay" : "Play"}</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={onStepBack}
            disabled={atStart}
            aria-label="Step Back"
          >
            <StepBackIcon />
            <span>Back</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={onStepForward}
            disabled={atEnd}
            aria-label="Step Forward"
          >
            <span>Forward</span>
            <StepForwardIcon />
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={onReset}
            disabled={totalSteps === 0 || (atStart && !isPlaying)}
            aria-label="Reset playback"
          >
            <ResetIcon />
            <span>Reset</span>
          </button>
        </div>

        <label className="speed-control" htmlFor="playback-speed">
          <span className="control-label">Speed</span>
          <input
            id="playback-speed"
            className="speed-slider"
            type="range"
            min={0.5}
            max={2.5}
            step={0.25}
            value={speed}
            aria-valuetext={`${speed.toFixed(2)}x speed`}
            style={{ "--slider-progress": sliderProgress } as CSSProperties}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
          />
          <span className="speed-value tabular">{speed.toFixed(2).replace(/\.00$/, "")}x</span>
        </label>
      </div>
    </section>
  );
}
