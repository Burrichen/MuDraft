import { useEffect, useState } from "react";
import { checkHealth, type HealthReport } from "../services/health";
import { showErrorDialog } from "../transport/dialogs";

export type HealthState =
  | { kind: "checking" }
  | { kind: "ok"; report: HealthReport }
  | { kind: "error"; code: string; message: string };

/** Checks storage once per mount; the Shell owns it so it runs whichever navigation shows. */
export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    checkHealth().then(
      (report) => {
        if (!cancelled) setState({ kind: "ok", report });
      },
      (err: unknown) => {
        if (cancelled) return;
        const code = typeof err === "object" && err && "code" in err ? String(err.code) : "unknown";
        const message = err instanceof Error ? err.message : String(err);
        setState({ kind: "error", code, message });
        void showErrorDialog("MuDraft storage problem", `${message} (${code})`).catch(() => {
          // Dialog failure must not hide the inline status.
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
