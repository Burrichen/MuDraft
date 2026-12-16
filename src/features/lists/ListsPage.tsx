import { useEffect, useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useIsMobile } from "../../app/useIsMobile";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { ProgressBar } from "../../components/ProgressBar";
import { EmptyState, ErrorState, LoadingState } from "../../components/States";
import { useLibraryVersion } from "../../services/libraryEvents";
import { createList, isNtsList, listLists, type ListSummary } from "../../services/lists";
import { ActionSheet, MenuButton } from "../library/ActionSheet";
import { ImportListDialog } from "./ImportListDialog";
import { NameListDialog } from "./ListDialogs";
import "./lists.css";

type Load =
  | { kind: "loading" }
  | { kind: "error"; code: string; message: string }
  | { kind: "ready"; lists: ListSummary[] };

function errorInfo(err: unknown) {
  const code = typeof err === "object" && err && "code" in err ? String(err.code) : "unknown";
  return { code, message: err instanceof Error ? err.message : String(err) };
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function ListCard({ list, from }: { list: ListSummary; from: string }) {
  const { total, listened, onListenList, tracks } = list.progress;
  return (
    <li>
      <Link className="list-card" to={`/lists/${list.id}`} state={{ from }}>
        <span className="list-card-title">{list.name}</span>
        <span className="list-muted">
          {total - tracks > 0 || tracks === 0
            ? `${String(total - tracks)} album${total - tracks === 1 ? "" : "s"}`
            : null}
          {total - tracks > 0 && tracks > 0 && " · "}
          {tracks > 0 && `${String(tracks)} track${tracks === 1 ? "" : "s"}`}
          {list.sourceUrl && ` · from ${host(list.sourceUrl)}`}
        </span>
        {total > 0 && <ProgressBar label="Listened" value={listened} max={total} />}
        {onListenList > 0 && (
          <span className="list-muted">{onListenList} more on your Listen List</span>
        )}
      </Link>
    </li>
  );
}

/** A collapsible group of lists, such as the lists imported from NTS. */
function ListSection({
  title,
  lists,
  from,
}: {
  title: string;
  lists: ListSummary[];
  from: string;
}) {
  const [expanded, setExpanded] = useState(true);
  const panelId = useId();
  return (
    <section className="lists-section" aria-label={`${title} lists`}>
      <h2 className="lists-section-title">
        <button
          type="button"
          className="lists-section-toggle"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => {
            setExpanded((e) => !e);
          }}
        >
          <span className="lists-section-chevron" aria-hidden="true">
            {expanded ? "▾" : "▸"}
          </span>
          {title}
          <span className="list-muted"> ({lists.length})</span>
        </button>
      </h2>
      <ul id={panelId} className="lists-grid" aria-label={title} hidden={!expanded}>
        {lists.map((list) => (
          <ListCard key={list.id} list={list} from={from} />
        ))}
      </ul>
    </section>
  );
}

/** Lists from NTS get their own collapsible section; every other list stays at the top. */
function ListGroups({ lists, from }: { lists: ListSummary[]; from: string }) {
  const nts = lists.filter(isNtsList);
  const others = lists.filter((l) => !isNtsList(l));
  return (
    <>
      {others.length > 0 && (
        <ul className="lists-grid" aria-label="Lists">
          {others.map((list) => (
            <ListCard key={list.id} list={list} from={from} />
          ))}
        </ul>
      )}
      {nts.length > 0 && <ListSection title="NTS" lists={nts} from={from} />}
    </>
  );
}

/** Every list, each with how much of it is in the Collection. */
export function ListsPage() {
  const version = useLibraryVersion();
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState<{
    kind: "new" | "import" | "playlist" | null;
    nonce: number;
  }>({
    kind: null,
    nonce: 0,
  });

  useEffect(() => {
    let cancelled = false;
    listLists().then(
      (lists) => {
        if (!cancelled) setLoad({ kind: "ready", lists });
      },
      (err: unknown) => {
        if (!cancelled) setLoad({ kind: "error", ...errorInfo(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [version, retry]);

  const show = (kind: "new" | "import" | "playlist") => {
    setDialog((d) => ({ kind, nonce: d.nonce + 1 }));
  };
  const close = () => {
    setDialog((d) => ({ ...d, kind: null }));
  };
  const open = (id: string) => {
    void navigate(`/lists/${id}`, { state: { from: location.pathname } });
  };

  const actions = mobile ? (
    <>
      <Button
        variant="primary"
        onClick={() => {
          show("new");
        }}
      >
        New list
      </Button>
      <MenuButton
        label="More list actions"
        expanded={menu}
        onOpen={() => {
          setMenu(true);
        }}
      />
    </>
  ) : (
    <>
      <Button
        onClick={() => {
          show("import");
        }}
      >
        Import from web page
      </Button>
      <Button
        onClick={() => {
          show("playlist");
        }}
      >
        Import Spotify playlist
      </Button>
      <Button
        variant="primary"
        onClick={() => {
          show("new");
        }}
      >
        New list
      </Button>
    </>
  );

  return (
    <section>
      <PageHeader
        title="Lists"
        {...(mobile
          ? {}
          : {
              description: "Curated album lists. Albums in your Collection count as listened to.",
            })}
        actions={actions}
      />
      <ActionSheet
        open={menu}
        title="Lists"
        actions={[
          {
            key: "import",
            label: "Import from web page",
            onSelect: () => {
              show("import");
            },
          },
        ]}
        onClose={() => {
          setMenu(false);
        }}
      />
      {load.kind === "loading" && <LoadingState label="Loading lists…" />}
      {load.kind === "error" && (
        <ErrorState
          title="Couldn’t load lists"
          message={load.message}
          code={load.code}
          onRetry={() => {
            setRetry((n) => n + 1);
          }}
        />
      )}
      {load.kind === "ready" &&
        (load.lists.length === 0 ? (
          <EmptyState
            icon="lists"
            title="No lists yet"
            description="Make a list of albums to work through, or import a ranked list such as Pitchfork’s 100 best indie rock albums from its web page."
          />
        ) : (
          <ListGroups lists={load.lists} from={location.pathname} />
        ))}
      <NameListDialog
        key={`new-${String(dialog.nonce)}`}
        open={dialog.kind === "new"}
        onClose={close}
        title="New list"
        confirmLabel="Create list"
        onSubmit={async (name) => {
          open(await createList(name, null));
        }}
      />
      <ImportListDialog
        key={`import-${String(dialog.nonce)}`}
        open={dialog.kind === "import"}
        onClose={close}
        onImported={(id) => {
          close();
          open(id);
        }}
      />
      <ImportListDialog
        key={`playlist-${String(dialog.nonce)}`}
        source="playlist"
        open={dialog.kind === "playlist"}
        onClose={close}
        onImported={(id) => {
          close();
          open(id);
        }}
      />
    </section>
  );
}
