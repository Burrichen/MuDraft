import type { HealthState } from "./useHealth";

export function HealthStatus({
  state,
  compact = false,
}: {
  state: HealthState;
  compact?: boolean;
}) {
  const lines =
    state.kind === "checking"
      ? ["Checking storage…"]
      : state.kind === "ok"
        ? [
            `Version: ${state.report.appVersion}`,
            `Storage OK${state.report.profile === "development" ? " · dev" : ""}`,
          ]
        : [`Storage error: ${state.code}`];

  return (
    <div
      className="health"
      data-state={state.kind}
      role="status"
      title={state.kind === "ok" ? state.report.dataDir : undefined}
    >
      <span className="health-dot" aria-hidden="true" />
      <span className={compact ? "visually-hidden" : "health-detail"}>
        {lines.map((line) => (
          <span key={line} className="health-line">
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}
