import { Navigate, type RouteObject } from "react-router";
import { AlbumPage } from "../features/album/AlbumPage";
import { ArtistPage } from "../features/artist/ArtistPage";
import { CollectionPage } from "../features/collection/CollectionPage";
import { CsvImportPage } from "../features/import/CsvImportPage";
import { LikedPage } from "../features/liked/LikedPage";
import { ListPage } from "../features/lists/ListPage";
import { ListsPage } from "../features/lists/ListsPage";
import { ListenListPage } from "../features/listen-list/ListenListPage";
import { NextUpPage } from "../features/next-up/NextUpPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { StatsPage } from "../features/stats/StatsPage";
import { MorePage } from "./MorePage";
import { STATS_ENABLED } from "./platform";
import { Shell } from "./Shell";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    children: [
      { index: true, element: <Navigate to="/listen-list" replace /> },
      { path: "listen-list", element: <ListenListPage /> },
      { path: "listen-list/import", element: <CsvImportPage /> },
      { path: "next-up", element: <NextUpPage /> },
      { path: "collection", element: <CollectionPage /> },
      { path: "lists", element: <ListsPage /> },
      { path: "lists/:listId", element: <ListPage /> },
      { path: "more", element: <MorePage /> },
      { path: "liked", element: <LikedPage /> },
      ...(STATS_ENABLED ? [{ path: "stats", element: <StatsPage /> }] : []),
      { path: "settings", element: <SettingsPage /> },
      { path: "albums/:albumId", element: <AlbumPage /> },
      { path: "artists/:artistId", element: <ArtistPage /> },
      { path: "*", element: <Navigate to="/listen-list" replace /> },
    ],
  },
];
