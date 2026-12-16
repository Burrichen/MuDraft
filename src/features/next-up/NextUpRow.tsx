import { useContext, useState } from "react";
import { Link } from "react-router";
import { PreferencesContext } from "../../app/preferencesContext";
import { Artwork } from "../../components/Artwork";
import { Button } from "../../components/Button";
import type { NextUpSlot } from "../../services/nextUp";
import { toSummary } from "../albumSummary";
import { ActionSheet, MenuButton, type SheetAction } from "../library/ActionSheet";
import { eligibilityMessage, explainMatch, METHOD_LABEL } from "./criteria";

interface Props {
  slot: NextUpSlot;
  busy: boolean;
  onRoll: () => void;
  onChangeChoices: () => void;
  onRemove: () => void;
  onMarkListened: () => void;
}

const albums = (n: number) => `${String(n)} more album${n === 1 ? "" : "s"}`;

/**
 * One Next Up slot on a phone: a compact row with the album, a one-line reason and Mark
 * Listened within reach. Reroll, Change Choices and Remove are in the ⋮ sheet; the full
 * explanation and reroll pool are behind "Why this album".
 */
export function NextUpRow({
  slot,
  busy,
  onRoll,
  onChangeChoices,
  onRemove,
  onMarkListened,
}: Props) {
  const { current: pick, session } = slot;
  const showArtwork = useContext(PreferencesContext)?.prefs.showArtwork ?? true;
  const [menu, setMenu] = useState(false);
  const pool =
    session &&
    `${pick ? "Rerolls use" : "Picks with"} ${METHOD_LABEL[session.method.mode]}. ${
      session.remaining > 0
        ? `${albums(session.remaining)} can come up this round.`
        : "Every matching album has come up this round."
    }`;
  const rerollReason = busy
    ? "Picking…"
    : session
      ? undefined
      : "You picked this album yourself, so there’s no method to reroll with. Use Change Choices.";
  const common: SheetAction[] = [
    { key: "choices", label: "Change Choices", onSelect: onChangeChoices },
    {
      key: "remove",
      label: "Remove from Next Up",
      danger: true,
      disabledReason: busy ? "Working…" : undefined,
      onSelect: onRemove,
    },
  ];
  const actions: SheetAction[] = pick
    ? [
        { key: "reroll", label: "Reroll", disabledReason: rerollReason, onSelect: onRoll },
        ...common,
      ]
    : common;

  if (!pick) {
    return (
      <article className="nu-row" aria-label="Ready for another pick">
        <div className="nu-row-text">
          <strong>Ready for another pick</strong>
          {pool && <span className="album-status">{pool}</span>}
          <Button variant="primary" disabledReason={busy ? "Picking…" : undefined} onClick={onRoll}>
            Pick an Album
          </Button>
        </div>
        <MenuButton
          label="Actions for this slot"
          expanded={menu}
          onOpen={() => {
            setMenu(true);
          }}
        />
        <ActionSheet
          open={menu}
          title="Next Up slot"
          actions={actions}
          onClose={() => {
            setMenu(false);
          }}
        />
      </article>
    );
  }

  const summary = toSummary(pick.item, "next_up");
  const warning = eligibilityMessage(pick);
  const artist = pick.item.artists.map((a) => a.name).join(", ") || "Unknown artist";
  return (
    <article className="nu-row" aria-label={pick.item.title}>
      <Link
        to={`/albums/${pick.albumId}`}
        state={{ from: "/next-up" }}
        className="nu-art"
        tabIndex={-1}
        aria-hidden="true"
      >
        <Artwork src={showArtwork ? summary.artworkUrl : null} title={pick.item.title} size="row" />
      </Link>
      <div className="nu-row-text">
        <Link
          className="album-link nu-title"
          to={`/albums/${pick.albumId}`}
          state={{ from: "/next-up" }}
        >
          {pick.item.title}
        </Link>
        <span className="album-meta-line">
          <span className="clamp-1">{artist}</span>
          {pick.item.originalYear !== null && (
            <span className="album-year"> · {pick.item.originalYear}</span>
          )}
        </span>
        <span className="album-status">
          {session ? `Picked by ${METHOD_LABEL[session.method.mode]}` : "Chosen by you"}
        </span>
        {warning && (
          <span className="match-note match-note-error" role="note">
            {warning}
          </span>
        )}
        <Button variant="primary" className="nu-listened" onClick={onMarkListened}>
          Mark listened
        </Button>
      </div>
      <MenuButton
        label={`Actions for ${pick.item.title}`}
        expanded={menu}
        onOpen={() => {
          setMenu(true);
        }}
      />
      <details className="nu-why">
        <summary>Why this album</summary>
        <p>{explainMatch(pick.matched, pick.item.originalYear)}</p>
        {pool && <p className="setting-hint">{pool}</p>}
      </details>
      <ActionSheet
        open={menu}
        title={pick.item.title}
        subtitle={artist}
        link={{ to: `/albums/${pick.albumId}`, label: "Open album", from: "/next-up" }}
        actions={actions}
        onClose={() => {
          setMenu(false);
        }}
      />
    </article>
  );
}
