import { AlgorithmId, PresetGrid } from "../types/mst";
import { GridBrandIcon } from "./Icons";

interface TopBarProps {
  algorithm: AlgorithmId;
  onAlgorithmChange: (algo: AlgorithmId) => void;
  presets: PresetGrid[];
  selectedPresetId: string;
  onPresetChange: (presetId: string) => void;
  nodes: { id: string; label: string }[];
  startNodeId: string;
  onStartNodeChange: (nodeId: string) => void;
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
}: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="brand-group">
        <span className="brand-mark">
          <GridBrandIcon />
        </span>
        <div>
          <h1 className="brand-title">GridSpan</h1>
          <p className="brand-domain">Telecom Fiber-Optic MST Optimizer</p>
        </div>
      </div>

      <div className="top-controls">
        <div className="algo-switch" role="group" aria-label="MST Algorithm">
          <button
            type="button"
            className="algo-btn"
            aria-pressed={algorithm === "prims"}
            onClick={() => onAlgorithmChange("prims")}
          >
            Prim&apos;s
          </button>
          <button
            type="button"
            className="algo-btn"
            aria-pressed={algorithm === "kruskals"}
            onClick={() => onAlgorithmChange("kruskals")}
          >
            Kruskal&apos;s
          </button>
        </div>

        <label className="control-field" htmlFor="preset-select">
          <span className="control-label">Grid</span>
          <select
            id="preset-select"
            className="select-control"
            value={selectedPresetId}
            onChange={(e) => onPresetChange(e.target.value)}
          >
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
            {selectedPresetId === "custom" ? (
              <option value="custom">Custom Grid</option>
            ) : null}
          </select>
        </label>

        {algorithm === "prims" ? (
          <label className="control-field" htmlFor="start-hub-select">
            <span className="control-label">Start Hub</span>
            <select
              id="start-hub-select"
              className="select-control tabular"
              value={startNodeId}
              onChange={(e) => onStartNodeChange(e.target.value)}
            >
              {nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.id} — {node.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </header>
  );
}
