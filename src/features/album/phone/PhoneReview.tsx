import { useId, useState } from "react";
import { useBlocker } from "react-router";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import type { AlbumDetail } from "../../../services/album";
import { setReview } from "../../../services/ratings";
import { isDirty } from "./helpers";

/**
 * The review editor for the phone, kept mounted (just hidden) while its section is closed so
 * a half-written review isn't lost by collapsing it. Leaving the page with unsaved text asks first.
 */
export function PhoneReview({
  detail,
  onError,
  onSaved,
}: {
  detail: AlbumDetail;
  onError: (message: string | null) => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const dirty = isDirty(draft, detail.review);
  const blocker = useBlocker(dirty);
  const text = draft ?? detail.review ?? "";
  const save = () => {
    onError(null);
    setReview(detail.editionId, text.trim() ? text : null).then(
      () => {
        setDraft(null);
        onSaved();
      },
      (err: unknown) => {
        onError(err instanceof Error ? err.message : String(err));
      },
    );
  };
  return (
    <div className="pr-editor">
      <label htmlFor={id} className="visually-hidden">
        Review and notes
      </label>
      <textarea
        id={id}
        className="album-textarea"
        rows={6}
        value={text}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
      />
      <div className="pr-actions">
        <span className="setting-hint" role="status">
          {dirty ? "Unsaved changes" : ""}
        </span>
        {dirty && (
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(null);
            }}
          >
            Discard
          </Button>
        )}
        <Button
          variant="primary"
          disabledReason={dirty ? undefined : "No changes to save."}
          onClick={save}
        >
          Save notes
        </Button>
      </div>
      <Dialog
        open={blocker.state === "blocked"}
        title="Leave without saving?"
        onClose={() => {
          if (blocker.state === "blocked") blocker.reset();
        }}
        actions={
          <>
            <Button
              onClick={() => {
                if (blocker.state === "blocked") blocker.reset();
              }}
            >
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (blocker.state === "blocked") blocker.proceed();
              }}
            >
              Discard review changes
            </Button>
          </>
        }
      >
        Your changes to the review of “{detail.title}” haven’t been saved.
      </Dialog>
    </div>
  );
}
