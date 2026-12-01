import { useEffect, useRef } from "react";
import { AlgorithmId, RunTraceResponse, TraceStep } from "../types/mst";

interface InspectorPanelProps {
  algorithm: AlgorithmId;
  isSamplePreset: boolean;
  trace: RunTraceResponse | null;
  currentStep: TraceStep | null;
}

function formatWeight(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, "");
}

export function InspectorPanel({
  algorithm,
  isSamplePreset,
  trace,
  currentStep,
}: InspectorPanelProps) {
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (!activeRowRef.current) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    activeRowRef.current.scrollIntoView({
      block: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [currentStep?.index, algorithm]);

  const isComplete = currentStep?.action === "complete";
  const originalWeight = trace?.originalWeight ?? 0;
  const displayedMstWeight = isComplete
    ? (trace?.mstWeight ?? 0)
    : (currentStep?.mstWeightSoFar ?? 0);
  const finalMstWeight = trace?.mstWeight ?? 0;
  const finalSavings = trace?.savings ?? 0;
  const finalSavingsPct = trace?.savingsPct ?? 0;

  return (
    <aside className="inspector-rail" aria-label="Live data structure state and cost summary">
      <section className="cost-summary" aria-label="Network cost optimization summary">
        <h2 className="section-heading">
          <span>Network Cost Summary</span>
          <span className="ds-tag tabular">
            {trace ? (trace.isConnected ? "Connected" : `${trace.componentCount} Clusters`) : "Ready"}
          </span>
        </h2>

        <div className="cost-pair">
          <div className="cost-cell">
            <span className="cost-cell-label">Original Weight</span>
            <span className="cost-cell-value tabular">{formatWeight(originalWeight)}</span>
          </div>

          <div className="cost-cell cost-cell--mst">
            <span className="cost-cell-label">
              {isComplete ? "Resultant MST Weight" : "MST Weight (Live)"}
            </span>
            <span className="cost-cell-value tabular">{formatWeight(displayedMstWeight)}</span>
          </div>
        </div>

        <div className="savings-line">
          <span>
            {isComplete ? "Total Cable Saved" : "Target Optimal MST"}
          </span>
          <span className="savings-pill tabular">
            {isComplete
              ? `${formatWeight(finalSavings)} (${finalSavingsPct}%${isSamplePreset ? " sample" : ""})`
              : `${formatWeight(finalMstWeight)} (saves ${finalSavingsPct}%${isSamplePreset ? " sample" : ""})`}
          </span>
        </div>

        {trace && !trace.isConnected ? (
          <p className="forest-note">
            Disconnected grid detected by BFSQueue — computing Minimum Spanning Forest across{" "}
            {trace.componentCount} components.
          </p>
        ) : null}
      </section>

      <section className="ds-live-section" aria-label="Live algorithm data structure state">
        {algorithm === "prims" ? (
          <div className="ds-subblock">
            <h2 className="section-heading">
              <span>Indexed Binary Min-Heap</span>
              <span className="ds-tag tabular">
                {currentStep ? `${currentStep.heap.length} queued` : "0 queued"}
              </span>
            </h2>

            {currentStep && currentStep.heap.length > 0 ? (
              <table className="ds-table">
                <thead>
                  <tr>
                    <th scope="col">Idx</th>
                    <th scope="col">Hub</th>
                    <th scope="col">Key</th>
                    <th scope="col">Via</th>
                  </tr>
                </thead>
                <tbody>
                  {currentStep.heap.map((entry) => {
                    const isMin = entry.index === 0;
                    const isUpdated =
                      (currentStep.action === "decrease_key" || currentStep.action === "relax") &&
                      currentStep.nodeId === entry.nodeId;
                    const rowClass = isUpdated
                      ? "ds-row--active"
                      : isMin
                        ? "ds-row--accepted"
                        : "";
                    return (
                      <tr key={entry.nodeId} ref={isUpdated ? activeRowRef : undefined} className={rowClass}>
                        <td className="tabular">[{entry.index}]</td>
                        <td className="tabular">
                          <strong>{entry.nodeId}</strong>
                        </td>
                        <td className="tabular">{formatWeight(entry.priority)}</td>
                        <td className="tabular">
                          {entry.parentId ? `${entry.parentId} → ${entry.nodeId}` : "start"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="empty-ds-note">
                {isComplete
                  ? "Min-Heap empty — all reachable hubs have joined the Minimum Spanning Tree."
                  : "Press Play or Step Forward to inspect frontier keys and O(log V) decrease_key updates."}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="ds-subblock">
              <h2 className="section-heading">
                <span>Disjoint Set Components</span>
                <span className="ds-tag tabular">
                  {currentStep ? `${currentStep.components.length} sets` : "0 sets"}
                </span>
              </h2>

              {currentStep && currentStep.components.length > 0 ? (
                <div className="dsu-groups">
                  {currentStep.components.map((group) => (
                    <div key={group.root} className="dsu-group-pill tabular">
                      <span className="dsu-root-badge">R:{group.root}</span>
                      <span>{"{" + group.members.join(", ") + "}"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-ds-note">Disjoint sets appear here once Kruskal&apos;s starts.</p>
              )}
            </div>

            <div className="ds-subblock">
              <h2 className="section-heading">
                <span>Sorted Edges (MergeSort)</span>
                <span className="ds-tag tabular">
                  {currentStep ? `${currentStep.sortedEdges.length} links` : "0 links"}
                </span>
              </h2>

              {currentStep && currentStep.sortedEdges.length > 0 ? (
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Link</th>
                      <th scope="col">Cost</th>
                      <th scope="col">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentStep.sortedEdges.map((row) => {
                      const rowClass =
                        row.status === "active"
                          ? "ds-row--active"
                          : row.status === "accepted"
                            ? "ds-row--accepted"
                            : row.status === "rejected"
                              ? "ds-row--rejected"
                              : "";
                      const isFocusRow = row.status === "active" || currentStep?.edgeId === row.edgeId;
                      const stateLabel =
                        row.status === "accepted"
                          ? "MST"
                          : row.status === "rejected"
                            ? "Cycle"
                            : row.status === "active"
                              ? "Check"
                              : "Queue";
                      return (
                        <tr key={row.edgeId} ref={isFocusRow ? activeRowRef : undefined} className={rowClass}>
                          <td className="tabular">{row.rank}</td>
                          <td className="tabular">
                            {row.u} – {row.v}
                          </td>
                          <td className="tabular">{formatWeight(row.weight)}</td>
                          <td>
                            <span className={`state-chip state-chip--${row.status}`}>
                              {stateLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}
            </div>
          </>
        )}
      </section>
    </aside>
  );
}
