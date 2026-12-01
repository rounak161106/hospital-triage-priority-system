import type { CSSProperties } from "react";
import { TraceStep } from "../types/mst";
import { PauseIcon, PlayIcon, ResetIcon, StepBackIcon, StepForwardIcon } from "./Icons";

interface PlaybackBarProps {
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
}

export function PlaybackBar({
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
}: PlaybackBarProps) {
  const atStart = stepIndex <= 0;
  const atEnd = totalSteps === 0 || stepIndex >= totalSteps - 1;

  let captionModifier = "";
  if (currentStep) {
    if (currentStep.action === "complete") {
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

  const sliderProgress = `${((speed - 0.5) / 2.0) * 100}%`;

  return (
    <section className="playback-dock" aria-label="Algorithm playback controls">
      <div className={`caption-bar ${captionModifier}`} role="status" aria-live="polite">
        <p className="caption-text">
          {currentStep
            ? currentStep.caption
            : "Choose Prim's or Kruskal's and press Play to optimize the fiber-optic backbone."}
        </p>
        <span className="step-badge tabular">
          Step {totalSteps > 0 ? stepIndex + 1 : 0} / {totalSteps}
        </span>
      </div>

      <div className="controls-row">
        <div className="transport-buttons">
          <button
            type="button"
            className="btn-primary"
            onClick={onTogglePlay}
            disabled={totalSteps === 0}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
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
