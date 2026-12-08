import { useState } from "react";
import { ChevronRight, Loader2, Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { useZkMove, useZkOptIn } from "@/hooks/useZkOptIn";
import { readString, writeString, ZK_BANNER_DISMISSED_KEY } from "@/lib/storage";

export const PRIVATE_NOTES_OFFER =
  "Your notes are already encrypted on your Homebase. Private notes add a second key that only your devices hold, so not even your server can open them. Each device signs in once more. The hosted MCP server reads only the notes you give it.";
const PRIVATE_NOTES_LOCKED =
  "Private notes are on, and this device needs one more sign-in to get their key. Nothing on this device is deleted.";

/**
 * Top of the note list (#1539): a one-line strip offering private notes, and, while this device has
 * no key for them, the sign-in that gets it. The details are in a dialog. Settings -> Account offers
 * both too (PrivateNotesRow).
 */
export function PrivateNotesBanner() {
  const { status, signIn } = useZkOptIn();
  const [dismissed, setDismissed] = useState(() => readString(ZK_BANNER_DISMISSED_KEY) === "1");
  const [open, setOpen] = useState(false);
  const locked = status === "locked";
  if (!locked && (status !== "off" || dismissed)) return null;

  const dismiss = () => {
    writeString(ZK_BANNER_DISMISSED_KEY, "1");
    setDismissed(true);
    setOpen(false);
  };
  const title = locked ? "Sign in again to use private notes" : "Make your notes private";

  return (
    <div role="status" className="flex items-center border-b bg-card text-sm">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-4 text-left font-medium md:min-h-8"
        onClick={() => setOpen(true)}
      >
        <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {!locked && (
        <button
          type="button"
          aria-label="Not now"
          className="flex min-h-11 min-w-11 items-center justify-center text-muted-foreground md:min-h-8 md:min-w-8"
          onClick={dismiss}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title="Make your notes private"
        description={locked ? PRIVATE_NOTES_LOCKED : PRIVATE_NOTES_OFFER}
        footer={
          <>
            <Button variant="ghost" onClick={locked ? () => setOpen(false) : dismiss}>
              {locked ? "Cancel" : "Not now"}
            </Button>
            <Button onClick={() => signIn()}>{locked ? "Sign in again" : "Turn on"}</Button>
          </>
        }
      >
        {null}
      </ResponsiveSheet>
    </div>
  );
}

/** Settings -> Account's "Private notes" row. */
export function PrivateNotesRow() {
  const { status, signIn } = useZkOptIn();
  if (!status) return null;
  return (
    <>
      <SettingsRow
        id="account-private-notes"
        label="Private notes"
        stacked
        description={
          status === "ready"
            ? "On. Only your devices hold the key to your private notes."
            : status === "locked"
              ? PRIVATE_NOTES_LOCKED
              : PRIVATE_NOTES_OFFER
        }
        control={
          status === "ready" ? (
            <span className="text-sm text-muted-foreground">On</span>
          ) : (
            <Button variant="outline" size="sm" className="min-h-11 max-md:w-full md:min-h-0" onClick={() => signIn()}>
              {status === "locked" ? "Sign in again" : "Turn on"}
            </Button>
          )
        }
      />
      {status !== "off" && <MoveRows />}
    </>
  );
}

const notesCount = (n: number) => `${n} ${n === 1 ? "note" : "notes"}`;

/** "Diary, Trip, Recipes and 4 more" */
function titles(notes: { title: string }[]) {
  const names = notes.slice(0, 3).map((note) => note.title || "Untitled");
  return notes.length > 3 ? `${names.join(", ")} and ${notes.length - 3} more` : names.join(", ");
}

/** The move of the notes from before the opt-in (#1541): how far it got, what failed, what waits. */
function MoveRows() {
  const { progress, retry } = useZkMove();
  if (!progress) return null;
  const { moved, total, failed, notMoved } = progress;
  return (
    <>
      {moved + failed.length < total && (
        <SettingsRow
          id="account-private-notes-moving"
          label={`Moving notes: ${moved} of ${total}`}
          description="Your earlier notes are moving to private notes. If Journal closes, the move picks up where it stopped."
          control={<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />}
        />
      )}
      {failed.length > 0 && (
        <SettingsRow
          id="account-private-notes-failed"
          label={`${notesCount(failed.length)} couldn't move`}
          description={`${titles(failed)}. They stay where they were, so nothing is lost.`}
          control={
            <Button variant="outline" size="sm" className="min-h-11 md:min-h-0" onClick={retry}>
              Retry
            </Button>
          }
        />
      )}
      {notMoved.length > 0 && (
        <SettingsRow
          id="account-private-notes-not-moved"
          label={`${notesCount(notMoved.length)} not moved yet`}
          description={`${titles(notMoved)}. Shared notes move once everyone they're shared with turns on private notes.`}
          control={null}
        />
      )}
    </>
  );
}
