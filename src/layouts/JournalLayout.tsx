import {
  useParams,
  useNavigate,
  useLocation,
  useSearchParams,
  Navigate,
} from "react-router-dom";
import {
  Sidebar,
  NoteListPane,
  EditorPane,
  ChatBot,
  SplashScreen,
} from "@/components/layout";
import { NewNoteFab } from "@/components/layout/NewNoteFab";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import {
  useTabRouting,
  useLayoutUrlActions,
  useNoteListView,
  useNoteActions,
  useNoteCollaboration,
  useSessionPersistence,
  useDeviceType,
  useSyncService,
  useKeyboardShortcuts,
  useDocumentTitle,
} from "@/hooks";
import { useTrayNewNote } from "@/hooks/useTrayNewNote";
import { useOpenVoice, useTrayVoice, useVoiceAvailable } from "@/hooks/useVoiceEntry";
import { useQuitShortcut } from "@/hooks/useQuitShortcut";
import { useAISupported } from "@/hooks/useAISupported";
import { LicenseGate } from "@/components/license/License";
import { VoiceDraftOffer } from "@/components/voice/VoiceNotes";
import { ReadOnlyBanner } from "@/components/license/ReadOnlyBanner";
import { useCanEditAnswer } from "@/hooks/useCanEdit";
import { cn } from "@/lib/utils";
import { useState, useEffect, useLayoutEffect, lazy, Suspense, useMemo, useCallback } from "react";
import { routeRendered, slideNavigate } from "@/lib/navDirection";
import { Minimize2 } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import {
  CreateFolderModal,
  SearchModal,
  KeyboardShortcutsModal,
  ExtendPermissionDialog,
} from "@/components/modals";
import MoveToFolderDialog from "@/components/modals/MoveToFolderDialog";

const SettingsModal = lazy(() => import("@/components/modals/SettingsModal"));
const ShareNoteDialog = lazy(() => import("@/components/modals/ShareNoteDialog"));
import { viewLabel } from "@/helpers/viewLabel";
import { PSEUDO_FOLDERS } from "@/lib/homebase/config";
import type { NoteListEntry } from "@/types";
import { useNotes } from "@/hooks/useNotes";
import { getMobilePane, showNewNoteFab } from "@/layouts/mobilePane";
import { useTextFieldFocused } from "@/hooks/useTextFieldFocused";
import { useKeyboardOpen } from "@/hooks/useKeyboardOpen";
import { useFocusChrome } from "@/hooks/useFocusChrome";
import { useMobileTabs } from "@/hooks/useMobileTabs";
import { useDailyNote } from "@/hooks/useDailyNote";
import { useWelcomeNote } from "@/hooks/useWelcomeNote";
import { useTags } from "@/hooks/useTags";
import { useSavedSearches } from "@/hooks/useSavedSearches";
import { useSharedPull } from "@/hooks/useSharedPull";
import { usePeerPushSubscriptions } from "@/hooks/usePeerPushSubscriptions";
import { useSharePush } from "@/hooks/useSharePush";
import { useRecordRecentNote } from "@/hooks/useRecentNotes";
import { useWebMcpBridge } from "@/hooks/useWebMcp";
import { useSettingsOpener } from "@/hooks/useSettingsOpener";
import { useAuth } from "@/hooks/auth";
import { overlayEntryOpen, useOverlayHistory } from "@/hooks/useOverlayHistory";
import { useAutoWhatsNew } from "@/hooks/useWhatsNew";
import WhatsNewDialog from "@/components/modals/WhatsNewDialog";
import LeftoverResetDialog from "@/components/modals/LeftoverResetDialog";
import { useFolders, isUnknownFolderRoute, findOrCreateFolderByName } from "@/hooks/useFolders";
import { useThemePreference } from "@/hooks/useThemePreference";
import { useEditorAppearance } from "@/hooks/useEditorAppearance";
import { useDailySnapshotPrune } from "@/hooks/useDailySnapshotPrune";
import { useSearchReindex } from "@/hooks/useSearchReindex";
import { useNotesMirror } from "@/hooks/useNotesMirror";
import { useAgentConnector } from "@/hooks/useAgentConnector";
import { useDailyReminder } from "@/hooks/useDailyReminder";
import { useNativeBridge } from "@/hooks/useNativeBridge";
import { useReviewPrompt } from "@/hooks/useReviewPrompt";
import { useAppLockGate, useLockWhenHidden } from "@/hooks/useAppLock";
import { useUserActivity } from "@/hooks/useUserActivity";
import { useDockMenu } from "@/hooks/useDockMenu";
import { useMacServices } from "@/hooks/useMacServices";
import { useShareExtension } from "@/hooks/useShareExtension";
import { NO_LICENSE } from "@/lib/native/bridge";
import { toast } from "sonner";
import { prefetchEditorPage } from "@/pages/EditorPage.lazy";
import { syncThemeColor } from "@/lib/themeColor";
import { markBoot } from "@/lib/bootProgress";
import { ShareRequestNotice } from "@/components/share/ShareRequestNotice";

export default function JournalLayout() {
  // Initialize theme preference & system listener at root level
  useThemePreference();
  // Apply the stored editor font/width attributes at root level
  useEditorAppearance();
  useDailySnapshotPrune();
  useSearchReindex();
  useNotesMirror();
  useAgentConnector();
  useDailyReminder();
  // #301's licence state replaces NO_LICENSE.
  useNativeBridge(NO_LICENSE);
  useLockWhenHidden();
  useMacServices();
  useShareExtension();
  const whatsNew = useAutoWhatsNew();

  // Warm the lazy editor chunk once the shell is idle. Desktop with restored
  // tabs already triggers the import by rendering it; this covers mobile and
  // the empty-tab case so the first note tap has nothing left to download.
  useEffect(() => {
    // Cancel with the canceller matching the scheduler actually used — Safari
    // < 16.4 has no requestIdleCallback, and cancelIdleCallback?.() there is a
    // no-op that would leave the timer to fire (and fetch ~1 MB) after unmount.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => prefetchEditorPage());
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(() => prefetchEditorPage(), 1000);
    return () => clearTimeout(id);
  }, []);

  const { folderId, noteId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // A phone slide (#779) animates once the new location has rendered.
  useLayoutEffect(routeRendered, [location.key]);

  const { logout } = useAuth();

  const {
    get: { data: notes = [], isLoading: isNotesLoading },
    createNote: { mutateAsync: createNote },
  } = useNotes();

  const {
    get: { data: folders = [], isLoading: isFolderLoading },
    createFolder: { mutateAsync: createNewFolder },
    renameFolder: { mutate: renameFolder },
    deleteFolder: { mutate: deleteFolder },
  } = useFolders();

  const { openToday, findToday } = useDailyNote();
  // Read-only (#1176): no New note button, daily note, share dialog or share request prompt.
  // undefined while the native app reads its entitlement.
  const canEditAnswer = useCanEditAnswer();
  const canEdit = canEditAnswer !== false;
  useReviewPrompt(noteId, notes, !canEdit);

  // Tab management, kept in sync with the URL
  const {
    openTabs,
    activeTabId,
    mountedTabs,
    closeTab,
    handleTabClick,
    handleTabClose,
  } = useTabRouting({ noteId, folderId, notes, isNotesLoading });

  // Session persistence
  useSessionPersistence();

  // Homebase sync - auto-syncs on mount and focus
  const { pendingCount } = useSyncService();

  // Subscribe to each connection's Journal peer push
  usePeerPushSubscriptions();
  // Pull the owner of each share push (#745)
  useSharePush();
  useWebMcpBridge();

  // Focus / Zen mode state
  const [focusMode, setFocusMode] = useState(false);

  // Modal states
  const [showSearch, setShowSearch] = useState(false);
  // journal://search?q= (#1093): the query the search opens with.
  const [searchSeed, setSearchSeed] = useState("");
  const settings = useSettingsOpener();
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [folderToRename, setFolderToRename] = useState<string | null>(null);
  const [searchToRename, setSearchToRename] = useState<string | null>(null);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  const [shareNote, setShareNote] = useState<NoteListEntry | null>(null);
  const [moveNote, setMoveNote] = useState<NoteListEntry | null>(null);
  // A locked note (#1427) can't be made public or shared with people.
  const openShare = (note: NoteListEntry) => {
    if (note.locked) toast.error("Remove the lock to share this note");
    else setShareNote(note);
  };

  const [searchParams] = useSearchParams();

  const collaborativeTabIds = useMemo(
    () =>
      new Set(
        notes.filter((n) => n.metadata.isCollaborative).map((n) => n.docId),
      ),
    [notes],
  );

  // Handle App Shortcuts (PWA) and permission redirects
  useLayoutUrlActions({
    folders,
    isFolderLoading,
    folderId,
    notes,
    createNote: (targetFolderId) => createNote({ folderId: targetFolderId }),
    openSearch: (open, query) => {
      setSearchSeed(query ?? "");
      setShowSearch(open);
    },
    openToday: () => handleOpenToday(),
    canEdit: canEditAnswer,
    openCollaborate: openShare,
  });

  const selectedTag = searchParams.get("tag");
  const searchId = searchParams.get("search");
  const { savedSearches, isLoading: isSearchesLoading, createSearch, renameSearch, deleteSearch } = useSavedSearches();
  const savedSearch = savedSearches.find((s) => s.id === searchId);
  const {
    notes: listNotes,
    isLoading: isListLoading,
    isManagementView,
    counts,
    refreshSearch,
  } = useNoteListView({ folderId, selectedTag, savedSearch, folders });
  const noteActions = useNoteActions({
    folderId,
    noteId,
    selectedTag,
    savedSearchId: savedSearch?.id,
    notes: listNotes,
    folders,
    closeTab,
    handleTabClose,
  });
  const { removeFromMyList } = useNoteCollaboration();
  const removeSharedNote = (note: NoteListEntry) => {
    if (openTabs.some((t) => t.docId === note.docId)) handleTabClose(note.docId);
    void removeFromMyList(note);
  };

  // Focus mode hides all chrome to spotlight the editor; management views have
  // no editor, so its effect is suppressed there (otherwise: blank screen).
  const inFocusMode = focusMode && !isManagementView;

  const deviceType = useDeviceType();
  const isTablet = deviceType === "tablet";
  const aiSupported = useAISupported();
  // Tablets (640-1023 px) show the list and the editor side by side (#832); the
  // folder sidebar is an overlay that owns a history entry, so Back closes it.
  const [sidebarRequested, setSidebarRequested] = useState(false);
  const sidebarOverlayOpen = isTablet && sidebarRequested;
  useOverlayHistory(sidebarOverlayOpen, () => setSidebarRequested(false));
  // A pick replaces the overlay's entry, so Back returns to the screen under it.
  const go = (path: string) => {
    navigate(path, { replace: sidebarOverlayOpen });
    setSidebarRequested(false);
  };
  useWelcomeNote((note) => go(`/${note.folderId}/${note.docId}`));

  // Daily notes ("Today"): open/create today's note, then route to it. Read-only (#1176)
  // creates nothing: only an existing note opens, else home.
  const handleOpenToday = useCallback(async () => {
    try {
      const note = canEdit ? await openToday() : await findToday();
      if (!note) {
        navigate("/", { replace: true });
        return;
      }
      const path = `/${note.folderId}/${note.docId}`;
      // Already there: a push would make Back need two presses.
      if (path !== location.pathname) navigate(path, { viewTransition: true, replace: sidebarOverlayOpen });
      setSidebarRequested(false);
    } catch {
      toast.error("Couldn't open today's note");
    }
  }, [canEdit, openToday, findToday, navigate, location.pathname, sidebarOverlayOpen, setSidebarRequested]);

  useTrayNewNote(noteActions.createAndOpen, folderId);
  // A voice note goes where a typed new note would: this folder, with the selected tag (#1258).
  const voiceTarget = noteActions.newNoteTarget(folderId);
  const voiceAvailable = useVoiceAvailable();
  const openVoice = useOpenVoice(voiceTarget);
  // The tray and the hotkey open the paywall when read-only; the buttons are hidden then.
  useTrayVoice(voiceAvailable ? openVoice : undefined);
  const onVoice = voiceAvailable && canEdit ? openVoice : undefined;
  useQuitShortcut();

  // Keyboard shortcuts (Cmd+K for search)
  useKeyboardShortcuts({
    onSearch: () => setShowSearch(true),
    onKeyboardHelp: () => setShowKeyboardHelp(true),
    // No editor to focus in a management view — would just blank the screen.
    onFocusMode: () => setFocusMode((prev) => (isManagementView ? false : !prev)),
    onDailyNote: canEdit ? handleOpenToday : undefined,
    findInNote: true,
    onEscape: inFocusMode ? () => setFocusMode(false) : undefined,
  });

  const isDesktop = deviceType === "desktop";
  // Desktop keeps its Exit Focus button in the toolbar; narrower layouts reveal their chrome on demand (#1391).
  const focusChrome = useFocusChrome(inFocusMode && !isDesktop);

  const currentViewLabel = savedSearch?.name ?? viewLabel(folderId, selectedTag, folders);
  const { tags, tagCounts, deleteTag } = useTags();
  const sharedPull = useSharedPull();

  const mobilePane = getMobilePane({ folderId, noteId, tag: selectedTag, savedSearchId: savedSearch?.id });
  const isPhone = deviceType === "mobile";
  // The phone home's top is the sidebar; every other screen starts with --background (#893).
  const topSurface = isPhone && mobilePane === "sidebar" && !isNotesLoading && !isFolderLoading ? "--sidebar" : "--background";
  useEffect(() => {
    syncThemeColor(topSurface);
    return () => syncThemeColor("--background");
  }, [topSurface]);
  const textFieldFocused = useTextFieldFocused();
  // The tab bar and the New note button leave the screen for the software keyboard (#853).
  const keyboardOpen = useKeyboardOpen();
  const showFab = showNewNoteFab({
    isPhone,
    pane: mobilePane,
    isManagementView,
    isShared: folderId === PSEUDO_FOLDERS.shared,
    overlayOpen: overlayEntryOpen(location.state),
    textFieldFocused: textFieldFocused || keyboardOpen,
  });
  const showTabBar = isPhone && mobilePane !== "editor" && !keyboardOpen;
  const tabs = useMobileTabs();

  // Tab/window title: the open note, else the current view. Trash/Archive hide
  // the desktop editor, so an open tab there must not win.
  const openNoteId = isManagementView ? null : isDesktop ? activeTabId : noteId;
  const openNote = openNoteId ? notes.find((n) => n.docId === openNoteId) : undefined;
  useRecordRecentNote(openNoteId);
  useUserActivity(openNoteId, openNote?.title);
  useDockMenu(openNoteId, notes);
  useDocumentTitle(
    openNoteId ? openNote?.title || "Untitled" : currentViewLabel,
  );

  // With the app lock on, no note shows before the database opens (#1363).
  const locking = useAppLockGate();
  const booting = isNotesLoading || isFolderLoading || (!!searchId && isSearchesLoading) || locking;
  // Boot timing mark (#901): the splash gave way to the app. The iOS check times a reload with
  // it on the page's own clock, as its polls can stall while Safari swaps the page.
  useEffect(() => {
    if (!booting) markBoot("ui");
  }, [booting]);

  if (booting) {
    return <SplashScreen />;
  }

  if (isUnknownFolderRoute(folderId, noteId, folders)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex h-dvh bg-background overflow-hidden relative pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      {/* Tablet: tap outside closes the folders overlay */}
      {sidebarOverlayOpen && (
        <button
          type="button"
          aria-label="Close folders"
          tabIndex={-1}
          className="absolute inset-0 z-30 bg-black/30"
          onClick={() => setSidebarRequested(false)}
        />
      )}
      {/* Sidebar */}
      <div
        data-pane="sidebar"
        className={cn(
          "h-full border-r bg-muted/10 transition-all duration-300 ease-in-out",
          // Desktop: Always visible
          isDesktop ? "flex static" : "hidden",
          // Phone: Visible only at the root (no folder, tag, saved search or note)
          isPhone &&
            mobilePane === "sidebar" &&
            "flex absolute inset-y-0 left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] z-30 bg-background",
          // Tablet: an overlay panel over the list, opened from the list header
          sidebarOverlayOpen &&
            "flex absolute inset-y-0 left-[env(safe-area-inset-left)] w-80 max-w-[85%] z-40 bg-background shadow-xl",
          inFocusMode && "hidden!",
        )}
      >
        <Sidebar
          sharedPull={sharedPull}
          folders={folders}
          selectedFolderId={folderId || ""}
          onSelectFolder={(id) => {
            // On desktop, if there's an active tab, keep showing it
            if (isDesktop && activeTabId) {
              const activeNote = notes.find((n) => n.docId === activeTabId);
              if (activeNote) {
                // Navigate to new folder but keep showing the active note
                navigate(`/${id}/${activeTabId}`, { viewTransition: true });
                return;
              }
            }
            slideNavigate("forward", () => navigate(`/${id}`, { replace: sidebarOverlayOpen }));
            setSidebarRequested(false);
          }}
          onCreateFolder={() => setShowCreateFolder(true)}
          onDeleteFolder={(id) => deleteFolder(id)}
          onRenameFolder={setFolderToRename}
          onOpenToday={handleOpenToday}
          collaborativeCount={counts.collaborative}
          onSelectShared={() => go("/shared")}
          onSelectTrash={() => go("/trash")}
          trashCount={counts.trashed}
          onSelectArchive={() => go("/archive")}
          archivedCount={counts.archived}
          onSearch={() => setShowSearch(true)}
          onSettings={settings.open}
          onLogout={logout}
          savedSearches={savedSearches}
          selectedSearchId={savedSearch?.id}
          onSelectSearch={(id) => {
            if (id === savedSearch?.id) {
              refreshSearch();
              // Already there: a push would make Back need two presses.
              if (!noteId) return setSidebarRequested(false);
            }
            go(`/?search=${encodeURIComponent(id)}`);
          }}
          onRenameSearch={setSearchToRename}
          onDeleteSearch={(id) => {
            if (id === savedSearch?.id) go(folderId ? `/${folderId}` : "/");
            deleteSearch(id).catch(() => toast.error("Couldn't delete search"));
          }}
          tags={tags}
          tagCounts={tagCounts}
          selectedTag={selectedTag}
          onSelectTag={(tag) => {
            if (tag) {
              go(`/?tag=${encodeURIComponent(tag)}`);
            } else {
              go(folderId ? `/${folderId}` : "/");
            }
          }}
          onDeleteTag={(tag) => {
            deleteTag(tag).catch(() => toast.error("Couldn't delete tag"));
          }}
          className="h-full"
        />
      </div>

      <NoteListPane
        sharedPull={sharedPull}
        isDesktop={isDesktop}
        isPhone={isPhone}
        isTablet={isTablet}
        onOpenSidebar={() => setSidebarRequested(true)}
        isManagementView={isManagementView}
        isListVisibleOnMobile={mobilePane === "list"}
        inFocusMode={inFocusMode}
        folderId={folderId}
        noteId={noteId}
        selectedTag={selectedTag}
        savedSearch={savedSearch}
        viewLabel={currentViewLabel}
        listNotes={listNotes}
        isListLoading={isListLoading}
        noteActions={noteActions}
        onShareNote={openShare}
        onMoveToFolder={setMoveNote}
        onRemoveFromList={removeSharedNote}
        onVoice={onVoice}
      />

      <EditorPane
        isDesktop={isDesktop}
        isTablet={isTablet}
        isManagementView={isManagementView}
        isEditorVisibleOnMobile={mobilePane === "editor"}
        focusMode={focusMode}
        focusChromeShown={focusChrome.shown}
        onEnterFocusMode={() => setFocusMode(true)}
        onExitFocusMode={() => setFocusMode(false)}
        folderId={folderId}
        noteId={noteId}
        openTabs={openTabs}
        mountedTabs={mountedTabs}
        activeTabId={activeTabId}
        collaborativeTabIds={collaborativeTabIds}
        onTabClick={handleTabClick}
        onTabClose={handleTabClose}
        noteScreenActions={{
          backLabel: currentViewLabel ?? "Notes",
          onShare: openShare,
          onMoveToFolder: setMoveNote,
          onArchive: noteActions.archive,
          // A phone shows the list again; a tablet opens the next note beside it.
          onTrash: (id) => noteActions.deleteAndSelectNeighbour(id, { openNeighbour: !isPhone }),
          onRemoveFromList: removeSharedNote,
        }}
        notice={
          canEdit ? (
            <ShareRequestNotice
              note={openNote}
              onReview={openShare}
            />
          ) : (
            <ReadOnlyBanner />
          )
        }
      />

      {/* Focus mode exit pill for narrower layouts; desktop has an Exit button in the toolbar. It shows
          briefly on entering, then only when asked for (#1391). It sits in the note header's band, so it
          covers nothing but the hidden header. A touch device asks with a tap on the strip above it. */}
      {inFocusMode && !isDesktop && (
        <>
          {!focusChrome.shown && (
            <div
              aria-hidden
              onClick={focusChrome.reveal}
              className="fixed inset-x-0 top-[env(safe-area-inset-top)] z-40 hidden h-4 pointer-coarse:block"
            />
          )}
          <div
            className={cn(
              "fixed inset-x-0 top-[env(safe-area-inset-top)] z-40 flex h-11 items-center justify-center pointer-events-none transition-[opacity,visibility] duration-(--duration-fade) ease-(--ease-standard) motion-reduce:transition-none",
              !focusChrome.shown && "invisible opacity-0",
            )}
          >
            <button
              onClick={() => setFocusMode(false)}
              className="pointer-events-auto flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-foreground/5 backdrop-blur-md border border-border/50 text-xs text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-colors"
            >
              <Minimize2 className="h-3 w-3" />
              Exit Focus
              <Kbd className="pointer-coarse:hidden">⌘⇧F</Kbd>
            </button>
          </div>
        </>
      )}

      {showFab && canEdit && <NewNoteFab onClick={() => void noteActions.createAndOpen(folderId)} onVoice={onVoice} />}
      {showTabBar && (
        <MobileTabBar
          activeTab={tabs.activeTab}
          onSelectTab={tabs.selectTab}
          onSearch={() => setShowSearch(true)}
          onSettings={settings.open}
        />
      )}

      {/* Modals */}
      {noteId && aiSupported ? <ChatBot activeNoteId={noteId} /> : null}

      <SearchModal
        isOpen={showSearch}
        initialQuery={searchSeed}
        savedQueries={savedSearches.map((s) => s.query)}
        onSaveSearch={canEdit ? (query) => {
          createSearch(query, query).catch(() => toast.error("Couldn't save search"));
        } : undefined}
        onClose={() => {
          setShowSearch(false);
          setSearchSeed("");
        }}
        onSelectNote={(docId, find) => {
          // Find note to get folder
          const note = notes.find((n) => n.docId === docId);
          if (note) {
            // On a phone the sheet owns the current entry (#822): replace it,
            // so Back from the note returns to the screen under the sheet.
            // `find` rides in router state, not the URL: EditorPage opens Find with it once, then clears it.
            navigate(`/${note.metadata.folderId}/${docId}`, { replace: overlayEntryOpen(location.state), state: find ? { find } : undefined });
          }
          setShowSearch(false);
        }}
      />

      <CreateFolderModal
        isOpen={showCreateFolder}
        onClose={() => setShowCreateFolder(false)}
        onCreate={(name) => {
          createNewFolder(name);
          setShowCreateFolder(false);
        }}
      />

      <CreateFolderModal
        key={folderToRename ?? "none"}
        isOpen={!!folderToRename}
        initialName={folders.find((f) => f.id === folderToRename)?.name ?? ""}
        onClose={() => setFolderToRename(null)}
        onCreate={(name) => {
          if (folderToRename) renameFolder({ id: folderToRename, name });
          setFolderToRename(null);
        }}
      />

      <CreateFolderModal
        key={`search:${searchToRename ?? "none"}`}
        kind="Saved Search"
        isOpen={!!searchToRename}
        initialName={savedSearches.find((s) => s.id === searchToRename)?.name ?? ""}
        onClose={() => setSearchToRename(null)}
        onCreate={(name) => {
          if (searchToRename) renameSearch(searchToRename, name).catch(() => toast.error("Couldn't rename search"));
          setSearchToRename(null);
        }}
      />

      <Suspense fallback={null}>
        <SettingsModal
          isOpen={settings.isOpen}
          initialSection={settings.section}
          onClose={settings.close}
        />
      </Suspense>

      <WhatsNewDialog entries={whatsNew.entries} onClose={whatsNew.close} />

      {/* Native app: the paywall once the trial ends, and the Enter license key screen (#301). */}
      <LicenseGate onSignOut={logout} pendingTotal={pendingCount.total + pendingCount.failed} />

      {/* Native app: a voice note cut off by a crash or kill is offered again (#1250). */}
      <VoiceDraftOffer />

      {/* Desktop app: the plain database an older build left couldn't sync its changes (#1362). */}
      <LeftoverResetDialog />

      {shareNote && canEdit && (
        <Suspense fallback={null}>
          <ShareNoteDialog
            isOpen={!!shareNote}
            onClose={() => setShareNote(null)}
            noteId={shareNote.docId}
            noteTitle={shareNote.title || "Untitled"}
            inSharedFolder={folders.some((f) => f.id === shareNote.metadata.folderId && f.isPublic)}
          />
        </Suspense>
      )}

      {/* Stays mounted: an unmounted open sheet leaves its back entry behind. */}
      <MoveToFolderDialog
        isOpen={!!moveNote}
        onClose={() => setMoveNote(null)}
        noteTitle={moveNote?.title || "Untitled"}
        currentFolderId={moveNote?.metadata.folderId ?? ""}
        folders={folders}
        onMove={(targetFolderId) => {
          if (!moveNote) return;
          // A note in a locked folder is locked, and a locked note isn't shared (#1427)
          const shared = moveNote.metadata.isPublic || moveNote.metadata.isCollaborative;
          if (shared && folders.some((f) => f.id === targetFolderId && f.locked)) {
            toast.error("Stop sharing this note first", { description: "A note in a locked folder can't be shared." });
            return;
          }
          void noteActions.moveToFolder(moveNote.docId, targetFolderId);
        }}
        onCreateFolder={findOrCreateFolderByName}
      />

      <KeyboardShortcutsModal
        isOpen={showKeyboardHelp}
        onClose={() => setShowKeyboardHelp(false)}
      />

      <ExtendPermissionDialog />
    </div>
  );
}
