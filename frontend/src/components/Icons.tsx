import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsapSetup";

const PLAY_LEFT_D = "M6 4.75L12.75 8.38L12.75 15.62L6 19.25Z";
const PLAY_RIGHT_D = "M12.75 8.38L19.5 12L12.75 15.62Z";

const PAUSE_LEFT_D = "M6 4.5L10.5 4.5L10.5 19.5L6 19.5Z";
const PAUSE_RIGHT_D = "M13.5 4.5L18 4.5L18 19.5L13.5 19.5Z";

export function GridBrandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="12" r="2.25" />
      <circle cx="12" cy="5" r="2.25" />
      <circle cx="19" cy="12" r="2.25" />
      <circle cx="12" cy="19" r="2.25" />
      <path d="M6.8 10.2Q9 7 10.2 6.8M13.8 6.8Q17 9 17.2 10.2M6.8 13.8Q9 17 10.2 17.2" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlayPauseMorphIcon({ isPlaying }: { isPlaying: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const leftRef = useRef<SVGPathElement>(null);
  const rightRef = useRef<SVGPathElement>(null);
  const mountedRef = useRef(false);

  useGSAP(
    () => {
      if (!leftRef.current || !rightRef.current) return;
      const targetLeft = isPlaying ? PAUSE_LEFT_D : PLAY_LEFT_D;
      const targetRight = isPlaying ? PAUSE_RIGHT_D : PLAY_RIGHT_D;

      if (!mountedRef.current || prefersReducedMotion()) {
        mountedRef.current = true;
        gsap.set(leftRef.current, { attr: { d: targetLeft } });
        gsap.set(rightRef.current, { attr: { d: targetRight } });
        return;
      }

      gsap.to(leftRef.current, {
        duration: 0.22,
        ease: "power2.inOut",
        morphSVG: { shape: targetLeft },
        overwrite: "auto",
      });
      gsap.to(rightRef.current, {
        duration: 0.22,
        ease: "power2.inOut",
        morphSVG: { shape: targetRight },
        overwrite: "auto",
      });
    },
    { scope: svgRef, dependencies: [isPlaying] },
  );

  return (
    <svg ref={svgRef} width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path ref={leftRef} d={isPlaying ? PAUSE_LEFT_D : PLAY_LEFT_D} />
      <path ref={rightRef} d={isPlaying ? PAUSE_RIGHT_D : PLAY_RIGHT_D} />
    </svg>
  );
}

export function StepBackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 5v14" />
      <path d="m18 5-9 7 9 7V5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function StepForwardIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 5v14" />
      <path d="m6 5 9 7-9 7V5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ResetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

export function PointerIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4 4 7 16 2.6-6.4L20 11 4 4Z" />
    </svg>
  );
}

export function SetStartIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

export function AddNodeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6" />
      <path d="M19 15v6M16 18h6" />
    </svg>
  );
}

export function ConnectLinkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="6" r="3" />
      <path d="M8.3 15.7Q12 12 15.7 8.3" />
    </svg>
  );
}

export function LayoutResetIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7v4h4" />
      <path d="M4 11a8 8 0 1 1 2.3 5.7" />
    </svg>
  );
}

export function ChevronDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

export function TableViewIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 10v10" />
    </svg>
  );
}

export function TreeViewIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="5" r="2.25" />
      <circle cx="6" cy="18" r="2.25" />
      <circle cx="18" cy="18" r="2.25" />
      <path d="M10.8 6.9 7.2 15.9M13.2 6.9l3.6 9" />
    </svg>
  );
}

export function StateCheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>
  );
}

export function StateCrossIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 7 7 17M7 7l10 10" />
    </svg>
  );
}

export function StatePulseIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

export function RemoteIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="4" width="10" height="16" rx="2.5" />
      <path d="M11 17h2" />
      <path d="M4.5 9.5a8.5 8.5 0 0 1 0-5M19.5 9.5a8.5 8.5 0 0 0 0-5" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function JumpEndIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 5v14M6 6l6 6-6 6" />
      <path d="M12 6l6 6-6 6" />
    </svg>
  );
}

export function WifiIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
      <path d="M1.42 9a16 16 0 0 1 21.16 0" />
      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
      <circle cx="12" cy="19.5" r="1" fill="currentColor" />
    </svg>
  );
}

export function FinaleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <circle cx="12" cy="12" r="7.5" strokeDasharray="3 3" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
    </svg>
  );
}
