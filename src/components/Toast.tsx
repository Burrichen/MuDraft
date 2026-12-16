import { useEffect } from "react";

/**
 * A brief, polite confirmation that doesn't move the page. It sits at the bottom of the
 * scrolling area (above the phone's bottom bar) and dismisses itself. Errors don't belong
 * here: they stay in the page, where they can be read and acted on.
 */
export function Toast({
  message,
  onDone,
  ms = 4000,
}: {
  message: string | null;
  onDone: () => void;
  ms?: number;
}) {
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(onDone, ms);
    return () => {
      window.clearTimeout(t);
    };
  }, [message, onDone, ms]);
  return (
    <div className="toast-anchor">
      <div className="toast" role="status" data-visible={message !== null}>
        {message}
      </div>
    </div>
  );
}
