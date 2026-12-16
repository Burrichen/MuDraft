import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getSyncStatus, syncNow, type SyncStatus } from "../../services/sync";
import { UNCONFIGURED_SYNC } from "../../test/syncMock";
import { renderApp } from "../../test/renderApp";
import { NativeError } from "../../transport/native";

vi.mock("../../services/sync", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/sync")>()),
  getSyncStatus: vi.fn(),
  syncNow: vi.fn(),
  onSyncProgress: () => Promise.resolve(() => undefined),
}));
vi.mock("../../services/health", () => ({
  checkHealth: vi.fn(() => new Promise(() => undefined)),
}));

const LINKED: SyncStatus = {
  ...UNCONFIGURED_SYNC,
  configured: true,
  owner: "me",
  repo: "MuDraft-Sync",
  hasToken: true,
  linked: true,
  lastSyncedAt: "2026-12-01T10:00:00.000Z",
  pendingLocalChanges: true,
};

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.mocked(getSyncStatus).mockResolvedValue(LINKED);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("One-tap sync on More", () => {
  it("syncs with a single tap and reports the result", async () => {
    vi.mocked(syncNow).mockResolvedValue({ status: "upToDate", revision: "r1" });
    renderApp("/more");
    expect(await screen.findByText(/changes waiting to upload/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(syncNow).toHaveBeenCalledWith({});
    expect(await screen.findByText("Up to date. Nothing to sync.")).toBeInTheDocument();
  });

  it("never decides conflicts itself: it stops and points to Settings", async () => {
    vi.mocked(syncNow).mockResolvedValue({
      status: "conflicts",
      revision: "r1",
      conflicts: [{ id: "c1" }, { id: "c2" }] as never,
    });
    renderApp("/more");
    await userEvent.click(await screen.findByRole("button", { name: "Sync now" }));
    expect(await screen.findByText(/2 changes differ/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open sync settings" })).toHaveAttribute(
      "href",
      "/settings?section=sync",
    );
    expect(syncNow).toHaveBeenCalledTimes(1);
  });

  it("explains a failure and offers the fix", async () => {
    vi.mocked(syncNow).mockRejectedValue(new NativeError("auth_required", "bad token"));
    renderApp("/more");
    await userEvent.click(await screen.findByRole("button", { name: "Sync now" }));
    expect(await screen.findByText(/GitHub didn’t accept a token/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open sync settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sync now" })).toBeEnabled();
  });

  it("leads to setup when sync isn't configured, and never runs a first sync", async () => {
    vi.mocked(getSyncStatus).mockResolvedValue(UNCONFIGURED_SYNC);
    renderApp("/more");
    expect(await screen.findByRole("link", { name: "Set up sync" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync now" })).not.toBeInTheDocument();
  });

  it("sends a device that hasn't synced yet to Settings for the reviewed first sync", async () => {
    vi.mocked(getSyncStatus).mockResolvedValue({ ...LINKED, linked: false });
    renderApp("/more");
    expect(await screen.findByRole("link", { name: "Finish setting up sync" })).toBeInTheDocument();
    expect(syncNow).not.toHaveBeenCalled();
  });
});
