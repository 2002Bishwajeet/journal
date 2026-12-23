import { useBackTo } from "@/hooks/useBackTo";
import { useCanEdit } from "@/hooks/useCanEdit";
import { ReadOnlyBanner } from "@/components/license/ReadOnlyBanner";
import { PrivateNotesBanner } from "@/components/auth/PrivateNotesBanner";
import { ArchiveRestore, ChevronLeft, Trash2, Archive, RefreshCw, FileText, Hash, Mic, Plus, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PSEUDO_FOLDERS } from "@/lib/homebase/config";
import { APP_NAME } from "@/lib/native";
import type { NoteListEntry, SavedSearch } from "@/types";
import type { useNoteActions } from "@/hooks";
import type { useSharedPull } from "@/hooks/useSharedPull";
import { BackButton } from "./BackButton";
import NoteList from "./NoteList";
import { SyncStatus } from "./SyncStatus";
import { MobileSyncPill } from "./MobileSyncPill";
import { HiddenNotesView } from "./HiddenNotesView";
import { EmptyState } from "./LargeTitle";
import { LockedFolderNotice } from "@/components/editor/LockedPanel";

interface NoteListPaneProps {
  isDesktop: boolean;
  /** Phones create notes with the New note button (#878), so the list header has no New. */
  isPhone: boolean;
  /** Tablets show this pane beside the editor; Back opens the folders overlay (#832). */
  isTablet: boolean;
  onOpenSidebar: () => void;
  isManagementView: boolean;
  isListVisibleOnMobile: boolean;
  inFocusMode: boolean;
  folderId?: string;
  noteId?: string;
  selectedTag: string | null;
  savedSearch?: SavedSearch;
  viewLabel?: string;
  listNotes: NoteListEntry[];
  isListLoading: boolean;
  noteActions: ReturnType<typeof useNoteActions>;
  onShareNote: (note: NoteListEntry) => void;
  onMoveToFolder: (note: NoteListEntry) => void;
  onRemoveFromList: (note: NoteListEntry) => void;
  /** Phones have no Shared row in the sidebar, so the Shared list carries Refresh. */
  sharedPull?: ReturnType<typeof useSharedPull>;
  /** Starts a voice note (#1258); set only where the native app can record one. */
  onVoice?: () => void;
}

/** Middle pane: the note list, or the Trash/Archive management views. */
export function NoteListPane({
  isDesktop,
  isPhone,
  isTablet,
  onOpenSidebar,
  isManagementView,
  isListVisibleOnMobile,
  inFocusMode,
  folderId,
  noteId,
  selectedTag,
  savedSearch,
  viewLabel,
  listNotes,
  isListLoading,
  noteActions,
  onShareNote,
  onMoveToFolder,
  onRemoveFromList,
  sharedPull,
  onVoice,
}: NoteListPaneProps) {
  const backTo = useBackTo();
  // Read-only (#1176): Trash and Archive list their notes with no actions, and no view offers New.
  const canEdit = useCanEdit();
  const goBack = () => backTo("/");
  const split = isDesktop || isTablet;
  const back = isDesktop ? undefined : isTablet ? (
    <Button variant="ghost" size="icon" aria-label="Show folders" className="h-8 w-8 shrink-0 pointer-coarse:size-11" onClick={onOpenSidebar}>
      <ChevronLeft className="h-5 w-5" />
    </Button>
  ) : (
    <BackButton label={APP_NAME} onClick={goBack} className="-ml-1" />
  );
  const createNote = () => noteActions.createAndOpen(folderId);
  // Phone and tablet (#830): each list says what it holds. Only a folder offers New note.
  const emptyState = savedSearch ? (
    <EmptyState icon={Search} title="No notes found" description="Notes that match this search appear here." />
  ) : isDesktop ? undefined : selectedTag ? (
    <EmptyState icon={Hash} title={`No notes tagged ${viewLabel}`} description={`Add ${viewLabel} to a note to see it here.`} />
  ) : folderId === PSEUDO_FOLDERS.shared ? (
    <EmptyState icon={Users} title="Nothing shared yet" description="Notes others share with you appear here." />
  ) : (
    <EmptyState icon={FileText} title={`No notes in ${viewLabel ?? "this folder"}`} description="Notes you write here appear in this list.">
      {/* Named apart from the New note button (#878), which is on screen too. */}
      {canEdit && (
        <Button onClick={createNote} aria-label={`New note in ${viewLabel ?? "this folder"}`} className="h-11 rounded-full px-5 text-[15px]">
          <Plus className="size-5" aria-hidden />
          New note
        </Button>
      )}
      {onVoice && (
        <Button variant="outline" onClick={onVoice} className="h-11 rounded-full px-5 text-[15px]">
          <Mic className="size-5" aria-hidden />
          Voice note
        </Button>
      )}
    </EmptyState>
  );

  return (
    <div
      data-pane="note-list"
      className={cn(
        "h-full border-r bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        // Desktop: Always visible, static positioning (part of flex flow).
        // Management views (Trash/Archive) span the full width instead of the
        // fixed 256px note-list column.
        split
          ? isManagementView
            ? "flex flex-1 static"
            : // A small tablet (640-767 px) keeps the 256px column, so the note stays wider than a phone.
              cn("flex static shrink-0", isTablet ? "w-64 md:w-80" : "w-64")
          : "hidden",
        // Mobile: Visible for a folder, tag or saved search with no note selected (Absolute covering screen)
        !split &&
          isListVisibleOnMobile &&
          "flex absolute inset-0 z-20 w-full",
        inFocusMode && "hidden!",
      )}
    >
      <div className="flex flex-col h-full w-full max-w-full min-w-0 overflow-hidden">
        {/* Desktop shows it once, over the editor pane (#1176). */}
        {!isDesktop && <ReadOnlyBanner />}
        <PrivateNotesBanner />
        {folderId === PSEUDO_FOLDERS.trash ? (
          <HiddenNotesView
            title="Trash"
            notes={listNotes}
            isLoading={isListLoading}
            emptyIcon={Trash2}
            emptyLabel="Trash is empty"
            emptyDescription="Deleted notes stay here until you empty Trash."
            rowActions={!canEdit ? [] : [
              { icon: ArchiveRestore, label: "Restore note", onClick: noteActions.restoreFromTrash },
              {
                icon: Trash2,
                label: "Delete forever",
                onClick: noteActions.deleteForever,
                destructive: true,
                confirm: {
                  title: "Delete note forever?",
                  description: "This note will be deleted permanently. You can't undo this.",
                  confirmText: "Delete Note",
                },
              },
            ]}
            headerAction={!canEdit ? undefined : {
              label: "Empty Trash",
              onClick: noteActions.emptyTrash,
              confirm: {
                title: "Empty Trash?",
                description: "This deletes every note in Trash for good. You can't undo this.",
              },
            }}
            compact={!isDesktop}
            back={back}
            className="flex-1"
          />
        ) : folderId === PSEUDO_FOLDERS.archive ? (
          <HiddenNotesView
            title="Archive"
            notes={listNotes}
            isLoading={isListLoading}
            emptyIcon={Archive}
            emptyLabel="No archived notes"
            emptyDescription="Notes you archive leave your lists and stay here until you restore them."
            rowActions={!canEdit ? [] : [
              { icon: ArchiveRestore, label: "Unarchive note", onClick: noteActions.unarchive },
              { icon: Trash2, label: "Move to Trash", onClick: noteActions.moveArchivedToTrash, destructive: true },
            ]}
            compact={!isDesktop}
            back={back}
            className="flex-1"
          />
        ) : (
        <NoteList
          notes={listNotes}
          viewKey={savedSearch ? `search:${savedSearch.id}` : selectedTag ? `tag:${selectedTag}` : folderId}
          selectedNoteId={noteId || null}
          onSelectNote={noteActions.selectNote}
          onCreateNote={createNote}
          emptyState={emptyState}
          showNewButton={!isPhone}
          onVoice={onVoice}
          onDeleteNote={noteActions.deleteAndSelectNeighbour}
          onSwipeTrash={noteActions.trashWithUndo}
          onShareNote={onShareNote}
          onMoveToFolder={onMoveToFolder}
          onRemoveFromList={onRemoveFromList}
          onArchive={noteActions.archive}
          isLoading={isListLoading}
          title={isDesktop ? undefined : savedSearch?.query ?? (viewLabel || "Notes")}
          heading={savedSearch?.query}
          back={back}
          barStatus={isPhone && <MobileSyncPill />}
          notice={!selectedTag && !savedSearch && <LockedFolderNotice folderId={folderId} />}
          trailing={
            split ? undefined : (
              <>
                {isPhone && folderId === PSEUDO_FOLDERS.shared && sharedPull?.canPull && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Refresh shared notes"
                    aria-busy={sharedPull.isRefreshing}
                    className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                    onClick={sharedPull.refresh}
                  >
                    <RefreshCw className={cn("h-4 w-4", sharedPull.isRefreshing && "animate-spin")} />
                  </Button>
                )}
                <SyncStatus />
              </>
            )
          }
          className="flex-1 w-full border-r-0"
        />
        )}
      </div>
    </div>
  );
}
