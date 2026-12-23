// @vitest-environment happy-dom
/** #1715: the swiped row's Trash button moves the note at once; every other way to Trash or delete still asks. */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import type { NoteListEntry } from "@/types";

vi.mock("@/components/auth", () => ({
  useDotYouClientContext: () => ({ getRoot: () => "", getHostIdentity: () => "me.example" }),
}));
vi.mock("@/hooks/useSyncService", () => ({ useSyncService: () => ({ sync: vi.fn() }) }));
vi.mock("@/hooks/useNotes", () => ({ useNotes: () => ({ togglePin: { mutate: vi.fn() } }) }));
vi.mock("@/hooks/useNoteLock", () => ({ useNoteLockActions: () => undefined }));

import NoteList from "@/components/layout/NoteList";
import { HiddenNotesView } from "@/components/layout/HiddenNotesView";
import { Toaster } from "@/components/ui/sonner";
import { Trash2 } from "lucide-react";

const NOW = new Date().toISOString();
const note = {
  docId: "n1",
  title: "Packing",
  preview: "",
  metadata: { folderId: "f1", timestamps: { created: NOW, modified: NOW } },
} as unknown as NoteListEntry;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(async () => root.render(node));
const click = (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
const dialog = () => document.querySelector('[role="dialog"]');
const trashButton = () => container.querySelector('button[aria-label="Move to Trash"]');
const buttonNamed = (name: string, within: ParentNode) =>
  [...within.querySelectorAll("button")].find((b) => b.textContent === name);

async function renderList() {
  const onDeleteNote = vi.fn();
  const onSwipeTrash = vi.fn();
  await render(
    <NoteList
      notes={[note]}
      selectedNoteId={null}
      onSelectNote={vi.fn()}
      onCreateNote={vi.fn()}
      onDeleteNote={onDeleteNote}
      onSwipeTrash={onSwipeTrash}
      onShareNote={vi.fn()}
    />,
  );
  return { onDeleteNote, onSwipeTrash };
}

const content = () => container.querySelector<HTMLElement>('[data-testid="note-row"] [style*="pan-y"]')!;

async function swipeOpen() {
  for (const [type, clientX] of [["touchstart", 300], ["touchmove", 280], ["touchmove", 200], ["touchend", 200]] as const) {
    const event = Object.assign(new Event(type, { bubbles: true }), { touches: [{ clientX, clientY: 100 }] });
    await act(async () => content().dispatchEvent(event));
  }
  expect(content().style.transform).toBe("translateX(-80px)");
}

describe("moving a note to Trash from the list", () => {
  it("the swiped row's Trash button moves the note with no dialog, and shuts the row", async () => {
    const { onDeleteNote, onSwipeTrash } = await renderList();
    await swipeOpen();
    await click(trashButton());

    expect(dialog()).toBeNull();
    expect(onSwipeTrash).toHaveBeenCalledExactlyOnceWith("n1");
    expect(onDeleteNote).not.toHaveBeenCalled();
    expect(content().style.transform).toBe("translateX(-0px)");
  });

  it("the same button reached without a swipe (keyboard) still asks", async () => {
    const { onDeleteNote, onSwipeTrash } = await renderList();
    await click(trashButton());

    expect(dialog()?.textContent).toContain("Move to Trash?");
    expect(onSwipeTrash).not.toHaveBeenCalled();
    expect(onDeleteNote).not.toHaveBeenCalled();
  });

  it("the row menu still asks", async () => {
    const { onDeleteNote, onSwipeTrash } = await renderList();
    await act(async () => content().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    await click([...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent?.startsWith("Move to Trash")));
    await act(async () => new Promise((r) => setTimeout(r, 20)));

    expect(dialog()?.textContent).toContain("Move to Trash?");
    expect(onDeleteNote).not.toHaveBeenCalled();
    await click(buttonNamed("Move to Trash", dialog()!));
    expect(onDeleteNote).toHaveBeenCalledExactlyOnceWith("n1");
    expect(onSwipeTrash).not.toHaveBeenCalled();
  });

  it("Delete forever in Trash still asks", async () => {
    const onClick = vi.fn();
    const confirm = { title: "Delete note forever?", description: "Gone.", confirmText: "Delete Note" };
    await render(
      <HiddenNotesView
        title="Trash"
        notes={[note]}
        emptyIcon={Trash2}
        emptyLabel=""
        emptyDescription=""
        rowActions={[{ icon: Trash2, label: "Delete forever", onClick, destructive: true, confirm }]}
      />,
    );
    await click(container.querySelector('button[aria-label="Delete forever"]'));

    expect(dialog()?.textContent).toContain("Delete note forever?");
    expect(onClick).not.toHaveBeenCalled();
  });
});

it("a toast's action button has a 44 px touch target on touch screens", async () => {
  await render(<Toaster />);
  await act(async () => { toast("Moved to Trash", { action: { label: "Undo", onClick: vi.fn() } }); });
  await vi.waitFor(() => expect(buttonNamed("Undo", document)).toBeDefined());
  expect(buttonNamed("Undo", document)!.className).toContain("[@media(pointer:coarse)]:!h-11");
  expect(buttonNamed("Undo", document)!.className).toContain("[@media(pointer:coarse)]:!min-w-11");
});
