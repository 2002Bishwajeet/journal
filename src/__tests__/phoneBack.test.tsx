// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { BackButton } from "@/components/layout/BackButton";
import { NoteListPane } from "@/components/layout/NoteListPane";
import SettingsDialog from "@/components/settings/SettingsDialog";
import { PSEUDO_FOLDERS } from "@/lib/homebase/config";

// Back on a phone (#1702): one button in the note list, a note and Settings, and the system Back
// (Android's button, the iOS edge swipe) still walks the history with no slide of ours.

vi.mock("@/components/auth/PrivateNotesBanner", () => ({ PrivateNotesBanner: () => null }));
vi.mock("@/components/layout/NoteList", () => ({ default: ({ back }: { back?: ReactNode }) => <div>{back}</div> }));
vi.mock("@/components/layout/SyncStatus", () => ({ SyncStatus: () => null }));
vi.mock("@/components/license/License", () => ({ TrialChip: () => null }));
vi.mock("@/hooks/useAccountSettings", () => ({ useAccountSettings: () => ({ identity: "me.example.com" }) }));
vi.mock("@/hooks/useThemePreference", () => ({ useThemePreference: () => ({ theme: "dark" }) }));
vi.mock("@/hooks/useDailyReminder", () => ({ useDailyReminderSettings: () => ({ available: false }) }));
vi.mock("@/hooks/useAISupported", () => ({ useAISupported: () => false }));
vi.mock("@/components/settings/sections", () => {
  const sections = [{ id: "appearance", label: "Appearance", description: "", icon: () => null, Component: () => <p>appearance page</p> }];
  return { SETTINGS_SECTIONS: sections, sectionsFor: () => sections };
});
vi.stubGlobal("__APP_VERSION__", "1.2.3");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
const startViewTransition = vi.fn();

const probe = {} as { navigate: ReturnType<typeof useNavigate>; path: string };
function Probe({ to }: { to: typeof probe }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    Object.assign(to, { navigate, path: pathname });
  });
  return null;
}

const render = (node: ReactNode) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={["/", "/folder"]} initialIndex={1}>
        <Probe to={probe} />
        {node}
      </MemoryRouter>,
    ),
  );

beforeEach(() => {
  window.innerWidth = 393;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  startViewTransition.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

const list = (folderId: string) => (
  <NoteListPane
    isDesktop={false}
    isPhone
    isTablet={false}
    onOpenSidebar={vi.fn()}
    isManagementView={folderId === PSEUDO_FOLDERS.trash}
    isListVisibleOnMobile
    inFocusMode={false}
    folderId={folderId}
    selectedTag={null}
    listNotes={[]}
    isListLoading={false}
    noteActions={{} as never}
    onShareNote={vi.fn()}
    onMoveToFolder={vi.fn()}
    onRemoveFromList={vi.fn()}
  />
);
const back = () => container.querySelector<HTMLElement>('[aria-label^="Back to "]')!;

describe("Back in a phone's note list", () => {
  it.each(["folder-id", PSEUDO_FOLDERS.trash])("names where it goes and goes there (%s)", async (folderId) => {
    await render(list(folderId));
    expect(back().getAttribute("aria-label")).toBe("Back to Journal");
    expect(back().textContent).toBe("Journal");
    await act(async () => back().click());
    expect(probe.path).toBe("/");
  });

  it.each(["folder-id", PSEUDO_FOLDERS.trash])("is the same Back button as a note's (%s)", async (folderId) => {
    await render(list(folderId));
    const inList = back().outerHTML;
    // The note's header has 4 px more padding, which its margin takes up.
    await render(<BackButton label="Journal" className="-ml-2" />);
    expect(inList).toBe(back().outerHTML.replace("-ml-2", "-ml-1"));
    expect(back().className).toContain("h-11 min-w-11");
  });
});

describe("the system Back", () => {
  it("returns from a Settings page to the list, then closes Settings, with no slide", async () => {
    document.startViewTransition = startViewTransition;
    const onClose = vi.fn();
    await render(<SettingsDialog isOpen={false} onClose={onClose} />);
    await render(<SettingsDialog isOpen initialSection="appearance" onClose={onClose} />);
    expect(document.body.textContent).toContain("appearance page");
    await act(async () => probe.navigate(-1));
    expect(document.body.textContent).not.toContain("appearance page");
    expect(document.querySelector("li button")?.textContent).toContain("Appearance");
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => probe.navigate(-1));
    expect(onClose).toHaveBeenCalled();
    expect(probe.path).toBe("/folder");
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it("leaves the note list for home with no slide", async () => {
    document.startViewTransition = startViewTransition;
    await render(list("folder-id"));
    await act(async () => probe.navigate(-1));
    expect(probe.path).toBe("/");
    expect(startViewTransition).not.toHaveBeenCalled();
  });
});
