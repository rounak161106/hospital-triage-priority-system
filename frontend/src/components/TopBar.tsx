import { useMemo, useRef } from "react";
import { Flip, gsap, prefersReducedMotion, useGSAP } from "../lib/gsapSetup";
import { AlgorithmId, PresetGrid } from "../types/mst";
import { FinaleIcon, GridBrandIcon, RemoteIcon } from "./Icons";
import { StudioSelect, StudioSelectOption } from "./StudioSelect";

interface TopBarProps {
  algorithm: AlgorithmId;
  onAlgorithmChange: (algo: AlgorithmId) => void;
  presets: PresetGrid[];
  selectedPresetId: string;
  onPresetChange: (presetId: string) => void;
  nodes: { id: string; label: string }[];
  startNodeId: string;
  onStartNodeChange: (nodeId: string) => void;
  showRemoteButton?: boolean;
  remoteCount?: number;
  onOpenRemoteDialog?: () => void;
  onPreloadFinale?: () => void;
  onOpenFinale?: () => void;
}

export function TopBar({
  algorithm,
  onAlgorithmChange,
  presets,
  selectedPresetId,
  onPresetChange,
  nodes,
  startNodeId,
  onStartNodeChange,
  showRemoteButton = false,
  remoteCount = 0,
  onOpenRemoteDialog,
  onPreloadFinale,
  onOpenFinale,
}: TopBarProps) {
  const switchRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<ReturnType<typeof Flip.getState> | null>(null);

  function selectAlgorithm(nextAlgo: AlgorithmId) {
    if (nextAlgo === algorithm) return;
    if (switchRef.current && !prefersReducedMotion()) {
      const pill = switchRef.current.querySelector(".algo-btn-pill");
      if (pill) {
        flipStateRef.current = Flip.getState(pill);
      }
    }
    onAlgorithmChange(nextAlgo);
  }

  useGSAP(
    () => {
      const state = flipStateRef.current;
      flipStateRef.current = null;
      if (!state || prefersReducedMotion() || !switchRef.current) return;
      const pill = switchRef.current.querySelector(".algo-btn-pill");
      if (!pill) return;
      gsap.killTweensOf(pill);
      Flip.from(state, {
        targets: pill,
        duration: 0.24,
        ease: "power3.inOut",
      });
    },
    { scope: switchRef, dependencies: [algorithm] },
  );

  const presetOptions = useMemo<StudioSelectOption[]>(() => {
    const opts: StudioSelectOption[] = presets.map((p) => ({
      value: p.id,
      label: p.name,
      sublabel: p.subtitle,
    }));
    if (selectedPresetId === "custom") {
      opts.push({
        value: "custom",
        label: "Custom Grid",
        sublabel: "Edited live topology",
      });
    }
    return opts;
  }, [presets, selectedPresetId]);

  const startHubOptions = useMemo<StudioSelectOption[]>(
    () =>
      nodes.map((node) => ({
        value: node.id,
        label: `${node.id} — ${node.label}`,
      })),
    [nodes],
  );

  return (
    <header className="top-bar">
      <div className="brand-group">
        <span className="brand-mark">
          <GridBrandIcon />
        </span>
        <div>
          <h1 className="brand-title" translate="no">
            GridSpan
          </h1>
          <p className="brand-domain">Telecom Fiber-Optic MST Optimizer</p>
        </div>
      </div>

      <div className="top-controls">
        <div ref={switchRef} className="algo-switch" role="group" aria-label="MST Algorithm">
          <button
            type="button"
            className="algo-btn"
            aria-pressed={algorithm === "prims"}
            onClick={() => selectAlgorithm("prims")}
          >
            {algorithm === "prims" ? (
              <span className="algo-btn-pill" data-flip-id="algo-active-pill" aria-hidden="true" />
            ) : null}
            <span>Prim&apos;s</span>
          </button>
          <button
            type="button"
            className="algo-btn"
            aria-pressed={algorithm === "kruskals"}
            onClick={() => selectAlgorithm("kruskals")}
          >
            {algorithm === "kruskals" ? (
              <span className="algo-btn-pill" data-flip-id="algo-active-pill" aria-hidden="true" />
            ) : null}
            <span>Kruskal&apos;s</span>
          </button>
        </div>

        <StudioSelect
          id="preset-select"
          label="Grid"
          value={selectedPresetId}
          options={presetOptions}
          onChange={onPresetChange}
        />

        {algorithm === "prims" ? (
          <StudioSelect
            id="start-hub-select"
            label="Start Hub"
            value={startNodeId}
            options={startHubOptions}
            onChange={onStartNodeChange}
            compact
            tabular
          />
        ) : null}

        {showRemoteButton && onOpenRemoteDialog ? (
          <button
            type="button"
            className={`remote-trigger-btn${remoteCount > 0 ? " is-paired" : ""}`}
            onClick={onOpenRemoteDialog}
            aria-label={
              remoteCount > 0
                ? `Wi-Fi Remote (${remoteCount} connected). Open pairing details`
                : "Pair Wi-Fi Presenter Remote"
            }
          >
            <RemoteIcon />
            <span>Remote</span>
            <span className="remote-trigger-status tabular" aria-hidden="true">
              {remoteCount > 0 ? remoteCount : "Wi-Fi"}
            </span>
          </button>
        ) : null}

        {onOpenFinale ? (
          <button
            type="button"
            className="finale-trigger-btn"
            onClick={onOpenFinale}
            onMouseEnter={onPreloadFinale}
            onFocus={onPreloadFinale}
            aria-label="End Demo — Launch Thank You Finale"
          >
            <FinaleIcon />
            <span>End Demo</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
