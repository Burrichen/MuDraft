import { useLocation } from "react-router";
import type { AlbumSummary } from "../../components/AlbumCard";
import { ActionSheet, MenuButton, type SheetAction } from "./ActionSheet";

export type AlbumAction = SheetAction;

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
  return <MenuButton label={`Actions for ${title}`} expanded={expanded} onOpen={onOpen} />;
}

/** An album's actions; the caller lists only those that apply to the album's state. */
export function AlbumActionSheet({
  album,
  actions,
  onClose,
}: {
  album: AlbumSummary | null;
  actions: readonly AlbumAction[];
  onClose: () => void;
}) {
  const location = useLocation();
  return (
    <ActionSheet
      open={album !== null}
      title={album?.title ?? "Album"}
      subtitle={album?.artists.map((a) => a.name).join(", ") || "Unknown artist"}
      {...(album
        ? { link: { to: `/albums/${album.albumId}`, label: "Open album", from: location.pathname } }
        : {})}
      actions={actions}
      onClose={onClose}
    />
  );
}
