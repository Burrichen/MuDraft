import { useId, type ReactNode } from "react";

/**
 * A compact expandable section: a full-width header (title, a hint about what's inside, and
 * a chevron) over a body. The body stays mounted while closed, only hidden, so editors and
 * portals inside it keep their state.
 */
export function Collapsible({
  title,
  hint,
  open,
  onToggle,
  children,
}: {
  title: string;
  hint?: string | undefined;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <section className="ap-collapsible" data-open={open}>
      <h2 className="ap-collapsible-title">
        <button
          type="button"
          className="ap-collapsible-head"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => {
            onToggle(!open);
          }}
        >
          <span className="ap-collapsible-text">
            <span>{title}</span>
            {hint && <span className="setting-hint">{hint}</span>}
          </span>
          <span className="ap-chevron" aria-hidden="true">
            {open ? "▴" : "▾"}
          </span>
        </button>
      </h2>
      <div id={bodyId} className="ap-collapsible-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
