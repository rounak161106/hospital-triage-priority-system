import { useEffect, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { Flip } from "gsap/Flip";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(
  useGSAP,
  DrawSVGPlugin,
  MorphSVGPlugin,
  MotionPathPlugin,
  Flip,
  SplitText,
  ScrambleTextPlugin,
);

export {
  DrawSVGPlugin,
  Flip,
  MorphSVGPlugin,
  MotionPathPlugin,
  ScrambleTextPlugin,
  SplitText,
  gsap,
  useGSAP,
};

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function resetSvgTransformProps(
  selectorOrTargets: string | Element | Array<Element | null | undefined>,
  scope?: Element | null,
): void {
  const elements =
    typeof selectorOrTargets === "string"
      ? gsap.utils.toArray<Element>(selectorOrTargets, scope ?? undefined)
      : Array.isArray(selectorOrTargets)
        ? selectorOrTargets.filter((el): el is Element => Boolean(el))
        : [selectorOrTargets];

  for (const el of elements) {
    gsap.killTweensOf(el);
    gsap.set(el, { clearProps: "x,y,scale,scaleX,scaleY,rotation,transform" });
    el.removeAttribute("transform");
    el.removeAttribute("data-svg-origin");
  }
}

export interface StepMotionTiming {
  scale: number;
  drawDuration: number;
  probeDuration: number;
  pulseDuration: number;
  rejectDuration: number;
  flipDuration: number;
  completeDuration: number;
}

/**
 * Computes GSAP durations strictly inside the active playback interval so
 * animations never clip mid-flight at high playback speeds (up to 2.5x).
 */
export function computeStepMotionTiming(speed: number): StepMotionTiming {
  const safeSpeed = Math.max(0.5, Math.min(2.5, speed || 1));
  const scale = Math.min(1.15, Math.max(0.32, 1 / safeSpeed));
  return {
    scale,
    drawDuration: Number((0.32 * scale).toFixed(3)),
    probeDuration: Number((0.52 * scale).toFixed(3)),
    pulseDuration: Number((0.38 * scale).toFixed(3)),
    rejectDuration: Number((0.28 * scale).toFixed(3)),
    flipDuration: Number((0.26 * scale).toFixed(3)),
    completeDuration: Number((0.46 * Math.max(0.48, scale)).toFixed(3)),
  };
}

let cachedDisplayTransitionSupport: boolean | undefined;

export function canTransitionDisplay(): boolean {
  if (cachedDisplayTransitionSupport !== undefined) {
    return cachedDisplayTransitionSupport;
  }
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === "block";
  probe.remove();
  return cachedDisplayTransitionSupport;
}

export function supportsTopLayerExit(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
}

export async function waitForElementExitAnimations(
  element: Element | null,
  timeoutMs = 520,
): Promise<void> {
  if (!element || prefersReducedMotion() || typeof element.getAnimations !== "function") {
    return;
  }
  if (typeof window !== "undefined") {
    void window.getComputedStyle(element).opacity;
  }
  const animations = element.getAnimations({ subtree: true });
  if (animations.length === 0) return;
  await Promise.race([
    Promise.allSettled(animations.map((anim) => anim.finished)),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export async function closeDialogWithTransition(dialog: HTMLDialogElement | null): Promise<void> {
  if (!dialog || !dialog.open) return;

  if (!prefersReducedMotion() && !supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    const animations = typeof dialog.getAnimations === "function"
      ? dialog.getAnimations({ subtree: true })
      : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((anim) => anim.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, 460)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }

  if (dialog.open) {
    dialog.close();
  }
}
