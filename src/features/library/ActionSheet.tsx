import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { Icon } from "../../components/Icon";

export interface SheetAction {
  key: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  /** Unavailable: stays in the list with this reason shown as text, and does nothing. */
  disabledReason?: string | undefined;
}

/** The ⋮ button that opens an action sheet (44px target). */
export function MenuButton({
  label,
  expanded = false,
  onOpen,
}: {
  label: string;
  expanded?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="album-menu-button"
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={onOpen}
    >
      <Icon name="more" size={22} />
    </button>
  );
}

/**
 * Secondary actions as a bottom sheet on a phone, so rows and headers don't carry a row of
 * buttons. The sheet closes before an action runs so a dialog it opens takes focus cleanly.
 */
export function ActionSheet({
  open,
  title,
  subtitle,
  link,
  actions,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  link?: { to: string; label: string; from: string };
  actions: readonly SheetAction[];
  onClose: () => void;
}) {
  return (
    <Dialog open={open} title={title} size="sheet" onClose={onClose}>
      <div className="action-sheet">
        {subtitle && <p className="action-sheet-sub">{subtitle}</p>}
        <ul className="action-list">
          {link && (
            <li>
              <Link className="action-row" to={link.to} state={{ from: link.from }}>
                {link.label}
              </Link>
            </li>
          )}
          {actions.map((a) => (
            <li key={a.key}>
              <button
                type="button"
                className="action-row"
                data-danger={a.danger || undefined}
                aria-disabled={a.disabledReason !== undefined || undefined}
                onClick={() => {
                  if (a.disabledReason !== undefined) return;
                  onClose();
                  a.onSelect();
                }}
              >
                {a.label}
              </button>
              {a.disabledReason !== undefined && (
                <p className="action-reason">{a.disabledReason}</p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
