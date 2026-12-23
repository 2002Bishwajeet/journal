import { getDeviceType } from '@/hooks/useDeviceType';

// A note that "New" just created gets its title focused when its screen opens on a phone (#825).
// Kept here, not in the route's history state, so a reload or a Back to the note does not focus again.
let pendingDocId: string | null = null;

export function markNewNote(docId: string): void {
  pendingDocId = docId;
}

/** True once for the note `markNewNote` named. */
export function takeNewNote(docId: string): boolean {
  if (pendingDocId !== docId) return false;
  pendingDocId = null;
  return true;
}

// iOS opens the keyboard only for a focus() inside the tap, before the note exists (#1730). An unseen
// field takes that focus; moving the focus on to the title then keeps the keyboard up.
let helper: HTMLTextAreaElement | null = null;

/** The keyboard never stays up longer than this for a title that does not come (offline, a failed load). */
const HELPER_MS = 10_000;

function openKeyboard(): void {
  closeKeyboard();
  const field = document.createElement('textarea');
  field.tabIndex = -1;
  field.setAttribute('aria-hidden', 'true');
  // 16px: iOS zooms into a smaller field. At the top of the screen: nothing to scroll to.
  field.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;caret-color:transparent;pointer-events:none';
  field.addEventListener('blur', () => {
    // Leaving the app also fires blur, but the field keeps the focus for the return.
    if (document.activeElement !== field) field.remove();
  });
  document.body.append(field);
  field.focus({ preventScroll: true });
  // `helper` stays set, so a title that comes later still gets the text.
  setTimeout(() => removeField(field), HELPER_MS);
  helper = field;
}

function removeField(field: HTMLElement): void {
  field.blur();
  field.remove();
}

/** Removes the helper field and returns what was typed into it. The keyboard closes unless another field took the focus. */
export function closeKeyboard(): string {
  const field = helper;
  helper = null;
  if (!field) return '';
  removeField(field);
  return field.value;
}

/** Closes the keyboard once the screen is not the new note's: the user left before its title was ready. */
export function closeKeyboardUnlessNew(noteId: string | undefined): void {
  if (pendingDocId !== noteId) closeKeyboard();
}

/** Creates the note for a tap on New. Call it in the tap itself: on touch layouts it opens the keyboard. */
export async function createNewNote<T extends { docId: string }>(create: () => Promise<T>): Promise<T> {
  if (getDeviceType() !== 'desktop') openKeyboard();
  try {
    const note = await create();
    markNewNote(note.docId);
    return note;
  } catch (error) {
    closeKeyboard();
    throw error;
  }
}
