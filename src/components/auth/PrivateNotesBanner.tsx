import { Button } from "@/components/ui/button";
import { useZkOptIn } from "@/hooks/useZkOptIn";

export const PRIVATE_NOTES_OFFER =
  "Private notes are locked with a key only your devices hold, so your Homebase server can't read them. Each device signs in once more, and the hosted MCP server can't read them unless you give it access.";
export const PRIVATE_NOTES_LOCKED_TITLE = "Sign in again to use private notes";
export const PRIVATE_NOTES_LOCKED =
  "Private notes are on, and this device needs one more sign-in to get their key. Nothing on this device is deleted.";

/**
 * Top of the note list (#1539): the one-time offer of private notes, and, while this device has no
 * key for them, the sign-in that gets it. Settings -> Account offers both too.
 */
export function PrivateNotesBanner() {
  const { status, bannerDismissed, dismissBanner, signIn } = useZkOptIn();
  const locked = status === "locked";
  if (!locked && (status !== "off" || bannerDismissed)) return null;

  return (
    <div role="status" className="flex flex-col gap-2 border-b bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-pretty">
          {locked ? PRIVATE_NOTES_LOCKED_TITLE : "Make your notes private"}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground text-pretty">
          {locked ? PRIVATE_NOTES_LOCKED : PRIVATE_NOTES_OFFER}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        {!locked && (
          <Button variant="ghost" size="sm" className="min-h-11 md:min-h-8" onClick={dismissBanner}>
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
