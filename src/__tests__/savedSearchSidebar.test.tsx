// @vitest-environment happy-dom
/** The sidebar's Saved searches section (#1646), and the list pane it opens. */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { setCanEdit } from "@/hooks/useCanEdit";

vi.mock("@/hooks/useSyncService", () => ({ useSyncService: () => ({ sync: vi.fn(), pendingCount: { total: 0, failed: 0 } }) }));
vi.mock("@/hooks/useNoteLock", () => ({ useNoteLockActions: () => null }));
vi.mock("@/hooks/useNotes", () => ({ useNotes: () => ({ togglePin: { mutate: vi.fn() } }) }));
vi.mock("@/components/auth", () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => "frodo.example.com" }) }));
vi.mock("@/components/auth/PrivateNotesBanner", () => ({ PrivateNotesBanner: () => null }));
vi.mock("@/components/author/AuthorImage", () => ({ OwnerImage: () => null }));
vi.mock("@/components/license/License", () => ({ TrialChip: () => null }));
vi.mock("@/components/layout/SyncStatus", () => ({ SyncStatus: () => null }));
vi.mock("@/components/layout/MobileSyncPill", () => ({ MobileSyncPill: () => null }));
vi.mock("@/components/modals", () => ({
  ConfirmDialog: ({ isOpen, title, onConfirm }: { isOpen: boolean; title: string; onConfirm: () => void }) =>
    isOpen ? <div role="dialog" aria-label={title}><button onClick={onConfirm}>Confirm</button></div> : null,
  ShareFolderDialog: () => null,
  SignOutConfirmDialog: () => null,
}));

import Sidebar from "@/components/layout/Sidebar";
import { NoteListPane } from "@/components/layout/NoteListPane";
import CreateFolderModal from "@/components/modals/CreateFolderModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEARCHES = [
  { id: "s1", name: "Work this month", query: "tag:work after:month" },
  { id: "s2", name: "soup", query: "soup" },
];
const onSelect = vi.fn();
const onRename = vi.fn();
const onDelete = vi.fn();

let root: Root;
let container: HTMLDivElement;
async function render(node: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<MemoryRouter>{node}</MemoryRouter>));
}
const sidebar = (savedSearches = SEARCHES, selectedSearchId?: string) => (
  <Sidebar
    folders={[]}
    selectedFolderId=""
    onSelectFolder={vi.fn()}
    onCreateFolder={vi.fn()}
    onSearch={vi.fn()}
    onSettings={vi.fn()}
    onLogout={vi.fn()}
    sharedPull={{ canPull: false } as never}
    savedSearches={savedSearches}
    selectedSearchId={selectedSearchId}
    onSelectSearch={onSelect}
    onRenameSearch={onRename}
    onDeleteSearch={onDelete}
  />
);

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  setCanEdit(true);
});

const nav = () => container.querySelector('nav[aria-label="Saved searches"]');
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name)!;
const click = (el: HTMLElement) => act(async () => el.click());
const press = (el: Element, key: string) =>
  act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
/** Opens a row's menu with the keyboard and picks an item with it. */
async function pick(row: string, item: string) {
  const options = button(`Options for ${row}`);
  options.focus();
  expect(document.activeElement).toBe(options);
  await press(options, "Enter");
  const menuItem = [...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === item)!;
  await press(menuItem, "Enter");
}

describe("the Saved searches section", () => {
  it("opens the selected search and marks the current one", async () => {
    await render(sidebar(SEARCHES, "s2"));
    await click(button("Work this month"));
    expect(onSelect).toHaveBeenCalledWith("s1");
    expect(button("soup").getAttribute("aria-current")).toBe("page");
    expect(button("Work this month").hasAttribute("aria-current")).toBe(false);
  });

  it("is hidden while there are none", async () => {
    await render(sidebar([]));
    expect(nav()).toBeNull();
    expect(container.textContent).not.toContain("Saved searches");
  });

  it("collapses, says so, and names the current search while collapsed", async () => {
    await render(sidebar(SEARCHES, "s2"));
    const toggle = button("Saved searches");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBe(nav()!.id);
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(nav()!.hasAttribute("hidden")).toBe(true);
    expect(toggle.textContent).toBe("Saved searches · soup");
  });

  it("renames from the row's menu, with the keyboard", async () => {
    await render(sidebar());
    await pick("soup", "Rename search");
    expect(onRename).toHaveBeenCalledWith("s2");
  });

  it("deletes from the row's menu, with the keyboard, after the confirm", async () => {
    await render(sidebar());
    await pick("Work this month", "Delete search");
    expect(onDelete).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe("Delete saved search?");
    await click(button("Confirm"));
    expect(onDelete).toHaveBeenCalledWith("s1");
  });

  it("every control is a focusable button with an accessible name", async () => {
    await render(sidebar());
    const names = [...nav()!.querySelectorAll("button")].map((b) => {
      expect(b.tabIndex).toBe(0);
      return b.getAttribute("aria-label") ?? b.textContent;
    });
    expect(names).toEqual(["Work this month", "Options for Work this month", "soup", "Options for soup"]);
  });

  it("read-only: opens a search but has no menu", async () => {
    setCanEdit(false);
    await render(sidebar());
    expect(button("Options for soup")).toBeUndefined();
    await click(button("soup"));
    expect(onSelect).toHaveBeenCalledWith("s2");
  });
});

describe("the rename dialog", () => {
  it("renames a saved search, starting from its name", async () => {
    const onCreate = vi.fn();
    await render(<CreateFolderModal kind="Saved Search" isOpen initialName="soup" onClose={vi.fn()} onCreate={onCreate} />);
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Rename Saved Search");
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Saved Search name"]')!;
    expect(input.value).toBe("soup");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Soups");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(button("Rename"));
    expect(onCreate).toHaveBeenCalledWith("Soups");
  });
});

describe("the note list of a saved search", () => {
  it.each([true, false])("opens with the query in the header and its own empty state (desktop: %s)", async (isDesktop) => {
    await render(
      <NoteListPane
        isDesktop={isDesktop}
        isPhone={!isDesktop}
        isTablet={false}
        onOpenSidebar={vi.fn()}
        isManagementView={false}
        isListVisibleOnMobile
        inFocusMode={false}
        selectedTag={null}
        savedSearch={SEARCHES[0]}
        viewLabel="Work this month"
        listNotes={[]}
        isListLoading={false}
        noteActions={{} as never}
        onShareNote={vi.fn()}
        onMoveToFolder={vi.fn()}
        onRemoveFromList={vi.fn()}
      />,
    );
    expect(container.textContent).toContain("tag:work after:month");
    expect(container.textContent).toContain("No notes found");
    expect(container.textContent).not.toContain("Create your first note");
  });
});
