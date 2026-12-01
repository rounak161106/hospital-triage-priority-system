import { useCallback, useEffect, useRef, useState } from "react";
import {
  DrawSVGPlugin,
  SplitText,
  closeDialogWithTransition,
  gsap,
  usePrefersReducedMotion,
} from "../lib/gsapSetup";
import type { AlgorithmId, GraphEdge, GraphNode } from "../types/mst";
import { FinaleCanvas3D } from "./FinaleCanvas3D";

export interface FinaleOverlayProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  mstEdgeIds: string[];
  algorithm: AlgorithmId;
  startNodeId: string;
  externalReplayNonce: number;
  externalPulseNonce: number;
  onClose: () => void;
}

/**
 * Native top-layer <dialog> closing sequence driven by GSAP timelines,
 * SplitText kinetic typography, and the autonomous 3D optical crown morph.
 */
export function FinaleOverlay({
  nodes,
  edges,
  mstEdgeIds,
  algorithm,
  startNodeId,
  externalReplayNonce,
  externalPulseNonce,
  onClose,
}: FinaleOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const reduceMotion = usePrefersReducedMotion();
  const [fontsReady, setFontsReady] = useState<boolean>(
    () => typeof document === "undefined" || !("fonts" in document),
  );

  const handleRequestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onClose();
      return;
    }
    void closeDialogWithTransition(dialog).then(() => {
      onClose();
    });
  }, [onClose]);

  // Wait for self-hosted Bricolage Grotesque before SplitText character metrics.
  useEffect(() => {
    if (typeof document === "undefined" || !("fonts" in document)) {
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
  }, []);

  // Open as native modal top-layer dialog on mount (manages inertness, Esc, and focus restoration).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }, []);

  // Synchronized reticle, SplitText reveal, and scanning laser underline via gsap.matchMedia().
  useEffect(() => {
    if (!fontsReady || !dialogRef.current) return;
    void DrawSVGPlugin;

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

        if (isReduced) {
          gsap.set(".finale-orbit-arc", { drawSVG: "100%" });
          gsap.set(".finale-laser-rule", { scaleX: 1, autoAlpha: 1 });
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

        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

        tl.fromTo(
          ".finale-crest-svg",
          { autoAlpha: 0, scale: 0.84 },
          { autoAlpha: 1, scale: 1, duration: 0.78, ease: "power2.out" },
          0.22,
        );

        tl.fromTo(
          ".finale-orbit-arc",
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.9, stagger: 0.14, ease: "power2.inOut" },
          0.26,
        );

        tl.fromTo(
          ".finale-wordmark",
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: 0.45 },
          0.38,
        );

        if (split && split.chars.length > 0) {
          tl.fromTo(
            split.chars,
            {
              yPercent: 108,
              autoAlpha: 0,
              fontVariationSettings: '"wght" 360',
            },
            {
              yPercent: 0,
              autoAlpha: 1,
              fontVariationSettings: '"wght" 780',
              duration: 0.72,
              stagger: 0.03,
              ease: "power4.out",
              onComplete: () => {
                split.revert();
              },
            },
            0.44,
          );
        }

        tl.fromTo(
          ".finale-laser-rule",
          { scaleX: 0, autoAlpha: 0, transformOrigin: "50% 50%" },
          { scaleX: 1, autoAlpha: 1, duration: 0.62, ease: "power3.out" },
          0.82,
        );

        tl.fromTo(
          ".finale-close-btn",
          { autoAlpha: 0, scale: 0.9 },
          { autoAlpha: 1, scale: 1, duration: 0.4 },
          0.9,
        );

        const spinTween = gsap.to(".finale-crest-spin", {
          rotation: 360,
          duration: 42,
          repeat: -1,
          ease: "none",
          transformOrigin: "50% 50%",
        });

        const sparkTween = gsap.fromTo(
          ".finale-laser-spark",
          { xPercent: -100, autoAlpha: 0.25 },
          {
            xPercent: 420,
            autoAlpha: 1,
            duration: 2.6,
            repeat: -1,
            repeatDelay: 0.9,
            ease: "power2.inOut",
          },
        );

        return () => {
          tl.kill();
          spinTween.kill();
          sparkTween.kill();
          split?.revert();
        };
      },
      dialogRef,
    );

    return () => mm.revert();
  }, [fontsReady, externalReplayNonce]);

  // Remote-triggered radial pulse shockwave
  useEffect(() => {
    if (reduceMotion || externalPulseNonce === 0 || !dialogRef.current) return;
    const ring = dialogRef.current.querySelector<SVGElement>(".finale-shockwave-ring");
    if (!ring) return;
    gsap.fromTo(
      ring,
      { autoAlpha: 0.82, scale: 0.5, transformOrigin: "50% 50%" },
      {
        autoAlpha: 0,
        scale: 1.65,
        duration: 1.0,
        ease: "power3.out",
        overwrite: "auto",
      },
    );
  }, [externalPulseNonce, reduceMotion]);

  return (
    <dialog
      ref={dialogRef}
      className="finale-overlay"
      aria-labelledby="finale-hero-heading"
      onCancel={(e) => {
        e.preventDefault();
        handleRequestClose();
      }}
      onClose={onClose}
    >
      <FinaleCanvas3D
        nodes={nodes}
        edges={edges}
        mstEdgeIds={mstEdgeIds}
        algorithm={algorithm}
        startNodeId={startNodeId}
        reduceMotion={reduceMotion}
        replayNonce={externalReplayNonce}
        pulseNonce={externalPulseNonce}
      />

      <div className="finale-scrim" aria-hidden="true" />

      <button
        type="button"
        className="finale-close-btn"
        onClick={handleRequestClose}
        aria-label="Return to Grid"
        title="Return to Grid (Esc)"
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

      <div className="finale-center-stage">
        <svg
          className="finale-crest-svg"
          viewBox="0 0 360 360"
          aria-hidden="true"
        >
          <g className="finale-crest-spin">
            <circle
              className="finale-orbit-arc"
              cx="180"
              cy="180"
              r="146"
              fill="none"
              stroke="rgba(52, 211, 153, 0.16)"
              strokeWidth="1"
              strokeDasharray="6 12"
            />
            <circle
              className="finale-orbit-arc"
              cx="180"
              cy="180"
              r="118"
              fill="none"
              stroke="rgba(245, 158, 11, 0.14)"
              strokeWidth="1"
              strokeDasharray="3 14"
            />
          </g>
          <circle
            className="finale-shockwave-ring"
            cx="180"
            cy="180"
            r="124"
            fill="none"
            stroke="rgba(251, 191, 36, 0.65)"
            strokeWidth="1.8"
          />
        </svg>

        <span className="finale-wordmark" translate="no">
          GridSpan
        </span>

        <h1
          id="finale-hero-heading"
          className="finale-hero-title"
          aria-label="Thank You."
        >
          <span className="finale-title-text">Thank You.</span>
        </h1>

        <div className="finale-laser-rule" aria-hidden="true">
          <span className="finale-laser-spark" />
        </div>
      </div>
    </dialog>
  );
}

export default FinaleOverlay;
