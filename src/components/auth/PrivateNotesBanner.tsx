import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { useZkMove, useZkOptIn } from "@/hooks/useZkOptIn";
import { zkPrivateNotesBuilt } from "@/lib/homebase/zk";
import { readString, writeString, ZK_BANNER_DISMISSED_KEY } from "@/lib/storage";

export const PRIVATE_NOTES_OFFER =
  "Private notes are locked with a key only your devices hold, so your Homebase server can't read them. Each device signs in once more, and the hosted MCP server can't read them unless you give it access.";
const PRIVATE_NOTES_LOCKED =
  "Private notes are on, and this device needs one more sign-in to get their key. Nothing on this device is deleted.";

/**
 * Top of the note list (#1539): the one-time offer of private notes, and, while this device has no
 * key for them, the sign-in that gets it. Settings -> Account offers both too (PrivateNotesRow).
 * Both render nothing without the build flag (zkPrivateNotesBuilt).
 */
export const PrivateNotesBanner = () => (zkPrivateNotesBuilt() ? <Banner /> : null);

function Banner() {
  const { status, signIn } = useZkOptIn();
  const [dismissed, setDismissed] = useState(() => readString(ZK_BANNER_DISMISSED_KEY) === "1");
  const locked = status === "locked";
  if (!locked && (status !== "off" || dismissed)) return null;

  return (
    <div role="status" className="flex flex-col gap-2 border-b bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-pretty">
          {locked ? "Sign in again to use private notes" : "Make your notes private"}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground text-pretty">
          {locked ? PRIVATE_NOTES_LOCKED : PRIVATE_NOTES_OFFER}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        {!locked && (
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 md:min-h-8"
            onClick={() => {
              writeString(ZK_BANNER_DISMISSED_KEY, "1");
              setDismissed(true);
            }}
          >
            Not now
          </Button>
        )}
        <Button size="sm" className="min-h-11 md:min-h-8" onClick={() => signIn()}>
          {locked ? "Sign in again" : "Turn on"}
        </Button>
      </div>
    </div>
  );
}

/** Settings -> Account's "Private notes" row. */
export const PrivateNotesRow = () => (zkPrivateNotesBuilt() ? <Row /> : null);

function Row() {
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
            ? "On. Your Homebase server can't read your private notes."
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
          description={`${titles(notMoved)}. Shared notes stay where they are until private notes can be shared.`}
          control={null}
        />
      )}
    </>
  );
}
