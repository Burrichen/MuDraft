import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/Button";
import {
  getSyncStatus,
  onSyncProgress,
  syncNow,
  type SyncProgress,
  type SyncStatus,
} from "../../services/sync";
import { NativeError } from "../../transport/native";
import { formatWhen, plural, progressText, recovery, summaryText } from "./syncText";

const SETTINGS = "/settings?section=sync";

type Notice =
  | { kind: "ok"; text: string }
  | { kind: "attention"; text: string }
  | { kind: "error"; title: string; advice: string; fix: boolean };

/**
 * One-tap sync for the More page. It only runs the everyday sync on a device that is already
 * set up. First syncs (which compare two libraries), conflicts and anything that needs a
 * decision go to Settings → Synchronisation, so a single tap can never overwrite data.
 */
export function QuickSync() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSyncStatus().then(
      (s) => {
        if (cancelled) return;
        setStatus(s);
        setLoadFailed(false);
      },
      () => {
        if (!cancelled) setLoadFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reload]);

  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    onSyncProgress(setProgress).then(
      (unlisten) => {
        if (gone) unlisten();
        else off = unlisten;
      },
      () => undefined,
    );
    return () => {
      gone = true;
      off?.();
    };
  }, []);

  const run = async () => {
    setBusy(true);
    setProgress(null);
    setNotice(null);
    try {
      const out = await syncNow({});
      if (out.status === "upToDate") {
        setNotice({ kind: "ok", text: "Up to date. Nothing to sync." });
      } else if (out.status === "synced") {
        const got = summaryText(out.received);
        const sent = summaryText(out.sent);
        setNotice({
          kind: "ok",
          text:
            [got ? `Received: ${got}.` : "", sent ? `Sent: ${sent}.` : ""]
              .filter(Boolean)
              .join(" ") || "Synced.",
        });
      } else if (out.status === "conflicts") {
        setNotice({
          kind: "attention",
          text: `${plural(out.conflicts.length, "change")} differ between this device and GitHub. Nothing was changed. Choose which to keep in Settings.`,
        });
      } else {
        setNotice({
          kind: "attention",
          text: "This sync needs your confirmation first. Nothing was changed. Continue in Settings.",
        });
      }
    } catch (err) {
      const e = err instanceof NativeError ? err : new NativeError("unknown", String(err));
      const r = recovery(e.code, e.message);
      setNotice({ kind: "error", title: r.title, advice: r.advice, fix: r.action !== "retry" });
    } finally {
      setBusy(false);
      setProgress(null);
      setReload((n) => n + 1);
    }
  };

  if (!status) {
    return loadFailed ? (
      <section className="quick-sync" aria-label="Sync">
        <p className="setting-hint">Couldn’t read the sync status.</p>
        <Link className="button button-secondary" to={SETTINGS}>
          Open sync settings
        </Link>
      </section>
    ) : null;
  }

  if (!status.configured || !status.hasToken) {
    return (
      <section className="quick-sync" aria-label="Sync">
        <p className="setting-hint">
          Keep your library in step across devices with a private GitHub repository.
        </p>
        <Link className="button button-primary quick-sync-button" to={SETTINGS}>
          Set up sync
        </Link>
      </section>
    );
  }

  if (!status.linked) {
    return (
      <section className="quick-sync" aria-label="Sync">
        <p className="setting-hint">
          This device hasn’t synced yet. The first sync compares both libraries, so you review it in
          Settings.
        </p>
        <Link className="button button-primary quick-sync-button" to={SETTINGS}>
          Finish setting up sync
        </Link>
      </section>
    );
  }

  const waiting = status.pendingLocalChanges === true;
  return (
    <section className="quick-sync" aria-label="Sync">
      <Button
        variant="primary"
        className="quick-sync-button"
        disabledReason={busy ? "Syncing…" : undefined}
        onClick={() => void run()}
      >
        {busy ? "Syncing…" : "Sync now"}
      </Button>
      <p className="setting-hint" role="status">
        {busy
          ? progressText(progress)
          : `Last synced: ${formatWhen(status.lastSyncedAt)}${waiting ? " · changes waiting to upload" : ""}`}
      </p>
      {notice?.kind === "ok" && (
        <p className="quick-sync-note" role="status">
          {notice.text}
        </p>
      )}
      {notice?.kind === "attention" && (
        <p className="quick-sync-note" role="alert">
          {notice.text} <Link to={SETTINGS}>Open sync settings</Link>
        </p>
      )}
      {notice?.kind === "error" && (
        <div className="match-note match-note-error" role="alert">
          <strong>{notice.title}.</strong> {notice.advice}{" "}
          {notice.fix && <Link to={SETTINGS}>Open sync settings</Link>}
        </div>
      )}
    </section>
  );
}
