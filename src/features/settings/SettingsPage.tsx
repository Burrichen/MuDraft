import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { STATS_ENABLED } from "../../app/platform";
import { usePreferences } from "../../app/preferencesContext";
import { useIsMobile } from "../../app/useIsMobile";
import { useMobileLayout } from "../../app/useMobileLayout";
import { LayoutToggle } from "../../components/Filters";
import { PageHeader } from "../../components/PageHeader";
import { ErrorState, LoadingState } from "../../components/States";
import { checkHealth, type HealthReport } from "../../services/health";
import { startPagesFor, type StartPage } from "../../services/preferences";
import { ArtworkSettings } from "../artwork/ArtworkSettings";
import { DataSources } from "./AboutSettings";
import { ProfileSettings } from "./ProfileSettings";
import { MetadataSettings } from "./MetadataSettings";
import { ListeningSettings } from "../listening/ListeningSettings";
import { SyncSettings } from "../sync/SyncSettings";
import { VersionSettings } from "./VersionSettings";
import { TagManager } from "../tags/TagManager";

type Storage =
  | { kind: "loading" }
  | { kind: "ok"; report: HealthReport }
  | { kind: "error"; code: string; message: string };

function StorageFacts({ copyable = false }: { copyable?: boolean }) {
  const [state, setState] = useState<Storage>({ kind: "loading" });
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    let cancelled = false;
    checkHealth().then(
      (report) => {
        if (!cancelled) setState({ kind: "ok", report });
      },
      (err: unknown) => {
        if (cancelled) return;
        const code = typeof err === "object" && err && "code" in err ? String(err.code) : "unknown";
        setState({
          kind: "error",
          code,
          message: err instanceof Error ? err.message : String(err),
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <LoadingState label="Checking storage…" />;
  if (state.kind === "error") {
    return <ErrorState title="Storage problem" message={state.message} code={state.code} />;
  }
  const r = state.report;
  return (
    <dl className="facts">
      <dt>Data folder</dt>
      <dd>
        {r.dataDir}
        {copyable && (
          <>
            {" "}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                navigator.clipboard.writeText(r.dataDir).then(
                  () => {
                    setCopied("yes");
                  },
                  () => {
                    setCopied("no");
                  },
                );
              }}
            >
              Copy path
            </button>
            <span role="status" className="setting-hint">
              {copied === "yes" ? " Copied." : copied === "no" ? " Couldn’t copy." : ""}
            </span>
          </>
        )}
      </dd>
      <dt>Profile</dt>
      <dd>
        {r.profile === "development"
          ? "Development (separate from your real library)"
          : "Production"}
      </dd>
      <dt>Schema</dt>
      <dd>v{r.schemaVersion}</dd>
      <dt>SQLite</dt>
      <dd>{r.sqliteVersion}</dd>
    </dl>
  );
}

const START_LABEL: Record<StartPage, string> = {
  last: "The page you were last on",
  "/listen-list": "Listen List",
  "/next-up": "Next Up",
  "/collection": "Collection",
  "/stats": "Stats",
};

interface Category {
  id: string;
  label: string;
  hint: string;
  content: ReactNode;
}

export function SettingsPage() {
  const { prefs, update } = usePreferences();
  const mobile = useIsMobile();
  const [mobileLayout, setMobileLayout] = useMobileLayout();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const sidebarId = useId();
  const sidebarHint = useId();
  const startId = useId();
  const startPages = startPagesFor(STATS_ENABLED);

  if (mobile) {
    const startRow = (
      <div className="setting-row">
        <div className="setting-text">
          <label className="setting-label" htmlFor={startId}>
            Start page
          </label>
          <span className="setting-hint">Where MuDraft opens.</span>
        </div>
        <select
          id={startId}
          className="import-select"
          value={startPages.includes(prefs.startPage) ? prefs.startPage : "/listen-list"}
          onChange={(e) => {
            update({ startPage: e.target.value as StartPage });
          }}
        >
          {startPages.map((p) => (
            <option key={p} value={p}>
              {START_LABEL[p]}
            </option>
          ))}
        </select>
      </div>
    );
    // Desktop-only options (collapsing the sidebar, the desktop album layout) are left out.
    const categories: Category[] = [
      {
        id: "general",
        label: "General",
        hint: "Start page, listening",
        content: (
          <>
            {startRow}
            <ListeningSettings />
          </>
        ),
      },
      {
        id: "appearance",
        label: "Appearance and interface",
        hint: "How albums are shown",
        content: (
          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-label">Album layout on this phone</span>
              <span className="setting-hint">
                Used by Listen List and Collection here; your desktop layout is not changed.
              </span>
            </div>
            <LayoutToggle
              value={mobileLayout === "compact" ? "list" : "grid"}
              onChange={(l) => {
                setMobileLayout(l === "list" ? "compact" : "grid");
              }}
            />
          </div>
        ),
      },
      {
        id: "ratings",
        label: "Ratings",
        hint: "0 to 5 stars",
        content: (
          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-label">Rating scale</span>
              <span className="setting-hint">
                0 to 5 stars in half-star steps. Zero is a real rating; unrated stays unrated.
              </span>
            </div>
          </div>
        ),
      },
      {
        id: "tags",
        label: "Tags and genres",
        hint: "Your tags, MusicBrainz data",
        content: (
          <>
            <TagManager />
            <MetadataSettings />
          </>
        ),
      },
      {
        id: "artwork",
        label: "Artwork",
        hint: "Downloads and privacy",
        content: <ArtworkSettings />,
      },
      { id: "sync", label: "Synchronisation", hint: "GitHub sync", content: <SyncSettings /> },
      {
        id: "storage",
        label: "Storage and data",
        hint: "Profile file, data folder",
        content: (
          <>
            <ProfileSettings />
            <section className="panel section" aria-labelledby="settings-storage">
              <h2 id="settings-storage" className="section-title">
                Storage
              </h2>
              <StorageFacts copyable />
            </section>
          </>
        ),
      },
      {
        id: "about",
        label: "About MuDraft",
        hint: "Version, updates, data sources",
        content: (
          <>
            <VersionSettings />
            <DataSources />
          </>
        ),
      },
    ];
    const current = categories.find((c) => c.id === params.get("section"));
    if (!current) {
      return (
        <section className="settings-menu">
          <PageHeader title="Settings" />
          <ul className="more-list">
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/settings?section=${c.id}`}
                  state={{ fromMenu: true }}
                  className="more-row settings-category"
                >
                  <span className="settings-category-text">
                    <span>{c.label}</span>
                    <span className="setting-hint">{c.hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }
    const fromMenu = (location.state as { fromMenu?: boolean } | null)?.fromMenu === true;
    return (
      <section>
        <PageHeader
          title={current.label}
          back={{
            label: "Back to Settings",
            onBack: () => {
              if (fromMenu) void navigate(-1);
              else void navigate("/settings", { replace: true });
            },
          }}
        />
        <div className="settings-list">{current.content}</div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader title="Settings" />
      <div className="settings-list">
        <VersionSettings />
        <section className="panel section" aria-labelledby="settings-interface">
          <h2 id="settings-interface" className="section-title">
            Interface
          </h2>
          <div className="setting-row">
            <div className="setting-text">
              <label className="setting-label" htmlFor={startId}>
                Start page
              </label>
              <span className="setting-hint">Where MuDraft opens.</span>
            </div>
            <select
              id={startId}
              className="import-select"
              value={startPages.includes(prefs.startPage) ? prefs.startPage : "/listen-list"}
              onChange={(e) => {
                update({ startPage: e.target.value as StartPage });
              }}
            >
              {startPages.map((p) => (
                <option key={p} value={p}>
                  {START_LABEL[p]}
                </option>
              ))}
            </select>
          </div>
          <div className="setting-row">
            <div className="setting-text">
              <label className="setting-label" htmlFor={sidebarId}>
                Collapse sidebar
              </label>
              <span id={sidebarHint} className="setting-hint">
                Shows icons only. Narrow windows and high zoom always use the compact sidebar.
              </span>
            </div>
            <input
              id={sidebarId}
              type="checkbox"
              role="switch"
              className="switch"
              aria-describedby={sidebarHint}
              checked={prefs.sidebarCollapsed}
              onChange={(e) => {
                update({ sidebarCollapsed: e.target.checked });
              }}
            />
          </div>
          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-label">Album layout</span>
              <span className="setting-hint">Used by Listen List and Collection.</span>
            </div>
            <LayoutToggle
              value={prefs.albumLayout}
              onChange={(albumLayout) => {
                update({ albumLayout });
              }}
            />
          </div>
          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-label">Rating scale</span>
              <span className="setting-hint">
                0 to 5 stars in half-star steps. Zero is a real rating; unrated stays unrated.
              </span>
            </div>
          </div>
        </section>
        <ListeningSettings />
        <TagManager />
        <ArtworkSettings />
        <MetadataSettings />
        <ProfileSettings />
        <SyncSettings />
        <section className="panel section" aria-labelledby="settings-storage">
          <h2 id="settings-storage" className="section-title">
            Storage
          </h2>
          <StorageFacts />
        </section>
        <DataSources />
      </div>
    </section>
  );
}
