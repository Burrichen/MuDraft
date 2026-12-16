import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import type { AlbumSummary } from "../../components/AlbumCard";
import { Dialog } from "../../components/Dialog";
import { Icon } from "../../components/Icon";

export interface AlbumAction {
  key: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

/** The ⋮ button on a phone row or tile. */
export function AlbumMenuButton({
  title,
  expanded,
  onOpen,
}: {
  title: string;
  expanded: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="album-menu-button"
      aria-label={`Actions for ${title}`}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={onOpen}
    >
      <Icon name="more" size={22} />
    </button>
  );
}

/**
 * Secondary album actions as a bottom sheet, so no row carries a row of buttons. The caller
 * lists only the actions that apply to the album's state; the sheet closes before an action
 * runs so a dialog it opens (tags, remove) takes focus cleanly.
 */
export function AlbumActionSheet({
  album,
  actions,
  onClose,
}: {
  album: AlbumSummary | null;
  actions: readonly AlbumAction[];
  onClose: () => void;
}): ReactNode {
  const location = useLocation();
  const artist = album?.artists.map((a) => a.name).join(", ") ?? "";
  return (
    <Dialog open={album !== null} title={album?.title ?? "Album"} size="sheet" onClose={onClose}>
      {album && (
        <div className="action-sheet">
          <p className="action-sheet-sub">{artist || "Unknown artist"}</p>
          <ul className="action-list">
            <li>
              <Link
                className="action-row"
                to={`/albums/${album.albumId}`}
                state={{ from: location.pathname }}
              >
                Open album
              </Link>
            </li>
            {actions.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  className="action-row"
                  data-danger={a.danger || undefined}
                  onClick={() => {
                    onClose();
                    a.onSelect();
                  }}
                >
                  {a.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
