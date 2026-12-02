import { useCallback, useEffect, useRef, useState } from "react";
import { formatWeight } from "../lib/clusterColors";
import {
  SplitText,
  closeDialogWithTransition,
  gsap,
  usePrefersReducedMotion,
  waitForElementExitAnimations,
} from "../lib/gsapSetup";
import type { AlgorithmId, GraphEdge, GraphNode } from "../types/mst";
import { FinaleCanvas3D } from "./FinaleCanvas3D";

export interface FinaleOverlayProps {
  open: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
  mstEdgeIds: string[];
  algorithm: AlgorithmId;
  startNodeId: string;
  originalWeight: number;
  mstWeight: number;
  savingsPct: number;
  isConnected: boolean;
  componentCount: number;
  presetName: string;
  externalReplayNonce: number;
  externalPulseNonce: number;
  onRequestClose: () => void;
  onExited: () => void;
}

/**
 * Daylight Mineral Light-Table <dialog> closing sequence combining a 3D isometric
 * architectural MST topology relief, GSAP SplitText editorial typography, generic
 * before-to-after cost roll-up, and symmetric top-layer exit transitions.
 */
export function FinaleOverlay({
  open,
  nodes,
  edges,
  mstEdgeIds,
  algorithm,
  startNodeId,
  originalWeight,
  mstWeight,
  savingsPct,
  isConnected,
  componentCount,
  presetName,
  externalReplayNonce,
  externalPulseNonce,
  onRequestClose,
  onExited,
}: FinaleOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mstCounterRef = useRef<HTMLSpanElement>(null);
  const savingsCounterRef = useRef<HTMLSpanElement>(null);

  const openRef = useRef(open);
  openRef.current = open;

  const lifecycleTokenRef = useRef(0);
  const prevTitleRef = useRef<string | null>(null);

  const reduceMotion = usePrefersReducedMotion();
  const [fontsReady, setFontsReady] = useState<boolean>(
    () =>
      typeof document === "undefined" ||
      !("fonts" in document) ||
      document.fonts.status === "loaded",
  );

  const mstWeightRef = useRef(mstWeight);
  const savingsPctRef = useRef(savingsPct);
  mstWeightRef.current = mstWeight;
  savingsPctRef.current = savingsPct;

  const entranceCompletedRef = useRef<boolean>(false);

  const triggerTelemetryPulse = useCallback(() => {
    if (reduceMotion || !dialogRef.current) return;
    const rule = dialogRef.current.querySelector<HTMLElement>(".finale-rule-sweep");
    if (!rule) return;
    gsap.fromTo(
      rule,
      { xPercent: -100, autoAlpha: 0.9 },
      {
        xPercent: 220,
        autoAlpha: 0,
        duration: 0.95,
        ease: "power2.out",
        overwrite: "auto",
      },
    );
  }, [reduceMotion]);

  // Wait for self-hosted Bricolage Grotesque if not already loaded synchronously
  useEffect(() => {
    if (fontsReady || typeof document === "undefined" || !("fonts" in document)) {
      return;
    }
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) {
        setFontsReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fontsReady]);

  // Manage document.title cleanly across mount/unmount
  useEffect(() => {
    prevTitleRef.current = document.title;
    document.title = "Thank You — GridSpan";
    return () => {
      if (prevTitleRef.current !== null) {
        document.title = prevTitleRef.current;
        prevTitleRef.current = null;
      }
    };
  }, []);

  // Open/close native top-layer <dialog> cleanly and await full CSS top-layer exit before unmount
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const token = ++lifecycleTokenRef.current;

    if (open) {
      dialog.removeAttribute("data-closing");
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    async function runExit() {
      if (!dialog) {
        onExited();
        return;
      }
      await closeDialogWithTransition(dialog);
      await waitForElementExitAnimations(dialog, 520);
      if (lifecycleTokenRef.current === token && !openRef.current) {
        onExited();
      }
    }

    void runExit();
  }, [open, onExited]);

  // Defensive dialog cleanup on final unmount
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  // Synchronized editorial typography, registration rule, and live counters reveal
  useEffect(() => {
    if (!fontsReady || !dialogRef.current) return;

    entranceCompletedRef.current = false;
    const rootDialog = dialogRef.current;
    const initialMst = mstWeightRef.current;
    const initialSavings = savingsPctRef.current;

    const mm = gsap.matchMedia();
    mm.add(
      {
        reduceMotion: "(prefers-reduced-motion: reduce)",
        animate: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const isReduced = Boolean(context.conditions?.reduceMotion);
        const root = dialogRef.current;
        if (!root) return;

        if (mstCounterRef.current) {
          mstCounterRef.current.textContent = formatWeight(initialMst);
        }
        if (savingsCounterRef.current) {
          savingsCounterRef.current.textContent = `${initialSavings}%`;
        }

        if (isReduced) {
          root.setAttribute("data-reveal", "static");
          gsap.set(".finale-laser-rule", { scaleX: 1, autoAlpha: 1 });
          gsap.set(
            [
              ".finale-kicker",
              ".finale-hero-title",
              ".finale-subtitle",
              ".finale-telemetry-strip",
              ".finale-close-btn",
            ],
            { clearProps: "opacity,visibility,transform,filter" },
          );
          entranceCompletedRef.current = true;
          return;
        }

        const splitTarget = root.querySelector<HTMLElement>(".finale-title-text");
        const split = splitTarget
          ? SplitText.create(splitTarget, {
              type: "chars,lines",
              mask: "lines",
              charsClass: "finale-title-char",
              aria: "auto",
            })
          : null;

        const tl = gsap.timeline({
          defaults: { ease: "power3.out" },
          onComplete: () => {
            entranceCompletedRef.current = true;
          },
        });

        tl.fromTo(
          ".finale-kicker",
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: 0.38, ease: "power3.out" },
          0.1,
        );

        if (split && split.chars.length > 0) {
          tl.fromTo(
            split.chars,
            {
              yPercent: 108,
              autoAlpha: 0,
            },
            {
              yPercent: 0,
              autoAlpha: 1,
              duration: 0.62,
              stagger: 0.022,
              ease: "power4.out",
              onComplete: () => {
                gsap.set(split.chars, { clearProps: "willChange,transform" });
                split.revert();
              },
            },
            0.16,
          );
        } else {
          tl.fromTo(
            ".finale-hero-title",
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: 0.5 },
            0.16,
          );
        }

        tl.fromTo(
          ".finale-subtitle",
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: 0.42, ease: "power3.out" },
          0.3,
        );

        tl.fromTo(
          ".finale-laser-rule",
          { scaleX: 0, autoAlpha: 0, transformOrigin: "50% 50%" },
          { scaleX: 1, autoAlpha: 1, duration: 0.48, ease: "power3.out" },
          0.36,
        );

        tl.fromTo(
          ".finale-telemetry-strip",
          { autoAlpha: 0, y: 12, scale: 0.985 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.48, ease: "power3.out" },
          0.42,
        );

        const hasDecimalPct = !Number.isInteger(initialSavings);
        const counterState = { cost: 0, pct: 0 };
        tl.to(
          counterState,
          {
            cost: initialMst,
            pct: initialSavings,
            duration: 0.85,
            ease: "power3.out",
            onUpdate: () => {
              if (mstCounterRef.current) {
                mstCounterRef.current.textContent = formatWeight(counterState.cost);
              }
              if (savingsCounterRef.current) {
                savingsCounterRef.current.textContent = hasDecimalPct
                  ? `${counterState.pct.toFixed(1)}%`
                  : `${Math.round(counterState.pct)}%`;
              }
            },
            onComplete: () => {
              if (mstCounterRef.current) {
                mstCounterRef.current.textContent = formatWeight(mstWeightRef.current);
              }
              if (savingsCounterRef.current) {
                savingsCounterRef.current.textContent = `${savingsPctRef.current}%`;
              }
            },
          },
          0.45,
        );

        tl.fromTo(
          ".finale-close-btn",
          { autoAlpha: 0, scale: 0.92 },
          { autoAlpha: 1, scale: 1, duration: 0.34 },
          0.38,
        );

        // Reveal DOM immediately after GSAP sets initial keyframe states (zero FOUC)
        root.setAttribute("data-reveal", "active");

        return () => {
          tl.kill();
          split?.revert();
        };
      },
      dialogRef,
    );

    return () => {
      rootDialog.setAttribute("data-reveal", reduceMotion ? "static" : "pending");
      mm.revert();
    };
  }, [fontsReady, externalReplayNonce, reduceMotion]);

  // Smoothly update counters if network metrics change live without re-triggering SplitText
  useEffect(() => {
    if (!entranceCompletedRef.current) return;
    if (mstCounterRef.current) {
      mstCounterRef.current.textContent = formatWeight(mstWeight);
    }
    if (savingsCounterRef.current) {
      savingsCounterRef.current.textContent = `${savingsPct}%`;
    }
  }, [mstWeight, savingsPct]);

  // Triggered rule sweep when remote pulse fires
  useEffect(() => {
    if (externalPulseNonce === 0) return;
    triggerTelemetryPulse();
  }, [externalPulseNonce, triggerTelemetryPulse]);

  const summaryLine = isConnected
    ? `Minimum-cost fiber-optic spanning backbone verified on ${presetName}.`
    : `Minimum-cost spanning forest across ${componentCount} clusters verified on ${presetName}.`;

  return (
    <dialog
      ref={dialogRef}
      className="finale-overlay"
      data-reveal={reduceMotion ? "static" : "pending"}
      aria-labelledby="finale-hero-heading"
      aria-describedby="finale-hero-subtitle"
      onCancel={(e) => {
        e.preventDefault();
        onRequestClose();
      }}
      onClose={() => {
        if (openRef.current) {
          onRequestClose();
        }
      }}
    >
      <FinaleCanvas3D
        nodes={nodes}
        edges={edges}
        mstEdgeIds={mstEdgeIds}
        algorithm={algorithm}
        startNodeId={startNodeId}
        reduceMotion={reduceMotion}
        paused={false}
        replayNonce={externalReplayNonce}
        pulseNonce={externalPulseNonce}
        onCanvasPulse={triggerTelemetryPulse}
      />

      <div className="finale-scrim" aria-hidden="true" />

      <button
        type="button"
        className="finale-close-btn"
        onClick={onRequestClose}
        aria-label="Close Thank You screen"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>

      <div className="finale-stage-layout">
        <header className="finale-header-band">
          <div className="finale-kicker">
            <span className="finale-kicker-dot" aria-hidden="true" />
            <span translate="no">GridSpan</span>
            <span className="finale-kicker-sep" aria-hidden="true">·</span>
            <span>CSM228 MST Finale</span>
          </div>

          <h1
            id="finale-hero-heading"
            className="finale-hero-title"
            aria-label="Thank You."
          >
            <span className="finale-title-text">Thank You.</span>
          </h1>

          <p id="finale-hero-subtitle" className="finale-subtitle">
            {summaryLine}
          </p>

          <div className="finale-laser-rule" aria-hidden="true">
            <span className="finale-rule-sweep" />
          </div>
        </header>

        <div className="finale-board-window" aria-hidden="true" />

        <footer className="finale-footer-band">
          <div className="finale-telemetry-strip" aria-label="Solved network summary">
            <div className="finale-metric-item">
              <span className="finale-metric-label">
                {isConnected ? "Spanning Tree" : "Spanning Forest"}
              </span>
              <strong className="finale-metric-val tabular">
                {nodes.length} {nodes.length === 1 ? "Hub" : "Hubs"} · {mstEdgeIds.length}{" "}
                {mstEdgeIds.length === 1 ? "Link" : "Links"}
              </strong>
            </div>
            <div className="finale-metric-item">
              <span className="finale-metric-label">Total Cost</span>
              <strong className="finale-metric-val tabular">
                {formatWeight(originalWeight)} → <span ref={mstCounterRef}>{formatWeight(mstWeight)}</span>
              </strong>
            </div>
            <div className="finale-metric-item finale-metric-item--accent">
              <span className="finale-metric-label">Cable Saved</span>
              <strong className="finale-metric-val tabular">
                <span ref={savingsCounterRef}>{savingsPct}%</span>
              </strong>
            </div>
          </div>
        </footer>
      </div>
    </dialog>
  );
}

export default FinaleOverlay;
