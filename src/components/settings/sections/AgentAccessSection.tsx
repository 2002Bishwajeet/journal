import { useState } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSettingsPlatform } from "@/hooks/useSettingsPlatform";
import { isNativeSettings } from "@/lib/settingsPlatform";
import { useFolders } from "@/hooks/useFolders";
import { useNotesByFolder } from "@/hooks/useNotes";
import {
  useAgentGrants,
  buildNoteRows,
  type AgentAccessNoteRow,
} from "@/hooks/useAgentGrants";
import { folderAccess, readActive, type AgentAccess, type AgentGrants } from "@/lib/agent/grants";
import type { Folder } from "@/types";
import { cn } from "@/lib/utils";
import { useWebMcpSetting } from "@/hooks/useWebMcp";
import { useMissingPermissions } from "@/hooks/auth/useMissingPermissions";
import { describeAccessRequest, useAgentAccessRequests, useAgentReadLog } from "@/hooks/useAgentConnector";
import { CONNECTOR_DRIVE_REQUEST, JOURNAL_APP_ID } from "@/lib/homebase/config";
import { useDotYouClientContext } from "@/components/auth";
import { ownerConsoleAppUrl, showOldGrantNotice } from "@/lib/agent/oldGrant";
import { JOURNAL_MCP_APP_ID } from "../../../../mcp/config";
import { SectionHeader } from "../SectionHeader";
import { SettingsRow } from "../SettingsRow";
import { SettingsSelect } from "../SettingsSelect";

function FolderAccessRow({
  folder,
  grants,
  onSetFolder,
  onSetNote,
}: {
  folder: Folder;
  grants: AgentGrants;
  onSetFolder: (folderId: string, access: AgentAccess) => void;
  onSetNote: (noteId: string, access: AgentAccess | null) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b last:border-b-0">
      <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* A locked folder's notes never reach agents (#1427, #1543) */}
          {!folder.locked && <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((v) => !v)}
            className="flex shrink-0 min-h-11 md:min-h-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <ChevronRight className={cn("h-3.5 w-3.5", isOpen && "rotate-90")} aria-hidden="true" />
            Notes
          </button>}
          <Label className="truncate text-sm leading-5 font-medium">{folder.name}</Label>
        </div>
        {folder.locked ? (
          <SettingsSelect aria-label={`Agent access for ${folder.name}`} value="locked" disabled>
            <option value="locked">Locked</option>
          </SettingsSelect>
        ) : (
          <SettingsSelect
            aria-label={`Agent access for ${folder.name}`}
            value={folderAccess(grants, folder.id)}
            onChange={(e) => onSetFolder(folder.id, e.target.value as AgentAccess)}
          >
            <option value="none">None</option>
            <option value="read">Read</option>
            <option value="write">Read + write</option>
          </SettingsSelect>
        )}
      </div>

      {isOpen && !folder.locked && <FolderNotes folderId={folder.id} grants={grants} onSetNote={onSetNote} />}
    </div>
  );
}

/** Rendered only while the folder is expanded, so collapsed folders run no live query. */
function FolderNotes({
  folderId,
  grants,
  onSetNote,
}: {
  folderId: string;
  grants: AgentGrants;
  onSetNote: (noteId: string, access: AgentAccess | null) => void;
}) {
  const { data: notes } = useNotesByFolder(folderId);
  const noteRows = buildNoteRows(grants, folderId, notes);

  return (
    <div className="space-y-3 border-t bg-muted/30 px-4 py-3">
      {noteRows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No notes in this folder.</p>
      ) : (
        noteRows.map((note) => (
          <NoteAccessRow key={note.noteId} note={note} onSetNote={onSetNote} />
        ))
      )}
    </div>
  );
}

function NoteAccessRow({
  note,
  onSetNote,
}: {
  note: AgentAccessNoteRow;
  onSetNote: (noteId: string, access: AgentAccess | null) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm">{note.title || "Untitled"}</p>
        {note.locked && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            This note is locked or excluded from AI features, so agents can never see it.
          </p>
        )}
      </div>
      {note.locked ? (
        <SettingsSelect
          aria-label={`Agent access for ${note.title}`}
          value="hidden"
          disabled
        >
          <option value="hidden">Hidden from AI</option>
        </SettingsSelect>
      ) : (
        <SettingsSelect
          aria-label={`Agent access for ${note.title}`}
          value={note.override ?? "inherit"}
          onChange={(e) => {
            const value = e.target.value;
            onSetNote(note.noteId, value === "inherit" ? null : (value as AgentAccess));
          }}
        >
          <option value="inherit">Same as folder</option>
          <option value="none">None</option>
          <option value="read">Read</option>
          <option value="write">Read + write</option>
        </SettingsSelect>
      )}
    </div>
  );
}

/** Asks for the connector drive (#1543) until the app has it: without it nothing reaches agents. */
function ConnectorDriveRow() {
  const queryClient = useQueryClient();
  const missing = useMissingPermissions({ appId: JOURNAL_APP_ID, drives: [CONNECTOR_DRIVE_REQUEST], permissions: [] });
  if (!missing) return null;
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <SettingsRow
        id="agent-connector-drive"
        label="Agent notes drive"
        description="Journal copies the notes you grant to a separate drive on your Homebase, the only one agents can reach. Allow it once to share notes with agents."
        control={
          <Button asChild variant="outline" size="sm" className="min-h-11 md:min-h-0">
            <a href={missing.url} onClick={() => queryClient.invalidateQueries({ queryKey: ["security-context"], exact: false })}>
              Allow <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        }
      />
    </div>
  );
}

const OLD_GRANT_DISMISSED_KEY = "journal-old-mcp-grant-dismissed";

/**
 * Agent logins from before #1543 still hold the whole journal drive, and only the owner console
 * can remove that (#1558). The app can't read another app's registration, so this shows once to
 * anyone who has set up agent access, until dismissed.
 */
function OldGrantNotice({ hasGrantsFile }: { hasGrantsFile: boolean }) {
  const client = useDotYouClientContext();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(OLD_GRANT_DISMISSED_KEY) === "1");
  if (!showOldGrantNotice({ hasGrantsFile, dismissed })) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3.5">
      <p className="min-w-0 flex-1 text-sm leading-relaxed text-pretty">
        Agent access changed: agents now only see notes you pick. Remove their old access to all your notes.
      </p>
      <div className="flex gap-2">
        <Button asChild size="sm" className="min-h-11 md:min-h-0">
          <a href={ownerConsoleAppUrl(client.getRoot(), JOURNAL_MCP_APP_ID)} target="_blank" rel="noopener noreferrer">
            Open <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 md:min-h-0"
          onClick={() => {
            localStorage.setItem(OLD_GRANT_DISMISSED_KEY, "1");
            setDismissed(true);
          }}
        >
          Dismiss
        </Button>
      </div>
    </div>
  );
}

/** Agents' requests for a folder (#1543): nothing is granted until you approve one. */
function AccessRequests({ folders }: { folders: Folder[] }) {
  const { requests, approve, decline } = useAgentAccessRequests(folders);
  if (requests.length === 0) return null;
  return (
    <div className="space-y-4">
      <SectionHeader subtitle="Nothing is shared until you approve">Requests</SectionHeader>
      <div className="overflow-hidden rounded-xl border bg-card">
        {requests.map((stored) => (
          <div key={stored.fileId} className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 last:border-b-0">
            <div className="min-w-0 space-y-1">
              <p className="text-sm text-pretty">{describeAccessRequest(stored.request)}</p>
              <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
                {stored.folder?.locked
                  ? "That folder is locked, so agents can't have it."
                  : !stored.folder
                    ? "There is no folder with that name. Approving creates it."
                    : stored.request.reason}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="min-h-11 md:min-h-0" onClick={() => void decline(stored.fileId)}>
                Decline
              </Button>
              {!stored.folder?.locked && (
                <Button size="sm" className="min-h-11 md:min-h-0" onClick={() => void approve(stored)}>
                  Approve
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Read access lasts 30 days unless renewed (#1559); off or revoked, the connector drive holds no copy. */
function ReadAccessLimits({ grants, onRenew, onStop, onRevoke }: { grants: AgentGrants; onRenew: () => void; onStop: () => void; onRevoke: () => void }) {
  const client = useDotYouClientContext();
  const reads = useAgentReadLog();
  const [now] = useState(Date.now);
  const active = readActive(grants, now);
  const until = grants.readUntil ? new Date(grants.readUntil).toLocaleDateString() : null;
  return (
    <div className="space-y-4">
      <SectionHeader subtitle="Agents read copies of your notes for 30 days at a time">Read access</SectionHeader>
      <div className="overflow-hidden rounded-xl border bg-card">
        <SettingsRow
          id="agent-read-access"
          label={active ? (until ? `Read access ends ${until}` : "Read access is on") : "Read access is off"}
          description={
            active
              ? "When it ends, or when you turn it off, Journal deletes every copy from the agent notes drive. Notes agents made are taken in first."
              : "Journal has deleted every copy from the agent notes drive. Renew to share your granted notes again."
          }
          control={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="min-h-11 md:min-h-0" onClick={onRenew}>
                {active ? "Renew" : "Turn on"}
              </Button>
              {active && (
                <Button variant="outline" size="sm" className="min-h-11 md:min-h-0" onClick={onStop}>
                  Turn off
                </Button>
              )}
            </div>
          }
        />
        <SettingsRow
          id="agent-revoke"
          label="Revoke agent access"
          description="Removes every grant and deletes every copy. To remove the Journal MCP app from your Homebase entirely, use its page in the owner console."
          control={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="min-h-11 md:min-h-0" onClick={onRevoke}>
                Revoke
              </Button>
              <Button asChild variant="outline" size="sm" className="min-h-11 md:min-h-0">
                <a href={ownerConsoleAppUrl(client.getRoot(), JOURNAL_MCP_APP_ID)} target="_blank" rel="noopener noreferrer">
                  Owner console <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          }
        />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <p className="border-b px-4 py-3 text-sm font-medium">Notes agents read</p>
        {reads.length === 0 ? (
          <p className="px-4 py-3 text-xs text-muted-foreground">No reads yet.</p>
        ) : (
          reads.map((read, i) => (
            <div key={`${read.noteId}-${read.at}-${i}`} className="flex items-center justify-between gap-3 border-b px-4 py-2 last:border-b-0">
              <span className="truncate text-sm">{read.title || "A note not on this device"}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(read.at).toLocaleString()}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function AgentAccessSection() {
  const { grants, isLoaded, hasGrantsFile, setFolder, setNote, setAllowShareRequests, renewRead, stopRead, revokeAll } = useAgentGrants();
  const { data: folders } = useFolders().get;
  const webMcp = useWebMcpSetting();
  // The app's web view has no browser agent.
  const native = isNativeSettings(useSettingsPlatform());

  return (
    <div className="space-y-10">
      <div className="rounded-xl border bg-muted/30 px-4 py-3.5">
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          Agents like Claude Code and Codex see no private note until you grant it here.
          Journal copies what you grant to a drive of its own, and Homebase lets agents reach
          only that, your public notes and your feed. An agent can publish to your feed, so
          it can also change or delete the posts there.{" "}
          <a
            href="https://github.com/2002Bishwajeet/journal/tree/main/mcp#readme"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-muted-foreground/70 underline-offset-4 hover:decoration-current"
          >
            Set up the MCP server
          </a>
        </p>
      </div>

      <ConnectorDriveRow />

      <OldGrantNotice hasGrantsFile={hasGrantsFile} />

      <AccessRequests folders={folders} />

      {isLoaded && <ReadAccessLimits grants={grants} onRenew={renewRead} onStop={stopRead} onRevoke={revokeAll} />}

      <div className="space-y-4">
        <SectionHeader subtitle="Choose what agents can read or edit, per folder">
          Folders
        </SectionHeader>
        {isLoaded && (
          <div className="overflow-hidden rounded-xl border bg-card">
            {folders.map((folder) => (
              <FolderAccessRow
                key={folder.id}
                folder={folder}
                grants={grants}
                onSetFolder={setFolder}
                onSetNote={setNote}
              />
            ))}
          </div>
        )}
      </div>

      {isLoaded && (
        <div className="space-y-4">
          <SectionHeader>Sharing</SectionHeader>
          <div className="overflow-hidden rounded-xl border bg-card">
            <SettingsRow
              id="agent-share-requests"
              label="Let agents ask to share notes"
              description="An agent with Read + write can make a note public or share it with people. Journal does it as soon as it is open on one of your devices. Agents can always make a public note private."
              control={<Switch checked={grants.allowShareRequests === true} onCheckedChange={setAllowShareRequests} />}
            />
          </div>
        </div>
      )}

      {webMcp.supported && !native && (
        <div className="space-y-4">
          <SectionHeader>Browser agent</SectionHeader>
          <div className="overflow-hidden rounded-xl border bg-card">
            <SettingsRow
              id="webmcp-enabled"
              label="Let this browser's AI agent use Journal (WebMCP)"
              description="The agent sees only the notes you granted above. With Read + write, it can propose edits to the note you have open, and you accept each one in the note. The browser's agent may send what it reads to its provider."
              control={<Switch checked={webMcp.enabled} onCheckedChange={webMcp.setEnabled} />}
            />
          </div>
        </div>
      )}
    </div>
  );
}
