# AGENTS.md - Journal App

## Project Overview

A premium, offline-first markdown note-taking app powered by **Homebase**. Built with React + TypeScript, React Query, shadcn/ui, TipTap editor, PGlite (WASM Postgres), Yjs CRDTs, and WebLLM.

> **Design Philosophy**: Notion/Obsidian-like — clean, minimal, professional. No gradients.

## Technology Stack

| Layer | Technology |
|-------|------------|
| Framework | React 19 + TypeScript 7 (typecheck; TS 6 kept for typescript-eslint) + Vite 8 |
| State/Data | PGlite live queries (`useLiveQuery`) for local data, React Query (@tanstack) for server state |
| UI | **shadcn/ui** + Tailwind CSS 4.2 + Radix UI |
| Editor | TipTap 3 (ProseMirror) + Yjs |
| Local DB | PGlite 0.6.x — Postgres 19 in a Web Worker (IndexedDB persistence, live queries, pg_trgm) |
| Backend | Homebase SDK `@homebase-id/js-lib` 0.0.7-alpha.86 (encrypted sync; from GitHub Packages) |
| AI | WebLLM — Qwen3.5 0.8B editor default, Qwen3.5 2B agent default |
| PWA | vite-plugin-pwa + Service Worker |
| Animations | Framer Motion |
| Testing | Vitest (integration) + Playwright (e2e) |
| Hosting | Cloudflare Pages (+ a Pages Function for `/share/*`) |

## SDK Utilities

**Always use Homebase SDK helpers** instead of writing custom utilities:

```typescript
import { getNewId, tryJsonParse, base64ToUint8Array } from '@/lib/utils';
// These re-export from @homebase-id/js-lib/helpers
```

## Project Structure

Generated from `git ls-files src functions e2e mcp`. `src/components/ui/` (shadcn primitives), barrel `index.ts` files and tests are not listed one by one.

```
src/
├── components/
│   ├── auth/                   # AuthGuard (returnUrl to /welcome), DotYouClientProvider/Context
│   ├── author/                 # AuthorImage
│   ├── circles/                # CircleOption (share dialog circle picker)
│   ├── contact/                # ContactImage
│   ├── editor/
│   │   ├── hooks/              # useImageDeletionTracker
│   │   ├── nodes/              # Image (ImageNode, imageSchema, imageLayout, ImageLightbox), NoteLink, LinkPreview,
│   │   │                       # Toggle, Callout, CodeBlockNodeView (live blocks), markdownParse
│   │   ├── plugins/            # Grammar, Autocomplete, FileHandler, Emoji, NoteLink/, SlashCommands/,
│   │   │                       # SearchAndReplace, collaboration, shortcuts, extensions.ts (headless schema)
│   │   ├── shared/             # ToolbarButton, ToolbarPopover, useToolbarState
│   │   ├── table/              # TableColumnMenu, TableRowMenu
│   │   ├── AIMenu.tsx          # AI rewrite dropdown
│   │   ├── BubbleMenuToolbar.tsx
│   │   ├── EditorContext.tsx
│   │   ├── EditorProvider.tsx  # Y.js doc init, extension config, image ingest, 2s debounced server save
│   │   ├── EditorToolbar.tsx   # Desktop toolbar
│   │   ├── editorExtensions.ts # Full extension list: headless schema + React node views
│   │   ├── EmojiPicker.tsx
│   │   ├── FindReplaceBar.tsx
│   │   ├── LinkedMentions.tsx  # Backlinks
│   │   ├── MobileToolbar.tsx   # Touch toolbar with safe-area
│   │   ├── NoteCover.tsx       # Cover image (add, reposition, remove), plus an optional dark-mode cover
│   │   ├── NoteLinkContext.tsx
│   │   ├── PeerNoteFallback.tsx / peerNoteStatus.ts  # Collaborator-owned note states
│   │   ├── SharedAccessPopover.tsx # Header "Shared" badge: who can open the note, owner's Manage…
│   │   ├── TablePicker.tsx
│   │   ├── TagInput.tsx
│   │   ├── TextAlignPicker.tsx
│   │   ├── TipTapEditor.tsx
│   │   └── TocPanel.tsx        # Table of contents
│   ├── layout/
│   │   ├── ChatBot.tsx         # Per-note AI assistant panel (logic in useAgentSession)
│   │   ├── HiddenNotesView.tsx # Trash / Archive management list
│   │   ├── NoteList.tsx        # Date-grouped notes, swipe/context menu, pull-to-refresh
│   │   ├── Sidebar.tsx         # Folders, search, settings
│   │   ├── SplashScreen.tsx    # Boot progress + DB boot-failure screen (Retry / open without legacy data)
│   │   ├── SyncStatus.tsx
│   │   └── TabBar.tsx          # Desktop multi-tab editing
│   ├── liveBlocks/             # LiveBlockFrame (sandboxed iframe), LiveBlockPreview (mermaid/svg/html/react)
│   ├── modals/
│   │   ├── ConfirmDialog.tsx
│   │   ├── CreateFolderModal.tsx
│   │   ├── ExtendPermissionDialog.tsx
│   │   ├── HistoryModal.tsx    # Version history list + restore (desktop toolbar, own notes only)
│   │   ├── KeyboardShortcutsModal.tsx
│   │   ├── SearchModal.tsx     # Cmd+K full-text + fuzzy search
│   │   ├── SettingsModal.tsx   # Re-exports components/settings/SettingsDialog
│   │   ├── ShareNoteDialog.tsx # One Share dialog (#682, #1593), two lanes: "Who can open the note" picks one of Only you / People (share/SharePeopleSection, useShareAccess) / Anyone with the link (share/SharePublicLink: public link, card, indexing), each a share/ShareAccessOption row; "Your feed" posts a copy to the owner's feed (share/ShareToFeed)
│   │   ├── SignOutConfirmDialog.tsx
│   │   └── WhatsNewDialog.tsx  # RELEASE_NOTES.md entries
│   ├── OdinImage/              # Homebase payload/thumbnail/preview image rendering, pickLoadSize
│   ├── providers/
│   │   ├── OnlineProvider.tsx
│   │   └── SyncProvider.tsx    # Sync orchestration and triggers (see Sync Architecture)
│   ├── pwa/
│   │   └── UpdatePrompt.tsx
│   ├── settings/
│   │   ├── SettingsDialog.tsx  # Tabbed dialog with a left nav; phones get MobileSettings
│   │   ├── MobileSettings.tsx  # Phone: grouped section list that drills into one page per section
│   │   ├── sections.ts         # Section registry (order = nav order)
│   │   ├── sections/           # Account, Appearance, AI (+ AIModelList), AgentAccess, Data, Shortcuts, About
│   │   ├── SectionHeader.tsx
│   │   └── SettingsRow.tsx
│   ├── share/                  # Public share page parts: ShareHeader, ShareFooter, ShareCardPreview,
│   │                           # PublicNoteImage, CopyableCodeBlock, CalloutAwareBlockquote, LiveBlockAwarePre
│   ├── ui/                     # shadcn/radix primitives
│   └── ErrorBoundary.tsx
├── contexts/
│   └── OnlineContext.ts
├── helpers/
│   ├── colors/hostnameColors.ts
│   └── dateGrouping.ts         # Today, Yesterday, Last Week, etc.
├── hooks/
│   ├── auth/                   # useAuth, useVerifyToken, useYouAuthAuthorization (app + drive slugs), useMissingPermissions
│   ├── circles/                # useCircle, useCircles
│   ├── connections/            # useConnectionInfo, useIsConnected
│   ├── image/                  # useImage (remote payload), useLocalImage (offline copy), useTinyThumb
│   ├── links/                  # useLinkMetadata, useLinkPreviewFetch
│   ├── queries/                # usePublicNote
│   ├── securityContext/        # useSecurityContext, useHasReadAccess, useHasWriteAccess
│   ├── useAccountSettings.ts   # Settings → Account (identity, sync, sign out)
│   ├── useAgentGrants.ts       # Settings → Agent access (load/save grants file)
│   ├── useAIPreferences.ts     # Settings → AI panel state
│   ├── useAISettings.ts        # AI feature toggles (localStorage, cross-tab sync)
│   ├── useAgentSession.ts      # ChatBot state and behaviour: runs the local agent, steps, Stop
│   ├── useContact.ts
│   ├── useDailyNote.ts         # Behind featureFlags.dailyNotes
│   ├── useDeviceType.ts        # mobile | tablet | desktop detection
│   ├── useDocumentTitle.ts     # document.title per screen
│   ├── useEditorAppearance.ts  # Editor font and column width
│   ├── useFolders.ts           # Folder CRUD
│   ├── useHasScrolled.ts
│   ├── useImportExport.ts      # Settings → Data import/export handlers
│   ├── useIntersection.ts
│   ├── useJournalWebsocket.ts  # Own-drive websocket → SyncService (700 ms batched queue)
│   ├── useKeyboardShortcuts.ts
│   ├── useLayoutUrlActions.ts  # ?action=search|new|collaborate URL params
│   ├── useLiveQuery.ts         # Shared, ref-counted PGlite live queries
│   ├── useMountedTabs.ts       # Desktop tab keep-alive policy (most recently used)
│   ├── useTabView.ts           # Scroll + selection of an unmounted desktop tab
│   ├── useNoteActions.ts       # Open / trash / archive / delete actions for lists and dialogs
│   ├── useNoteCollaboration.ts # Share a note with circles / revoke it (remote, invite, local metadata)
│   ├── useNoteListView.ts      # Note list for the current route (folder, tag, saved search, Shared, Trash, Archive)
│   ├── useNoteLock.ts          # Locked notes and folders (#1427): availability, Lock / Remove lock, Unlock
│   ├── useNoteTitleMap.ts      # Live id → title map for note-link chips
│   ├── useNotes.ts             # Note list + CRUD, pin, trash/archive, publish
│   ├── useOnlineContext.ts
│   ├── usePeerNoteContent.ts   # Fetch/revalidate a collaborator-owned note body
│   ├── usePeerNoteWebsocket.ts # Peer identity websocket for an open peer note
│   ├── usePendingImage.ts      # Not-yet-uploaded image from local bytes
│   ├── usePublicAuthor.ts
│   ├── useRecentEmojis.ts
│   ├── useOpenSharedNote.ts    # /open-shared: open a share link's note in the app
│   ├── useSaveSharedNote.ts    # /save-shared copy logic
│   ├── useSearchModal.ts       # Debounced search, keyboard nav
│   ├── useSessionPersistence.ts # Last note/folder
│   ├── useShareCardImage.ts    # 1200×630 link-card image
│   ├── useShareCardPreview.ts  # What a public link's card will show
│   ├── useSharePage.ts         # Public share page data
│   ├── useSidebarCollapse.ts
│   ├── useStorageInfo.ts       # Settings → Data storage used
│   ├── useSyncIndicator.ts     # Phone sync pill state (syncing/offline/error/failed, #1162)
│   ├── useSavedSearches.ts     # Saved searches: list, create, rename, change query, delete
│   ├── useSavedSearchNotes.ts  # A saved search's notes: live for filters, run on open for free text
│   ├── useSyncService.ts       # SyncContext consumer
│   ├── useTabManager.ts        # Multi-tab state (max 10, persisted)
│   ├── useTabRouting.ts        # Tabs kept in sync with the URL
│   ├── useTags.ts
│   ├── useTemplates.ts         # Behind featureFlags.templates
│   ├── useThemePreference.ts   # light | dark | system
│   ├── useVersionHistory.ts    # Snapshot list + restore for HistoryModal
│   ├── useWebLLM.ts            # Lazy-loaded AI engine with idle GC
│   ├── useWebsocketSubscriber.ts # Generic Homebase websocket subscription (own drive or peer)
│   └── useWhatsNew.ts
├── layouts/
│   ├── JournalLayout.tsx       # Authenticated shell: sidebar, note list, tabs/editor, dialogs
│   └── mobilePane.ts           # Which single pane mobile/tablet shows for a route
├── lib/
│   ├── agent/                  # Agent access (#164): grants.ts (resolver), editEngine.ts (markdown → minimal Yjs diff),
│   │                           # attribution.ts (agent:<client> → "Edited by …"). Shared with mcp/
│   ├── broadcast/
│   │   └── DocumentBroadcast.ts  # Singleton, BroadcastChannel API
│   ├── db/
│   │   ├── pglite.ts           # PGlite worker singleton, boot, move from an older engine, retry / skip
│   │   ├── pglite-worker.ts    # Web Worker entry — runs PGlite off main thread; restores a dump (restoreDump.ts)
│   │   ├── pglite-old-worker.ts # The retired engines' worker (oldEngines.ts): dumps an old database, or serves it
│   │   ├── databaseWorker.ts   # What the two workers share: serving a database, running a job
│   │   ├── pgliteWorkerHost.ts # Forked leader loop of PGlite's multi-tab worker
│   │   ├── localDatabases.ts   # The databases of each engine: names, existence, fingerprint, delete
│   │   ├── pglite-migrate.ts   # Which old database is left to move or delete, and the flags for it
│   │   ├── schema.ts           # Base tables, migration chain, schema_meta revision, trigram SQL
│   │   ├── syncErrorsSchema.ts
│   │   └── queries/            # All SQL queries, one module per table (index.ts re-exports)
│   ├── e2e/testHooks.ts        # E2E-only readiness hooks (never in the production bundle)
│   ├── editor/                 # cover.ts, extractHeadings.ts, extractNoteLinkIds.ts, linkPreview.ts
│   ├── history/                # Version history (local only, never synced)
│   │   ├── snapshot.ts         # captureSnapshot — called by PGliteProvider.compact()
│   │   ├── retention.ts        # selectSnapshotsToPrune — pure retention policy
│   │   └── restore.ts          # restoreSnapshot — setContent through the editor (undoable, syncs)
│   ├── homebase/
│   │   ├── config.ts           # App IDs and slugs, drive, file/data types, payload keys
│   │   ├── AgentGrantsDriveProvider.ts # Agent grants file on JOURNAL_DRIVE
│   │   ├── FolderDriveProvider.ts
│   │   ├── SavedSearchesDriveProvider.ts # One file per saved search on JOURNAL_DRIVE
│   │   ├── NotesDriveProvider.ts
│   │   ├── noteUploadMetadata.ts   # Note ACL / appData / header-content builders
│   │   ├── noteImagePayloads.ts    # Yjs content + image payload/thumbnail builders
│   │   ├── InvitationDriveProvider.ts # Collaboration invite files
│   │   ├── InboxProcessor.ts   # Remote change processing
│   │   ├── httpStatus.ts
│   │   ├── SyncService.ts      # Pull/push orchestration
│   │   └── sync/               # context, pull, push, merge (Yjs), imageUploads, peerNotes, savedSearches
│   ├── images/imageIngest.ts   # Downscale to 2560px, re-orient, strip EXIF before queueing
│   ├── importexport/
│   │   ├── ExportService.ts    # .md/.zip with YAML frontmatter and assets/ images
│   │   ├── exportNoteMarkdown.ts
│   │   ├── printNote.ts        # Export to PDF: the print dialog on the note alone (index.css "Print")
│   │   └── ImportService.ts
│   ├── notes/createNote.ts     # Save Yjs blob, index, queue for sync
│   ├── providers/              # ContactProvider, ContactSourceProvider, ShareProvider (guest reads)
│   ├── search/                 # findReplace.ts, searchPlan.ts (search box query → advancedSearch stages)
│   ├── share/                  # articleMeta, cardImage, markdownPipeline, publicCard (share page + card)
│   ├── sync/                   # WebSocketProcessQueue
│   ├── utils/                  # attachmentSrc, chunkReload, hash, initLogging, markdownTableParser,
│   │                           # memoryMonitor, shareSanitizeSchema, sw-safety
│   ├── webllm/
│   │   ├── engine.ts           # Grammar, autocomplete, rewrite, chat
│   │   ├── models.ts           # Model registry (Qwen3.5 0.8B/2B/4B, Qwen3 1.7B, SmolLM2 360M)
│   │   ├── worker.ts           # WebLLM worker
│   │   └── index.ts
│   ├── yjs/
│   │   ├── provider.ts         # PGliteProvider — Yjs persistence + auto-compaction
│   │   ├── flushPendingSave.ts # Teardown flush of the editor's debounced server save
│   │   ├── fragmentToMarkdown.ts
│   │   ├── imageRefs.ts
│   │   ├── loadDoc.ts
│   │   └── noteContent.ts
│   ├── bootProgress.ts         # Splash progress phases + boot error store
│   ├── changelog.ts            # RELEASE_NOTES.md parser for What's new
│   ├── featureFlags.ts         # Gates for shipped-but-unpolished features
│   ├── sharePath.ts            # isPublicSharePath
│   ├── storage.ts              # Device-local UI state (localStorage)
│   ├── yjs-utils.ts            # Markdown/plain text from a Yjs doc
│   └── utils.ts                # Re-exports from Homebase SDK + UI helpers
├── pages/
│   ├── Landing.tsx             # Welcome / login screen
│   ├── AuthFinalizePage.tsx    # OAuth callback
│   ├── EditorPage.tsx          # Main editor with toolbar (EditorPage.lazy.ts wraps it)
│   ├── EmptyEditorPage.tsx     # No-note-selected state
│   ├── OpenSharedPage.tsx      # Open a share link's note that is not public
│   ├── SaveSharedPage.tsx      # Save a copy of a shared note
│   ├── SharePage.tsx           # Public read-only note
│   └── ShareTargetPage.tsx     # PWA share target receiver
├── types/
│   └── index.ts                # All TypeScript interfaces
├── styles/
│   └── syntax.css              # Code block highlighting
├── __tests__/                  # Vitest integration/unit tests (stubs/ for virtual modules; live-block stubs in packages/live-blocks/test/stubs/)
├── App.tsx                     # Router + Provider stack
├── main.tsx                    # Entry point
├── globals.d.ts
├── index.css                   # Tailwind + custom CSS variables
└── sw.ts                       # Service Worker
functions/                      # Cloudflare Pages Functions (limited to / and /share/* by public/_routes.json)
├── index.ts                    # / : the app with the journal_session cookie, else the landing page (#913)
├── share/[[path]].ts           # Injects link-preview meta into the SPA shell
└── _lib/                       # shareMeta.ts (fetch + build meta, pure), types.ts
mcp/                            # Local stdio MCP server for agents (run with vite-node)
├── server.ts                   # Entry: serve, login, logout
├── createServer.ts             # Tool registration (4 read + 4 write tools)
├── runScript.ts                # run_script: agent JS in a QuickJS-wasm isolate (#1005)
├── tools/                      # read.ts, write.ts
├── drive.ts / client.ts        # Homebase drive access under Node
├── login.ts / credentials.ts   # App registration, OS-keychain credentials
├── config.ts                   # journal-mcp app id and slug
├── updateCheck.ts              # Daily npm check for the stale-version notice (#1035)
├── npmReadme.ts                # Builds the package README from README.npm.md + the live tool list
├── assets/                     # README banner (banner.svg source, render-banner.mjs → banner.png)
├── package/                    # npm package published by mcp-release.yml
└── README.md                   # Setup, tools, live-block authoring guide
e2e/                            # Playwright (see e2e/README.md)
├── <area>/*.spec.ts            # Backend-free specs (hermetic project)
├── <area>/*.live.spec.ts       # Live tier against a real Homebase
├── edge/                       # Pages headers/redirects/Function specs (wrangler pages dev)
├── live/                       # Live-tier setup, Docker identity, teardown
├── support/                    # actions, origin-guard, network-fence, make-cert, mcp-client
└── fixtures.ts
public/                         # Static assets, _headers (COEP/COOP), _redirects, _routes.json
scripts/                        # check-precache, release-notes, check-doc-paths, harness/
```

## Key Files

| File | Purpose |
|------|---------|
| `src/App.tsx` | Router + provider stack (React Query persister, auth, sync) |
| `src/layouts/JournalLayout.tsx` | Authenticated shell: sidebar, note list, tabs/editor, dialogs |
| `src/hooks/useLiveQuery.ts` | Shared, ref-counted PGlite live queries (local reads) |
| `src/hooks/useNotes.ts` | Note list + CRUD, pin, trash/archive, publish |
| `src/hooks/useFolders.ts` | Folder CRUD |
| `src/hooks/useNoteListView.ts` | Note list for the current route |
| `src/hooks/useAISettings.ts` | AI feature toggles, model selection |
| `src/hooks/useWebLLM.ts` | Lazy-loaded WebLLM with idle GC |
| `src/hooks/useTabManager.ts` | Multi-tab editing state |
| `src/hooks/useTabRouting.ts` | Tabs kept in sync with the URL (open, click, close) |
| `src/hooks/useLayoutUrlActions.ts` | `?action=search\|new\|collaborate` URL params |
| `src/hooks/useNoteCollaboration.ts` | Share a note with circles, revoke it |
| `src/hooks/useSessionPersistence.ts` | Last note and folder |
| `src/hooks/useSyncService.ts` | Sync context consumer |
| `src/hooks/useJournalWebsocket.ts` | Own-drive websocket notifications → sync |
| `src/hooks/usePeerNoteWebsocket.ts` | Websocket to a collaborator's identity for an open peer note |
| `src/hooks/useWebsocketSubscriber.ts` | Generic Homebase websocket subscription |
| `src/components/providers/SyncProvider.tsx` | Sync state + sync triggers (mount, visibility, online, websocket, retry) |
| `src/components/editor/EditorProvider.tsx` | Y.js doc init, extensions, image ingest, debounced server save |
| `src/components/editor/editorExtensions.ts` | Full TipTap extension list (with React node views) |
| `src/components/editor/plugins/extensions.ts` | Headless TipTap schema (shared with the MCP edit engine) |
| `src/components/editor/plugins/GrammarPlugin.ts` | AI grammar with hallucination guards |
| `src/components/editor/plugins/AutocompletePlugin.ts` | Ghost text suggestions |
| `src/components/settings/sections.ts` | Settings section registry |
| `src/components/modals/SearchModal.tsx` | Cmd+K search |
| `src/components/layout/SplashScreen.tsx` | Boot progress + boot-failure screen |
| `src/lib/broadcast/DocumentBroadcast.ts` | Cross-tab messaging singleton |
| `src/lib/db/pglite.ts` | PGlite singleton, boot, move from an older engine |
| `src/lib/db/dbHealth.ts` | In-flight PGlite calls, `SELECT 1` heartbeat, hang diagnostic (`db-hangs.log` via `src-tauri/src/diagnostics.rs`) and Reload recovery (#1467) |
| `src/lib/db/pglite-migrate.ts` | Finds, retires and deletes the databases of older engines |
| `src/lib/db/schema.ts` | Tables, migration chain, `schema_meta` revision |
| `src/lib/db/queries/` | All SQL queries, one module per table (`@/lib/db/queries`) |
| `src/lib/homebase/config.ts` | App IDs and slugs, drive config, payload keys |
| `src/lib/homebase/SyncService.ts` | Bidirectional Homebase sync |
| `src/lib/yjs/provider.ts` | PGlite Yjs persistence + auto-compaction |
| `src/lib/yjs/flushPendingSave.ts` | Push the last edits when an editor unmounts |
| `src/lib/images/imageIngest.ts` | Image downscale / EXIF strip before upload |
| `packages/live-blocks/` | `@2002bishwajeet/live-blocks`: the live-block runtime (kinds, frame CSP, previews, react/mermaid pieces), an npm workspace published by live-blocks-release.yml |
| `src/lib/agent/grants.ts` | Agent-access grant resolver (app + MCP server) |
| `src/lib/webllm/engine.ts` | Grammar, autocomplete, rewrite, chat |
| `src/lib/webllm/models.ts` | Available model registry |
| `src/lib/importexport/` | .md/.zip export (with images) and import |
| `functions/share/[[path]].ts` | Pages Function: link-preview meta for `/share/*` |
| `mcp/server.ts` | MCP server entry (`npm run mcp`, `mcp:login`, `mcp:logout`) |
| `e2e/README.md` | E2E conventions, layers, agent loop (canonical) |

### Data pattern

- **Local reads are PGlite live queries** through `useLiveQuery` (`src/hooks/useLiveQuery.ts`): one ref-counted subscription per (sql, params), parked with its last rows when the last consumer unmounts, suspended during bulk sync writes. Note lists, folders, sidebar counts, tags and note-link titles read this way, so a write to PGlite (local edit or sync pull) re-renders them without manual cache invalidation.
- **Server state is React Query** (`src/App.tsx`): profiles, circles, contacts, connection info, images, link metadata, public notes. Persisted to IndexedDB for offline use (`staleTime` 5 min, `gcTime` and persister `maxAge` 7 days).
- **Mutations write PGlite first, then reconcile remotely.** `useNotes` mutations update the local row and mark the sync record `pending` for the next push; trash/archive call the remote right away and roll the local change back if it fails (`applyArchivalStatus` in `src/hooks/useNotes.ts`). Remote deletes are queued when sync isn't ready.
- **Editor persistence is `PGliteProvider` + `DocumentBroadcast`.** Every Yjs update is stored in `document_updates` (compacted after 50 updates, with a version-history snapshot); `DocumentBroadcast` tells other editors and tabs to reload a doc and asks every provider to flush before a sync. Content reaches the server through `EditorProvider`'s 2 s debounced save (`syncNote`), and `src/lib/yjs/flushPendingSave.ts` pushes a still-pending save when the editor unmounts.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+K | Open search modal |
| Cmd+N | Create new note |
| Cmd+S | Swallowed — the editor auto-saves (no sync) |
| Cmd+F | Find in note — works with focus anywhere (`useKeyboardShortcuts` `findInNote`, via `activeEditor`); a Search result opens its note with Find on the matched word (`useFindOnOpen`) |
| Cmd+H | Find and replace (Find only on a read-only note) |
| Cmd+B | Bold |
| Cmd+I | Italic |
| Cmd+E | Inline code |
| Cmd+Shift+X | Strikethrough |
| Cmd+Shift+K | Add/edit link |
| Cmd+Shift+7 | Ordered list |
| Cmd+Shift+8 | Bullet list |
| Cmd+Shift+9 | Task list |
| Cmd+Z | Undo (Yjs-aware) |
| Cmd+Y / Cmd+Shift+Z | Redo (Yjs-aware) |
| Tab | Accept autocomplete suggestion |
| Escape | Dismiss autocomplete / slash commands |
| / | Open slash command menu |

## Homebase Configuration

| Constant | Dev | Prod |
|----------|-----|------|
| App ID | `38e160f1f815438a89eabc3a261e9952` | `c762ee784274473480919d8080d7a825` |
| App slug | `journal-dev` | `journal` |
| App name | `Journal (Local Dev)` | `Journal` |
| Note File Type | `605` | `605` |
| Note Data Type | `706` | `706` |
| Folder File Type | `606` | `606` |
| Folder Data Type | `707` | `707` |
| Drive Alias | `d5f411fa83fd4854a3bd7e974cc9bca9` | same |
| Drive Type | `30743710039d4b97bbd352f343d1c9df` | same |
| Drive slug / type slug | `notes` / `notes` | same |
| Private (ZK) drive alias / type (#1539, opt-in only) | `05ccb3a80d2741f5af7b3a333379f703` / `6ba39b9bc6fd4d38a65dca916cf5cea3` | same |
| Private drive slug / type slug | `private-notes` / `private-notes` | same |
| Agent grants file / data type | `607` / `708` | same |
| Agent notes (connector) drive alias / type (#1543) | `a08796d3eed14a5ebf35b8af923f26a7` / `d542c8fc7cb941088205ad6b12035c96` | same |
| Connector index file / data type, agent request file / data type | `608` / `709`, `609` / `710` | same |
| Connector read log file / data type (#1559) | `618` / `719` | same |
| Saved search file / data type (#1645) | `611` / `713` | same |
| Main Folder ID | `06cf9262-4eae-4276-b0d1-8ca3cf5be6f4` | same |
| Content Payload Key | `jrnl_txt` | same |
| Image Payload Prefix | `jrnl_img` | same |

Slugs (#142) give the app and its drive permanent, readable addresses on the identity (`/apps/journal/drives/notes`). They are sent at registration in `src/hooks/auth/useYouAuthAuthorization.ts`. Homebase never renames a slug and gives it out first-come per identity, so don't change them. The contacts drive request carries `contacts` slugs, which only apply if that drive doesn't exist yet. The MCP server registers separately as `journal-mcp` (`mcp/config.ts`).

Private notes (#1535, #1539): an identity that opts in (Settings -> Account, or the note list's one-time banner) signs in again asking for the private drive (`sharingModel: 'selectiveShare'`, no anonymous reads, subscriptions or attributes) and the app's ZK key (`zk_app_key=1`). `src/lib/homebase/zk.ts` holds the seam (`isZkEnabled()`, per identity in localStorage), keeps the app key and drive keys AES-GCM sealed in IndexedDB (the native app's store key, or a non-extractable per-device key on the web), refreshes the drive keys once per launch, and forgets them at sign-out. Without opt-in nothing changes: same drives, same sign-in. There is no build flag (#1541 removed `VITE_ZK_PRIVATE_NOTES`); an e2e spec's token holds no drive key, so its `e2e-zk-private-notes` switch makes `zkDriveReady()` true. The live tier proves it on a real server (#1554, `e2e/sync/zk-drive.live.spec.ts`, the last live spec, since the owner and peer stay opted in): opt-in, the move, a public copy, Private Share with the peer, a named editor who becomes a viewer and is then removed, while an outsider is refused (#1656), and an MCP token (signed in from the browser through `src/lib/agent/mcpApp.ts`) refused the journal and private drives by the server.

Once opted in (#1540), notes created from then on live on `JOURNAL_PRIVATE_DRIVE`: encrypted, Owner only, and with no plaintext `appData.tags` (tags stay in the encrypted content; `groupId` and `uniqueId` stay plaintext). `src/lib/homebase/noteDrive.ts` picks a note's drive from its sync record (`zk_drive`), and the SDK locks the key header with the drive key. Making such a note public (or publishing it to the feed) only flags it; `NotesDriveProvider` writes an unencrypted Anonymous copy to `JOURNAL_DRIVE` under the same uniqueId (share pages read it unchanged), refreshes it on each push, and deletes it when the note is made private or deleted. The copy has its own dataType (`PUBLIC_COPY_DATA_TYPE`), so pull and websocket never take it for a note. The private drive has its own pull cursor (`LAST_ZK_SYNC`), so a device that opts in later pulls it whole, and a device that holds no drive key yet creates new notes on the journal drive. Images on the private drive have no embedded preview: `OdinImage` reads the file's header once and fetches the smallest real thumbnail, passing the header (js-lib `header` option) so no read GETs it again. Folders stay on `JOURNAL_DRIVE`, as does a new note created already `isCollaborative` (`onZkDrive`).

Older notes move after the opt-in (#1541): after each sync that worked, `src/lib/homebase/sync/zkMove.ts` takes the identity's synced private notes one at a time. `NotesDriveProvider.copyNoteFrom` copies each to the private drive under its uniqueId with a new key (header content, folder, date, archival status, images, and `jrnl_txt` with its image srcs retargeted), reads the copy back and compares it; only then is the old file deleted and the record pointed at the copy (through `handleRemoteNote`). A copy left by a stopped run or another device is finished, not duplicated, and a journal-drive delete of a note whose copy exists switches the note instead of deleting it. Public notes stay. A shared note moves once everyone it's shared with has private notes (`canSharePrivately`): the copy is shared again through Private Share (below) before the old file goes, and collaborators follow it when they find the old file gone (`handleDeletedNote`, `revalidatePeerNote`); until then it is listed as not moved yet, and tried again on the next launch. Progress is the `zk_move` app_state row, shown in Settings -> Account with a retry for failed notes.

Sharing a note on the ZK drive (#1542) uses Private Share, not the ACL: `makeNoteCollaborative` keeps the ACL Owner, deletes a public note's public copy, and shares the file with each person through their own individual app circle (`ShareCircleProvider.personalCircle`; the server shares only with the drive's app's circles, never the owner's, so a chosen circle just names its members): editors Read and Write, viewers Read (js-lib `shareFiles`), then seals that circle's key to the person's private drive (`sealCircleKeyToMembers`; someone who hasn't opted in is named in a toast and gets it when the owner shares again) and withdraws every other share of the file; revoking withdraws them all. A share row only narrows what the person's other circles grant, so the provider first enrolls them in Journal's private drive circles (`jrnl-zk-edit` Read and Write, `jrnl-zk-view` Read), and taken out once no note of the owner's names them. A member reads and patches the note over peer on the owner's private drive, picked by the sync record's `zk_drive`: the key header opens with the circle key sealed to them, and the patch keeps the file key (`patchFile` `throughShare`). An opened key header (a peer websocket notification carries one) is never stored (`serializeKeyHeader`). `pullOwnerNow` queries the owner's private drive too when both have private notes (this device holds the key, and the owner's drive public key says `selectiveShare`; a 403 on either drive means nothing shared there), and `usePeerNoteWebsocket` subscribes to the drive the note is on. A note shared before opting in keeps the ACL model until #1541 moves it. Nothing is re-keyed when someone is removed: the server refuses their reads from then on, and the Share dialog says removing someone doesn't take back what they already opened.

## Database Schema (PGlite — 12 Tables)

Defined in `src/lib/db/schema.ts`: base tables in `initializeSchema()`, later columns and tables in `runMigrations()`. A database moved from an older engine also has the table `restored_database`: one row with the old database's fingerprint and the changes in it that had not synced (see PGlite Version Migration). One that the 0.5 build had moved before may also still have its empty marker table `pglite_legacy_migrated`.

### `schema_meta` — Applied schema revision
- `id` INT PK (always 1), `version` TEXT (`SCHEMA_VERSION`)
- When it matches, boot skips all schema DDL. Bump `SCHEMA_VERSION` whenever `runMigrations()` gains a statement

### `document_updates` — Yjs source of truth
- `id` SERIAL PK, `doc_id` UUID, `update_blob` BYTEA, `created_at` TIMESTAMPTZ
- Index: `idx_document_updates_doc_id` on doc_id

### `search_index` — Derived state for FTS and list rendering
- `doc_id` UUID PK, `title` TEXT, `plain_text_content` TEXT, `metadata` JSONB, `search_vector` tsvector, `vector_version` SMALLINT, `updated_at` TIMESTAMPTZ
- Indexes: btree on title, GIN on search_vector, expression indexes on `metadata->>'folderId'` and modified time, partial index on rows with `vector_version < 2`; GIN trigram on `journal_unaccent(title)` + content is created lazily by the first search that needs a body substring match (`ensureTrigramSearch()`) and then kept
- Search ignores accents (#1229): the `unaccent` extension (loaded in every PGlite the app creates) and the text search config `journal` (`english` with `unaccent` before the stemmer). `journal_search_vector(title, body, tags)` is the only place the vector expression lives: title weight A, tags B, body C. Every writer calls it and sets `vector_version = 2`; rows written before it (version 1) are rebuilt in batches of 200 by `runSearchReindex()` (`src/lib/db/searchReindex.ts`, started 20 s after the shell mounts by `useSearchReindex`), which then reclaims the space. `journal_unaccent(text)` is an IMMUTABLE wrapper so the title trigram index can use it. The body substring stage stays accent-sensitive

### `folders`
- `id` UUID PK, `name` TEXT, `created_at` TIMESTAMPTZ, `is_public` BOOLEAN (shared folder, #618)
- Main folder auto-created: `06cf9262-4eae-4276-b0d1-8ca3cf5be6f4`

### `sync_records` — Local-to-remote mapping
- `local_id` UUID PK, `entity_type` TEXT, `remote_file_id` TEXT, `version_tag` TEXT, `last_synced_at` TIMESTAMPTZ, `sync_status` TEXT, `content_hash` TEXT, `encrypted_key_header` TEXT, `author_odin_id` TEXT, `global_transit_id` TEXT, `dirty_generation` INT, `zk_drive` BOOLEAN (the note is on the private drive, #1540; never set back to false)
- Status values: `pending`, `synced`, `error`, `conflict`

### `pending_image_uploads` — Retry queue
- `id` UUID PK, `note_doc_id` UUID, `blob_data` BYTEA, `content_type` TEXT, `status` TEXT, `retry_count` INT, `payload_key` TEXT, `next_retry_at` TIMESTAMPTZ, `created_at` TIMESTAMPTZ

### `pending_image_deletions`
- `id` SERIAL PK, `note_doc_id` UUID, `payload_key` TEXT, `created_at` TIMESTAMPTZ, UNIQUE(note_doc_id, payload_key)

### `sync_errors` — Error tracking with retry
- `id` SERIAL PK, `entity_id` UUID, `entity_type` TEXT, `operation` TEXT, `error_message` TEXT, `error_code` TEXT, `retry_count` INT, `next_retry_at` TIMESTAMPTZ, `created_at` TIMESTAMPTZ, `resolved_at` TIMESTAMPTZ

### `job_queue` — Background tasks
- `id` SERIAL PK, `job_type` TEXT, `payload` JSONB, `status` TEXT, `error_message` TEXT, `created_at` TIMESTAMPTZ, `processed_at` TIMESTAMPTZ
- `snapshot-prune` is the only job: `claimDailyJob` (queries/maintenance.ts) gives it at most one run a day across tabs

### `app_state` — Session persistence (key-value)
- `key` TEXT PK, `value` JSONB, `updated_at` TIMESTAMPTZ

### `saved_searches` — Named searches (#1645)
- `id` UUID PK, `name` TEXT, `query` TEXT (the search dialog's syntax, as typed), `modified` BIGINT (ms), `deleted` BOOLEAN, `pending` BOOLEAN, `file_id` TEXT, `version_tag` TEXT
- `pending` rows go up on the next sync; a `deleted` row stays, hidden, until its file is deleted

### `document_snapshots` — Version history (this device only, never synced)
- `id` SERIAL PK, `doc_id` UUID, `state_blob` BYTEA, `state_vector` BYTEA, `preview` TEXT, `word_count` INT, `created_at` TIMESTAMPTZ
- Index: `idx_snapshots_doc_created` on (doc_id, created_at DESC)
- Written by `PGliteProvider.compact()` before the update log is replaced (skipped if the newest snapshot is under 5 min old or has the same state vector); pruned by `selectSnapshotsToPrune` (all < 24 h, one per UTC day to 30 days, one per ISO week after, max 50; then weekly ones go oldest first until the rest fit 3 × the newest snapshot or 32 KB, whichever is larger) on every save and in a daily pass over every note (`runDailySnapshotPrune`, started by `useDailySnapshotPrune` in JournalLayout), which then runs `VACUUM` (`VACUUM FULL`, which shrinks the file, when it pruned a quarter of the bytes or more) + `CHECKPOINT`
- WAL: PGlite runs Postgres single-user, where nothing checkpoints on its own; `wal_recycle=off` (`src/lib/db/startParams.ts`) makes each `CHECKPOINT` delete old segments. `reclaimSpace`/`checkpoint` run after the daily prune, Trash empty, sign-out and imports (#1054)

## PGlite Version Migration

PGlite runs in a **Web Worker** (`src/lib/db/pglite-worker.ts`) via `PGliteWorker` for off-main-thread DB operations. The engine version is stamped in `localStorage['journal-pglite-version']` (currently `'0.6'`; `null` = PGlite 0.3).

**Why a logical dump:** PGlite 0.6 runs Postgres 19, 0.5 ran 18, 0.3 and 0.4 ran 17. Postgres refuses a data dir written by another major version, and physical data-dir copies can't cross a major. Upgrades use `pg_dump` (from `@electric-sql/pglite-tools`) against the old engine and restore the SQL into the new one.

**Databases (`src/lib/db/localDatabases.ts`):** one per engine, so an older build's is never written by the live engine.

| Engine | Plain | Encrypted pair |
| --- | --- | --- |
| Postgres 19 (live) | `idb://journal-db-pg19` | `journal-data-19.a`/`.b` |
| Postgres 18 (`pglite-v5`) | `idb://journal-db-pg18` | `journal-data.a`/`.b` |
| Postgres 17 (`pglite-v4`, reads 0.3 too) | `idb://journal-db` | none |

**Desktop app encryption (#1361):** on macOS, Windows and Linux (`usesEncryptedDatabase()` in `src/lib/db/databaseKey.ts`) the page gets a 32-byte key from the OS keychain (`database_key` in `src-tauri/src/db_key.rs`, which only the app's `http://localhost:{PORT}` origin may call), imports it non-extractable with pglite-cipher's `importKek`, and sends it to the worker. The worker then opens pglite-cipher's `EncryptedFs` on the IndexedDB pair `journal-data-19.a`/`.b` (`createWorkerFs` in `src/lib/db/workerFs.ts`) instead of a data dir. pglite-cipher is loaded only on that path, by dynamic `import()`. An encrypted database only moves from an encrypted one (below), never from a plain one, and the version stamp is not used there. A missing keychain entry fails the boot (`DatabaseKeyMissingError`) and never makes a second key.

**Desktop recovery (#1362, `openDesktopDatabase()` in `pglite.ts`):** a plain database an older build left is never copied into the encrypted store. At boot its unsynced changes are counted (`openLeftover()`, `countUnsyncedChanges`): with none, the encrypted database opens and the plain one is deleted after that; with some, that launch runs on the plain database (`isLeftoverSession()`) so the normal sync sends them, and the first launch that finds it all synced deletes it. One it can't read is kept. When a sync in that launch fails or leaves changes it stopped retrying (`leftoverPushFailed`), `LeftoverResetDialog` offers the reset with the count. A missing key, or an encrypted store the engine refuses with `CorruptStoreError` (the worker posts `journal-open-error`, so the boot fails instead of hanging), shows the reset on `BootErrorScreen`. The reset (`resetLocalData()` in `localReset.ts`) is only ever the user's click: it closes the database for the page, deletes every database in the table above, then calls `reset_database_key` (a new keychain key only when the entry is gone) and reloads; the empty database fills with the normal first sync. The Postgres 17 `journal-db` is never read there: the desktop boot deletes it after the encrypted database opens when it exists, without a sync step (its notes are on Homebase), and the reset deletes it too; the PWA path moves it.

**Desktop app lock (#1363):** off by default. On macOS (LocalAuthentication: Touch ID, else the account password) and Windows (Windows Hello through `IUserConsentVerifierInterop`), `src-tauri/src/app_lock.rs`; Linux has no biometric API, so `security_status` reports it unavailable and Settings never offers it. Its switch is the `app-lock` file in the app data dir: while it exists, `database_key` asks first and answers `{ locked: "cancelled" | "failed" }` (never cached) until the owner is confirmed. `set_app_lock` asks before turning it on. The page keeps a copy in localStorage (`journal-app-lock`, `appLockOn()` in `bridge.ts`; `getSecurityStatus()` takes the key command's value) for what it decides itself: `notesVisibleOutsideApp()` is false while the lock is on unless "Show notes outside the app" was turned on (turning the lock on purges once; encryption alone hides nothing), and `useAppLockGate()` keeps `JournalLayout` on the splash until the database opens, so the restored query cache never shows a note. Lock now and "Lock after N minutes hidden" (`journal-app-lock-after`, default off; `useLockWhenHidden`) call `lock_database` (forgets the key), set the `journal-app-locked` session flag and reload; `loadDatabaseKey()` then throws `DatabaseLockedError` without asking, and `BootErrorScreen`'s lock screen Unlock clears the flag and retries. A Linux without a Secret Service (keyring's `NoDefaultStore`) on the first launch gets a salt (`database-key-salt`) instead of a key: `database_key` answers `{ passphrase: salt }` from then on, the page asks for a passphrase (`PassphraseNeededError`, kept in memory only) and derives the key with PBKDF2-SHA256, 600,000 iterations; a `WrongKeyError` asks again, and the reset makes a new salt. Settings -> Security (`useSecuritySettings`) shows the encryption line, the lock, Lock after and Lock now only where `usesEncryptedDatabase()`.

**Phone encryption and app lock (#1364):** the iOS and Android apps run the same code: `usesEncryptedDatabase()` is true in every Tauri app (on Android only once opted in, below), and `db_key.rs` has the same commands there. Only where the key is kept and how the owner is confirmed differ. iOS keeps the key in the data protection keychain (keyring's `apple-native-keyring-store`, `protected`, access policy "after first unlock, this device only", so never synced to iCloud or restored onto another phone); Android keeps it in an app-private SharedPreferences file encrypted with an Android Keystore key (`android-native-keyring-store`, which reads the ndk-context Tauri sets up), and `res/xml/data_extraction_rules.xml` / `backup_rules.xml` leave that file out of backups and transfers. A restored phone has the `database-key-made` file but no key, so it boots into the #1362 reset. The lock uses `tauri-plugin-biometric` from Rust (`MobileAuthenticator` in `app_lock.rs`): offered when its `status()` says Face ID, Touch ID or a fingerprint or face is set up, and the prompt allows the passcode or screen lock as the fallback. `Info.ios.plist` has `NSFaceIDUsageDescription`, without which Face ID never shows.

**Android encryption is an experimental opt-in (#1435):** off by default (`ANDROID_ENCRYPTION_DEFAULT = false` in `src/lib/db/databaseKey.ts`; true makes it the default). The per-device choice is `journal-android-encryption` in localStorage (`androidEncryptionOn()` / `setAndroidEncryption()`), read before boot. Settings -> Security on Android (`onAndroid()`) has "Encrypt notes on this device" with the Experimental badge and "Slower to open on large accounts."; turning it on confirms first. `switchAndroidEncryption()` in `src/lib/appLock.ts` turns the app lock off first when opting out (it gates the key; a refusal keeps encryption on), runs the sync to push unsynced changes, stores the choice and reloads; the boot then does the move: opting in is the #1362 path (`openDesktopDatabase()`), opting out `leaveEncryptedStore()`. With it off, `encryptionOff()` is true and `usesEncryptedDatabase()` false, so Android runs the PWA path: the plain database, the plain query cache and unload copies, no `database_key` call, and Settings -> Security shows no encrypted line and no app lock. What only needs the Tauri app, not the database key, is gated on `inTauriApp()` and stays: the sign-in in the keychain (`auth-secrets` is its own Android Keystore entry, never behind the lock: `main.tsx`, logout, finalize) and locked notes and folders (`useNoteLock`, `confirm_owner`). `prepareNativeBoot()` skips `removePlaintextLeftovers()` and the close flush there. `leaveEncryptedStore()` in `pglite.ts` is #1362 in reverse: an app lock left on goes first, quietly (`set_app_lock` off asks nobody), then the encrypted database left behind (opted out, or a v2.73.14-17 install) is opened once with its key and its unsynced changes counted. With none, it is deleted with the sealed query cache (bytes in `journal-query-cache`) and the sealed unload copies (`removeSealedCopies()`), and the plain database opens and fills through the first sync; with some, that launch runs on it (`isLeftoverSession()`, the same reset prompt) so the sync sends them; a missing key, a `CorruptStoreError` or a `WrongKeyError` deletes it; changes it can't count keep it for a later launch. Nothing is copied between the two.

**No plaintext outside the database (#1429):** the native app writes no note text or Homebase secret to its web view's other stores. `loadDatabaseKey()` also derives a store key (HKDF-SHA256 of the same key bytes, AES-GCM, non-extractable); `seal`/`unseal` in `src/lib/db/sealed.ts` use it, and `loadStoreKey()` never asks the keychain itself (one Touch ID prompt): it waits for `loadDatabaseKey()`'s latest attempt and fails with it. The react-query cache (`journal-query-cache`, `queryCacheStorage()` in `src/lib/queryCache.ts`) is sealed: locked, a missing key or another key's value make the restore throw, so the persister deletes it and the app starts empty; a plain copy is deleted unread; the reset and every logout (web too) delete it. The unload copies of edits and of a title (`unsavedEdits.ts`, #1691) are sealed (`sealed:` prefix), asynchronously, with a per-note generation so a late older seal never overwrites a newer copy; closing a desktop window waits up to 1.5 s for the page (`journal://flush-before-close` → `close_flushed`, `src/lib/native/closeFlush.ts`); the reset deletes them. At boot `removePlaintextLeftovers()` strips older builds' tab titles and recent searches and re-seals plaintext copies. Desktop tabs are stored without titles (`useTabRouting` fills every tab's title from the notes), and recent searches stay in memory for the launch. The sign-in (`APSS`, `BX0900`, the only keys `db_key.rs` accepts, each capped so the entry stays far under Windows' 2560-byte limit) lives in a second keychain entry (`auth-secrets`; `auth_secrets` / `set_auth_secret` / `clear_auth_secrets` in `db_key.rs`, same origin rule, never behind the lock; an entry that isn't JSON reads as empty). odin-js's peer tokens (`odin_peer_token_*`) stay in memory only. `installSecureStorage()` (`src/lib/native/secureStorage.ts`, via `prepareNativeBoot()` in `main.tsx` before the first render; a read error shows the boot error screen) wraps `Storage.prototype` so those keys are read from memory and each write goes to the keychain, then moves what localStorage still has into it; other windows follow a change through `journal://auth-secrets-changed`. Finalize `await flushSecureStorage()`, which rejects when a write failed; logout calls `clearSecureStorage()` (deletes the entry) and throws instead of reloading when that fails. A Linux without a keychain answers `unavailable` and keeps them in localStorage. The web never loads any of this. The iOS picture of the last screen (#1654) is one more file: AES-GCM with its own HKDF key from the same key bytes, complete file protection, in the caches folder (no backup).

**What still lies in plaintext outside the database:** files other iOS processes need, in the App Group `group.id.biswa.journal` (#1097). iOS encrypts them at rest by their protection class, and the whole container stays out of iCloud backups.

| File | Holds | Until | Protection class |
| --- | --- | --- | --- |
| `Bridge/snapshot.json` | Titles and 120-character snippets of the 20 newest notes; only ids while the notes are hidden outside the app | The next write; sign-out or an account switch deletes it | `completeUntilFirstUserAuthentication`: widgets draw while the device is locked |
| `Bridge/Actions/<id>.json` | The text a widget or an intent queued | The app has saved it (each launch and return to the app); sign-out or an account switch deletes it | `complete` |
| `Shares/` | Text, links and images from the Share Extension (#1018) | The app has saved them | `complete` |

**Moving an older database (#1731, `openBesideOld()` and `moveDatabase()` in `src/lib/db/pglite.ts`):** when `findOldDatabase()` finds one (an IndexedDB existence check; no engine is loaded without one), one tab moves it under the `journal-db-migrate` Web Lock, in a browser and in the native app alike:

1. **Dump** in `pglite-old-worker.ts`, then stop that worker: two engines at once don't fit in a phone's memory. The old database is loaded into memory and never written. Its fingerprint (`databaseFingerprint()`) must be the same before and after the load, or a tab on an old build wrote to it and it is read again. A Postgres 17 database is opened with the 0.4 engine, or the 0.5 one when that refuses it (it is Postgres 18 then); 0.3 kept its tables in `template1`, which is dumped when `postgres` has no notes. The SQL stays bytes in memory (`pgDumpBytes()`), never a File, which Chromium can page to disk.
2. **Restore** in a `pglite-worker.ts` of its own (`restoreDump()`): one transaction, which also writes the old fingerprint and a digest of each unsynced change (`listUnsyncedChanges()`) to the table `restored_database`, on a filesystem that writes nothing to IndexedDB until the whole database is there (`createDetachedFs()`). So a new database without tables was cut short, and is cleared and restored again.
3. **Open** the new database, and note the old one as retired in that state (`journal-pglite-retired`). A later launch deletes it (`deleteRetiredDatabase()`), but not while a tab holds its leader lock or when it was written to since. In that case its unsynced changes are counted, and with some that launch runs on it to sync them (`openLeftover()`). The ones in `restored_database` don't count: the new database has them, and one that sync stopped retrying would bring every launch back to the old database. Sign-out (`deleteOtherDatabases()`) and the reset delete all of them.

**When a move fails** the launch runs on the old database with its own engine, and the next launch tries again; after two moves that never ended (the system stopped the tab), one launch opens the old database without trying. The app never opens an empty database while an old one holds data: when a Postgres 17 database can't be opened either, `LegacyMigrationError` fails the boot, `getDatabase()` caches the rejection and `BootErrorScreen` in `src/components/layout/SplashScreen.tsx` offers **Retry** (`retryDatabase()`). After a second failure it also offers **open without legacy data** (`bootWithoutLegacyData()`), which sets the `journal-pglite-skip-legacy` and `journal-pglite-legacy-kept` flags, keeps the database and leaves the version unstamped so a later launch can still recover it. The splash shows "Updating your notes database" with a percent during a move.

**Bundles:** `separateOldEngines` in `vite.config.ts` builds the old worker and all that only it loads into `assets/pglite-v4/` and `assets/pglite-v5/`. Neither is precached (`scripts/check-precache.mjs` fails the deploy if one is). While a new build's service worker installs, it caches `pglite-v5/` on a device that still has a plain Postgres 18 database (`src/sw.ts`), as the launch that moves it may be offline.

**IMPORTANT — When bumping PGlite:**

1. `@electric-sql/pglite` and `@electric-sql/pglite-tools` must move together: pglite-tools pins an **exact** pglite peer version (pglite-tools 0.5.4 ↔ pglite 0.6.4). Don't let Dependabot bump one without the other. Its pg_dump also has to read the older servers.
2. `src/lib/db/pgliteWorkerHost.ts` is a fork of pglite 0.6.4's worker leader loop. Its drift guard (`src/__tests__/pgliteWorkerHost.test.ts`) fails on any pglite bump; re-port the listed changes onto the new upstream code.
3. If the Postgres major changes: install the outgoing engine as an alias (`npm install pglite-vN@npm:@electric-sql/pglite@0.N.x`), add its databases to `localDatabases.ts` and its engine to `oldEngines.ts`, give the live one new names, and bump `PGLITE_VERSION`. In `vite.config.ts` add the alias to `optimizeDeps.exclude` and to `separateOldEngines`.
4. These run the real engines end to end and must pass: `src/__tests__/pgliteMove.test.ts` (launches that move, are stopped, or fail), `src/__tests__/pgliteLegacyDump.test.ts` (Postgres 17) and `e2e/boot/pg18-move.mobile.spec.ts`.

Current state: `pglite-v5` (0.5.x) and `pglite-v4` (0.4.x) are dependencies, used only for moves. The app no longer ships a 0.3 engine (removed in `408ce3d`); a 0.3.x alias stays in devDependencies only so the tests can write real 0.3 databases. Remove each once all users have moved. A Postgres 17 database that the 0.5 build had finished with but could not delete is left until sign-out or a reset: proving that nothing in it was left behind would take the old engine on a launch with nothing to move.

## AI Integration

### Available Models (`src/lib/webllm/models.ts`)

Each model has a job: `editor` (autocomplete, grammar, rewrite) or `agent` (the assistant). A GPU without `shader-f16` loads the model's `q4f32_1` build.

Each model also has a `ramTier` (16 or 24 GB), from `vramMB`: up to about 4,000 MB is 16. An integrated GPU can use about half of the RAM, so a 16 GB laptop has room for about a 4 GB model. The download dialog names the tier for agent models; `deviceMemory` under 8 warns for every agent model (browsers cap it at 8); `probeDevice()` asks for the `high-performance` adapter, the one web-llm loads on; a load that runs out of GPU memory says "Not enough memory for this model. Try <next smaller model>." (`outOfMemoryMessage`).

| Model | Job | Download | VRAM | Tier | Default |
|-------|-----|----------|------|------|---------|
| SmolLM2 360M | editor | ~250 MB | ~380 MB | 16 | the low-end fallback |
| Qwen3.5 0.8B | editor | ~600 MB | ~1.6 GB | 16 | Yes (editor, since #1265) |
| Qwen3.5 2B | agent | ~1.1 GB | ~2.2 GB | 16 | Yes (agent, since #1023) |
| Qwen3.5 4B | agent | ~2.4 GB | ~3.9 GB | 16 | "Higher quality" |
| Qwen3 1.7B | agent | ~1.1 GB | ~2.0 GB | 16 | the agent default before #1023 |

Saved settings with no `agentModelId` (from before #695) keep Qwen3 1.7B (`PREVIOUS_AGENT_MODEL_ID`), so a model that is already downloaded does not download again. A saved choice stays as it is, except Qwen3 4B, Qwen 2.5 3B and Hermes 3 3B (removed after #1023, `REMOVED_AGENT_MODEL_IDS`), which fall back to Qwen3.5 2B, and Llama 3.2 1B, Qwen 2.5 0.5B and Qwen 2.5 1.5B (Qwen 2.5 removed in #1265, `REMOVED_EDITOR_MODEL_IDS`), which fall back to Qwen3.5 0.8B.

**Agent eval (#706):** `npm run eval:ai -- <model id>` or `npm run eval:ai -- --all` (every agent model plus Qwen 2.5 1.5B as the floor) runs the 20 tasks in `e2e/evals/tasks.ts` (find, read and answer, open-note edits, cross-note writes, a refusal) against the real model in the e2e dev app (`playwright.evals.config.ts`, `127.0.0.1:5174`). Local only: it needs a WebGPU adapter, so it never runs in CI, and `npm run e2e` does not pick it up. Chromium starts with `--enable-unsafe-webgpu` (plus Vulkan on Linux), headless when there is no display; weights are cached in `~/.cache/journal-ai-evals`; only Hugging Face and `raw.githubusercontent.com` get past the network fence. Every proposal is accepted through the e2e hook `startAgentEval`. Each task is checked on the final state (answer, tools called, the target note's blocks), not the wording; the checkers are unit-tested in `src/__tests__/agentEvalChecks.test.ts`. `--gpu igpu|dgpu` picks the GPU and `--candidates` runs the #1023 candidates. Results go to `e2e/evals/results/<date>-<gpu>-<machine>-<model>.json` (the machine is `EVAL_MACHINE`, else the adapter's vendor and architecture plus the host name, so runs on different machines do not overwrite each other; files from before #1023 have no machine) and a markdown table is printed. The agent default is the best success rate within about 2.5 GB VRAM (the smaller one on a tie). The first run (2026-10-27, GTX 1650 Ti 4 GB, `q4f32_1` builds) left it at Qwen3 1.7B: every candidate passed fewer than half of the edit tasks (Hermes 3 best with 3/8), and Qwen3 4B did not run in 4 GB. After the small-model rules (#914, results in `results/2026-10-27-914-*.json`), Qwen3 1.7B passes 13/20 with 4/8 edits; Hermes 3 has 2/8 edits and Qwen 2.5 3B 1/8. The #1023 run on an M1 Pro (16 GB, integrated GPU, `results/2026-11-09-igpu-apple-metal-3-*`) made Qwen3.5 2B the default (16/20, 7/8 edits, p50 28 s) and added Qwen3.5 4B as "Higher quality" (18/20, 7/8 edits, p50 44 s); Phi-4 mini, Gemma 3 1B and Ministral 3 3B scored 6-7/20 and are not in the catalogue. No 24 GB-tier model is listed.

### AI Features
- **Grammar checking**: GrammarPlugin with inline wavy underlines, 3s debounce, hallucination filtering
- **Autocomplete**: Ghost text via AutocompletePlugin, 500 ms debounce, Tab to accept
- **Rewrite**: 8 styles — Proofread, Rewrite, Friendly, Professional, Concise, Summary, Key Points, List/Table
- **Chat**: The ChatBot panel is the local agent (`useAgentSession` → `runAgent`): it calls the notes tools on this device, shows each step, and has Stop. No web search; nothing leaves the device. Two replies in a row that are not JSON end the run with "This model could not follow the assistant format" (#796); `toAgentEngine` drops the empty `<think>` block web-llm puts before the reply when thinking is off
- **Agent edits (#701)**: the editor tools (`read_open_note`, `insert_paragraph`, `replace_text`, `format_text`; `set_block_type` is defined but not offered, see #702) only build a proposal. `approveEdit` (`src/lib/agent/approveEdit.ts`) queues it; the `AgentEditPreview` plugin (`src/components/editor/plugins/AgentEditPreview.ts`) shows it in the note with a bar to Accept (Enter) or Reject (Escape). Accept rebuilds the edit against the current note and applies it with `dispatchUndoStep`, so one Cmd+Z undoes it. Closing the note, switching tabs or Stop rejects it
- **Small-model rules (#914)**: `toolsFor(request)` offers only the read-only tools when the user's words have no change verb (`CHANGE_WORD` in `agentLoop.ts`), so a question can't write. When edit tools are offered and a note is open, `runAgent` puts the note's blocks in the history up front, as a `read_open_note` call already made (a refusal that said "read first" was tried: no model recovered from it). An accepted write that the model sends again (same tool and args) is refused like a repeated read. The agent's tool descriptions are one sentence each (the registry tools get shorter agent copies; MCP keeps the full ones), and the system prompt lists each tool as `name(required, optional?)`
- **Agent writes to other notes (#702)**: `append_to_note` and `create_note` (no folder = Main) run the registry handlers over `createLocalWriteDeps` (`src/lib/agent/local/localWriteDeps.ts`: Yjs diff, `search_index`, pending sync record, `notifyDocumentUpdated`, and a version-history snapshot of the note before an append). `proposeWrite` first runs the tool against deps that write nothing, so a refused call (excluded or trashed note, bad folder, body image) fails before the user is asked. `append_to_note` on the open note does not get there: the loop turns it into a paragraph at the end of the note (`appendToOpenNote`), previewed and accepted like an edit. `approveWrite` queues the proposal; the panel shows it as `AgentWriteCard` (markdown as plain text, Accept / Reject) and only Accept runs the write. `AGENT_TOOLS` is at its limit of 8: these two replaced `list_notes` and `set_block_type`
- **Long notes (#1025)**: the in-app `get_note` takes `{ id, section? }`. A note longer than the note length (1,500 characters in a 4,096-token window, `noteLengthFor`) comes as its title, length and `outline` (the first block and the headings, from the registry's `getNoteOutline`) plus `Call get_note with section "<heading>" to read a part.`; `section` (with or without its `#` marks) returns that part as markdown (`getNoteBlocks`), cut at the note length. `section` is in the turn schema only once an outline has been shown (the system prompt lists `get_note(id)`, and the outline's note says how to read a part), and it counts only on a long note whose outline the model has seen (the open-note seed or an earlier `get_note`); otherwise the loop drops it. A note that fits comes whole, section or not. With `section` offered from the start, the 2B model passed the user's question as one on short notes and looped (#1025 eval). A long note with no heading comes as cut markdown, as before. The open-note seed of a long note is its first block and headings with their numbers. A catalogue model can set `contextWindow`, passed to `engine.reload` as `context_window_size`; the loop takes its window from `AgentEngine.contextWindow` (default `CONTEXT_WINDOW`, 4,096). Every model is still at 4,096: set a larger one only where the eval shows the load still fits on `igpu`
- **Rewrite (#703)**: `AIMenu` runs `rewriteText` on the editor model and turns the result into a proposal (`src/lib/agent/rewriteEdit.ts`) for `approveEdit`, so it shows and is accepted like an agent edit
- **Slash commands**: `/ask` and `/summarize` open the ChatBot panel (`/summarize` sends the request); `/rewrite` opens the AI menu for the selection. They talk through `aiRequests` (`src/lib/agent/aiRequests.ts`)
- **Idle GC**: Auto-unloads model after 5 minutes idle to reclaim ~2-3 GB memory
- **Mobile**: Disabled on phone-sized screens on the web and in the Android app (insufficient memory)
- **iOS app (#1143)**: `useAISupported` / `aiSupportedOn` (`src/hooks/useAISupported.ts`) replace the screen-size gate in the iOS app with a device check (`src/lib/webllm/ios.ts`): a WebGPU adapter (WKWebView has it from iOS 26), web-llm's smallest buffer limits (256 MiB buffer, 128 MiB storage binding) and at least 7 GiB of physical memory from `invokeNative('premium', 'device_memory')` (8 GB devices; `None` in the Simulator and without `native/`, so AI stays hidden there). It gates the Assistant panel, the AI slash commands and the AI settings section. Models over 2,300 MB (`fitsIOS`) are hidden. The download dialog always notes cellular data (WKWebView has no `navigator.connection`), and auto-load on launch skips a model that is not cached. While a model is in memory and the page is visible, `localStorage['journal-ai-running-model']` names it; if the page dies, the next launch moves it to `journal-ai-crashed-models`, shows "This model was too large for this device." and `initWebLLM` refuses it from then on

- **Apple on-device model (#1266)**: in the iOS app on Apple Intelligence devices (iOS/iPadOS 26), the premium plugin `journal-apple-ai` (Foundation Models, `native/apple/JournalAppleAi`) runs the editor jobs and `chat`. `APPLE_MODEL` (`apple-on-device`, `models.ts`) is not in `AVAILABLE_MODELS`; Settings → AI lists it first under Writing help when `checkAppleModel()` (`src/lib/webllm/apple.ts`, asked in `checkIOS`) says it can run. `initWebLLM` loads it as `appleEngine`, a web-llm-shaped `chat.completions.create` over the plugin's `generate` (system messages become the instructions; `response_format.schema` becomes guided generation, used by the grammar check as `{ errors }`). Nothing downloads (`isModelCached` and `confirmDownload` say so), and the crash marker skips it. The first launch where it can run makes it the writing-help model unless the user picked a model other than the WebLLM default (`adoptAppleModel`, once per device, `journal-ai-apple-default`). The assistant stays on WebLLM (owner decision: its 4,096-token window is too small for the agent). The plugin's `generate` also streams (`onChunk` channel), for the voice-note formatter (#1248) until #1262. macOS answers unavailable for now

### Settings
- Stored in `localStorage['journal-ai-settings']`
- Cross-tab sync via StorageEvent
- Toggles: enabled, autocompleteEnabled, grammarEnabled, modelId

## Development

Install and first run are in `README.md` (Node ≥ 22, and a GitHub token with `read:packages` in a project `.npmrc` for `@homebase-id/js-lib`).

```bash
npm ci
npm run dev        # HTTPS on dev.dotyou.cloud:5173
npm run build      # typecheck (tsc -b, TypeScript 7) + vite build
npm run lint
npm run test       # vitest run
npm run test:watch
npm run test:ui    # visual dashboard
npm run e2e        # Playwright, hermetic project (see e2e/README.md)
npm run mcp        # local MCP server (see mcp/README.md)
npx vite-node -c scripts/bench/vite.config.ts scripts/bench/seed-large-db.ts -- --notes 10000   # size/open-time benchmark on a large account (wrap in heavy)
npx vite-node -c scripts/bench/vite.config.ts scripts/bench/search-bench.ts -- --notes 10000      # advancedSearch p50/p95 per query; reuses a seed-large-db --keep dir (wrap in heavy)
```

**Dev server**: `vite.config.ts` serves HTTPS on `dev.dotyou.cloud:5173` with the committed **Let's Encrypt** certificate `dev-dotyou-cloud.crt`/`.key`. `dev.dotyou.cloud` resolves to `127.0.0.1` in public DNS, so no hosts entry is needed. Let's Encrypt certificates last 90 days; the current one expires 2026-11-03 (`openssl x509 -in dev-dotyou-cloud.crt -noout -enddate`); renewing it means committing a new pair. Dev and preview also send `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Opener-Policy: same-origin` (for WebLLM/SharedArrayBuffer); production gets the same from `public/_headers`.

**E2E origins** never use the dev cert or host: `vite --mode e2e` serves plain HTTP on `127.0.0.1` (`:5174` dev, `:4173` preview), the edge tier runs `wrangler pages dev` on `127.0.0.1:8788`, and the live tier uses `https://e2e.dotyou.cloud:4443` with a throwaway certificate that `e2e/support/make-cert.mjs` generates locally (into the ignored e2e/.certs directory).

## Deploy and release

- A push to `main` deploys a Cloudflare Pages **preview** (`deploy-cloudflare.yml`, `--branch=preview`), never production.
- Landing page (#913): the app stays at `/`. The landing site (`site/`, `npm run site:build`, Vite `base` `/landing/`) is copied into `dist/landing/`. `functions/index.ts` serves `/` as the app when the request has the `journal_session` cookie or does not accept HTML (the service worker's precache), and as `landing/index.html` otherwise, with `Cache-Control: private, no-cache` and `Vary: Cookie, Accept`. The cookie is a routing hint, not auth (`src/lib/sessionHint.ts`): set on sign-in and on every signed-in boot, cleared on logout, which goes to `/`. The landing page's head script sets it for a browser that has `APSS` but no cookie and reloads, hidden. The service worker sends a page load of `/` to the network first and falls back to the precached shell offline or after 3 s without an answer. Specs: `e2e/edge/landing.spec.ts`.
- Production changes only with a release: run **Manual Release** (`manual-release.yml`, patch/minor/major). It pushes over SSH with the `RELEASE_DEPLOY_KEY` deploy key (the main ruleset's bypass actor) and otherwise uses `github.token`: it bumps `package.json`, updates `CHANGELOG.md`, commits `chore(release): X.Y.Z [skip ci]`, pushes tag `vX.Y.Z`, creates the GitHub release, then calls `deploy-cloudflare.yml` (production branch `main`) on that tag.
- Store builds (#1304): `ios-release.yml` (macOS runner) and `android-release.yml` (Linux) send every push to `main` to TestFlight and the Play internal track, and Manual Release calls them in `submit` mode for the tag: App Review (`scripts/asc-release.mjs`, latest wins) and the Play track in the `PLAY_RELEASE_TRACK` variable. Both are off until the repo variable `STORE_BUILDS` is `true`; `dry_run` builds unsigned and uploads nothing. Secret names are in each workflow's header.
- `mcp-release.yml` (`mcp-v*` releases, patch/minor/major) bumps journal-mcp itself (the plugin and site run `journal-mcp@latest`, so they need no bump), publishes it to npm (trusted publishing, OIDC, no token), pushes `chore(mcp): X.Y.Z [skip ci]` with the same deploy key, attaches the `.tgz` and the Claude Desktop extension `.mcpb` to the release, and never deploys the app. `dry_run` attaches both to a draft `mcp-vX.Y.Z-dry-run` release and publishes and pushes nothing.
- **Release notes:** a PR with a change users can see adds one file in `release-notes/` (for example `release-notes/783-dialogs.md`) with bullets under `### New`, `### Changed` or `### Fixed`, written in ASD-STE100 Simplified Technical English (rules at the top of that file). Users read it in the app's What's new dialog and on the GitHub release. Do not edit `RELEASE_NOTES.md` itself: every PR adding a bullet there made open PRs conflict. Manual Release moves the files into `RELEASE_NOTES.md` under the new version, deletes them, and fails if there are none. `CHANGELOG.md` stays the generated commit log.

## Agent harness

`/implement <epic#|issue#…>` (`.claude/commands/implement.md`) works every unblocked `agent-ready` issue unattended:

- `scripts/harness/select.mjs` picks issues: open, `agent-ready`, not `needs-design`/`blocked`, no open PR, and every issue on its `Depends on:` line closed. Epics expand recursively to their sub-issues. The `agent-ready` label is the queue; pass issue or epic numbers.
- The `implement-epic` workflow (`.claude/workflows/implement-epic.js`) runs 2 issues at a time: an implementer in its own worktree (effort follows `Size:`), a fresh Sonnet verifier that runs the issue's `## Verification` (e2e commands excepted) and reviews the diff, 1 fix round, then a PR labelled `agent-harness` with `Closes #N` and the check table.
- No agent runs e2e or Playwright locally (#1324): agents write and update specs (which take the screenshots the issue asks for) and list them with `npx playwright test --list`; CI runs every e2e spec, and its `e2e-evidence` job posts the screenshots on the PR. The orchestrator checks those images before merging; developers can still run e2e by hand.
- The harness never merges a draft PR or one labelled `hold`, and never marks a PR ready; held PRs are reported as `held: <reason>`.
- `--dry` prints the selection table and starts nothing. `--loop` waits for you to merge/close an `agent-harness` PR, then selects the next wave (stops when nothing is left, or after 12 h). `--max N` caps a wave (default 3). Start it from a fresh session to keep token use down.
- A STOP condition or still-failing verification comments on the issue and adds `blocked`; remove the label to make it selectable again.
- Heavy commands go through `scripts/harness/serial.sh` (one build/test/lint at a time). The owner is the only merge gate.

## Private native features (`native/`)

Paid native code (license and paywall #301, desktop extras #1013-#1016) lives in the private repo `2002Bishwajeet/journal-native-features`, mounted as the **optional** submodule `native/` (owner decision on #306). A clone without it builds, tests, lints and deploys exactly as before; public CI never checks it out. Get it with `git submodule update --init native` (needs access to the private repo). Its own `AGENTS.md` has the details.

- **Web:** `@premium` (Vite alias in `vite.config.ts` and `vitest.config.ts`, tsconfig `paths`) is `native/web/index.ts` when it exists, else `src/lib/premiumStub.ts`. Every export the real module adds needs a stub export with the same type. Load it only in the native app: `if (isNativeApp()) await import('@premium')`.
- **Rust:** `src-tauri/build.rs` sets `cfg(journal_premium)` when `native/rust/mod.rs` exists, and `lib.rs` then compiles that file as `mod premium`; otherwise an inline stub. `premium::register(builder)` adds plugins before journal's `.setup`. Premium crate dependencies go in the public `src-tauri/Cargo.toml`, so `Cargo.lock` is the same either way.
- **Premium plugin commands:** the web app is served from a remote origin, so every command needs a permission. `native/rust/plugins.txt` lists them (build.rs generates `allow-<command>` for each) and the plugin grants them at runtime; `src-tauri/capabilities/` stays free of premium names. The plugin names are in `window.__JOURNAL_NATIVE__.plugins`; the web calls a command with `invokeNative(plugin, command, args)` from `src/lib/native.ts`, which resolves to `undefined` when `hasNativePlugin(plugin)` is false (the public build and the web). Tests in `native/web/__tests__/` run with `npx vitest run native/web` (and with the rest of `npm run test` when `native/` is present).
- **Android and iOS:** `src-tauri/gen/android/settings.gradle` includes `:journal-premium` from `native/android/premium` when it exists. iOS extension targets come from `native/apple/targets.json` through `npm run native:ios:targets` (run by `npm run tauri:ios:init`). See `src-tauri/README.md`.
- **Committing a submodule change (e.g. #1013):** in `native/`, `git checkout -b <branch> origin/main`, commit and push there; in journal, `git add native` (bumps the gitlink) with the public part (stub exports, Cargo deps). Open a PR in each repo and link them. Merge the private PR first, then point the gitlink at the merged `main` commit before the journal PR merges.
- **Verify both builds:** with `native/` and with it moved aside: `npm run build`, `cargo test` in `src-tauri`.

## Code Conventions

- **Minimize useState**: Derive state during render when possible
- **Extract hooks**: Complex state logic goes in `src/hooks/`
- **Keep pages clean**: Pages only compose components
- **Use SDK utilities**: `getNewId()`, `tryJsonParse()`, `base64ToUint8Array()` from `@/lib/utils`
- **Lazy loading**: Dynamic imports for heavy modules (WebLLM ~7MB, ImportService, ExportService)
- **Avoid over-optimization**: No `useCallback`/`useMemo` unless profiling shows need
- **No `any` type**: Always use proper types. Use library-provided types (e.g. `CommandProps` from `@tiptap/core`), module augmentation (`declare global`/`declare module`), or generics instead of `any`. If there is genuinely no way to avoid `any`, stop and explain why to the user before proceeding.
- Every `eslint-disable*` needs `-- <reason>`; `@ts-ignore`/`@ts-nocheck` are banned; `@ts-expect-error` needs a description (tests only).

### UI Floors & Motion

Enforced minimums for all UI components. Do not go below these:

- **Font size**: `text-xs` minimum. No arbitrary `text-[9px]` or `text-[10px]`.
- **Disabled opacity**: `disabled:opacity-50` minimum. Do not use `disabled:opacity-30`.
- **Muted text opacity**: text uses `text-muted-foreground` with no opacity modifier, so it keeps 4.5:1 (#1700, `src/__tests__/mutedText.test.ts`). Icons and separators may use one.
- **Animation timing**: fast = `duration-100`, normal = `duration-200`, slow = `duration-300`. Avoid non-scale values like `duration-[75ms]`, `duration-[120ms]`, `duration-[150ms]`.
- **Reduced motion**: global rule in `src/index.css` zeroes all CSS transitions/animations under `prefers-reduced-motion: reduce`, except loading spinners (`animate-spin`). JS-driven animations should additionally check `useReducedMotion()`.
- **Motion tokens** (#857): phone surfaces and dialogs take their curve and duration from one set of tokens, never a literal: CSS custom properties in `src/index.css` `:root` (`--ease-standard`, `--ease-exit`, `--duration-push`, `--duration-sheet`, `--duration-sheet-exit`, `--duration-fade`, `--duration-press`; in Tailwind `duration-(--duration-sheet) ease-(--ease-standard)`) and `src/lib/motion.ts` for framer-motion (`transitions.push`, `.sheet`, `.sheetExit`, `.fade`, `.press`). `src/__tests__/motion.test.ts` keeps the two equal.

  | What moves | Motion | Curve | Duration |
  |---|---|---|---|
  | Push and pop between screens (`slideNavigate`), Settings drill-down | Horizontal slide: the top screen moves the full width over the one under it, which moves 30 % with a slight dim | `--ease-standard` | `--duration-push` (350 ms) |
  | Bottom and full sheets, the phone assistant panel | Slide up; drag follows the finger; a short drag springs back with the release velocity (`transitions.sheet`, also pull-to-refresh) | open `--ease-standard`, close `--ease-exit` | open `--duration-sheet` (400 ms), close `--duration-sheet-exit` (250 ms) |
  | Search on a phone (`SearchModal`) | Fade | open `--ease-standard`, close `--ease-exit` | open `--duration-sheet`, close `--duration-sheet-exit` |
  | Centred alerts and dialogs, their overlay | Fade plus scale from 0.95 | `--ease-standard` | `--duration-fade` (200 ms) |
  | Tab bar and New note button | Fade up 12 px when they show; hide at once (a push carries them off) | `--ease-standard` | `--duration-fade` |
  | New note button press | Scale to 0.94 | `--ease-standard` | `--duration-press` (100 ms) |
  | Swipe-row snap, bar title | Snap or fade | `--ease-standard` | `--duration-fade` |
  | Tab switches | None: iOS switches tabs at once | | |

  Under `prefers-reduced-motion: reduce` slides do not run (`slideNavigate` skips the view transition; the global rule zeroes CSS; framer-motion follows `MotionConfig reducedMotion="user"`); drags still follow the finger. A navigation during a running slide goes without one.
- **Phone sheets** (#823): contextual actions and pickers are a bottom sheet or `ActionSheet`; forms are a full sheet; only short confirmations are a centred alert. Use `ResponsiveSheet` (`src/components/ui/responsive-sheet.tsx`) so desktop keeps the dialog. The primitive is `src/components/ui/sheet.tsx`: the grabber and header drag it down to close, it follows the iOS keyboard, and Back closes it.
- **iOS page height** (#1699): `fill_screen` (`src-tauri/src/lib.rs`) turns off the WKWebView scroll view's safe-area insets before the first load. WebKit otherwise takes them off the page's height, and keeps that height after it reads `viewport-fit=cover`. The page covers the screen and pads itself with `env(safe-area-inset-*)`.
- **iOS keyboard** (#1300): iOS scrolls the whole page to show a focused field, which moves every top bar. In the iOS app, `src-tauri/src/ios_keyboard.rs` stops that scroll before it is drawn: the WKWebView scroll view's delegate puts the offset of a page that fits back in `scrollViewDidScroll:`. `keepPageInPlace` (`src/lib/keyboardViewport.ts`, started in `main.tsx`) scrolls a page that fits the window back to the top (Safari shows that scroll for a moment) and scrolls the focused input or textarea above the keyboard in its own container. A full-screen phone surface takes its height from `--dialog-max-h` (dialogs, via `followKeyboard`) or `--sheet-bottom` (sheets) so it ends at the keyboard; do not use `h-dvh` for one. iOS opens the keyboard only for a `focus()` inside the tap, so New note on a touch layout goes through `createNewNote` (`src/lib/newNoteFocus.ts`, #1730): an unseen field takes the focus in the tap and hands it, with any text typed, to the title.
- **iOS launch** (#1654): when iOS ended the app in the background, the next launch shows a picture of the last screen until `window.__JOURNAL_RESTORED__` (`src/lib/resumeRestore.ts`), then fades it out; after a second a progress line runs on top. `src-tauri/src/last_screen.rs` saves the picture that `webview_recovery.rs` takes on leaving the foreground, and deletes it when the app is active again. The page allows or forbids it on every change (`mayKeepScreen` in `src/lib/native/lastScreen.ts`: signed out, app lock, notes hidden outside the app, an unlocked note, a failed boot, a launch that goes to another screen); forbidding deletes it and takes it off the screen. A new full-screen error or a new reason to hide notes must call `forgetLastScreen()` or join `ScreenFacts`.

## Testing

`e2e/README.md` is the canonical description of the test layers, conventions and agent loop. This section is the short version.

### Testing policy (#196)

- **Integration first.** The default verification is an integration test: Vitest in Node (`src/__tests__/`), real PGlite + real Yjs, no server. Drive/network calls are stubbed at the app's provider boundary with per-test canned values. This carries most coverage: DB/SQL, sync bookkeeping, image queues, Yjs merging, routing/URL logic, parsers. Runs on every PR.
- **E2E only for core flows.** Playwright specs in `e2e/`. Backend-free specs (`*.spec.ts`, the `hermetic` project on `127.0.0.1`) run on every PR via `npm run e2e`. Realtime, websocket, second-device and MCP flows are live-tier specs (`*.live.spec.ts`) against a real Homebase: `npm run e2e:live` locally (hand-logged-in identity) or `npm run e2e:live:docker` (throwaway Docker identity); in CI they run nightly and on PRs labelled `e2e-live`, never as a required check. Pages headers and the share Function are covered by `e2e/edge/` (`npm run e2e:edge`). The HAR-recorded layer described in #196 was dropped (#202, superseded by the live tier).
- **Agents never run e2e or Playwright locally** (harness or one-off, #1324): on the 16 GB machine it starves everything else. They run lint, `npm run build` and `vitest related`; CI runs the e2e specs and publishes their screenshots. Developers can still run e2e by hand.
- **E2E cost.** One behaviour run per spec; both themes are screenshots inside it (`screenshotInBothThemes` / `inBothThemes` in `e2e/support/actions.ts`) unless the assertion is theme-specific. Never wait on a fixed timer for a save: use `waitForNoteSaved(page)`.
- **No behavioural fakes of Homebase.** Never add an in-memory/stateful imitation of the drive; stub only at the provider boundary in integration tests, or use a real backend in E2E.
- Bug fixes: regression test at the lowest layer that reproduces the bug.
- Test names describe behaviour, not implementation (e.g. "should return only collaborative notes sorted by modified desc").
- `npm run test` must pass before any commit.

### Test Setup

- **Location**: `src/__tests__/` (virtual-module stubs in `src/__tests__/stubs/`)
- **Framework**: Vitest (30s timeout, files run in parallel on up to 4 workers, Node environment)
- **Naming**: `<feature>.test.ts`
- **Run**: `npm run test` (all) or `npx vitest run src/__tests__/<file>.test.ts` (single)
- **E2E**: `npm run e2e` (all hermetic specs, preview build on `127.0.0.1:4173`), `npm run e2e:dev -- <spec>` while iterating (dev server on `127.0.0.1:5174`). See `e2e/README.md`.

## Performance and Best Practices

- **Lazy Loading**: Heavy modules (WebLLM, ImportService, ExportService) use dynamic `import()`
- **Concurrent Features**: `useTransition` for non-urgent state updates
- **Suspense**: Wrap async components in `<Suspense>` boundaries
- **Debouncing**: Editor → search_index (500ms), editor → server save (2s), grammar (3s), autocomplete (500ms), search (150ms), session save (500ms)
- **Yjs Compaction**: Auto-compact after 50 updates
- **Query Caching**: React Query with IndexedDB persistence (7-day `gcTime` and `maxAge`, 5-min `staleTime`)
- **Code Splitting**: Manual Vite chunks for WebLLM, PGlite, TipTap, UI

## Sync Architecture

Bidirectional sync with Yjs CRDTs for conflict resolution:

1. **SyncProvider** (`src/components/providers/SyncProvider.tsx`) — React context. There is no periodic timer; a full sync runs:
   - on mount, once the sync service is ready (after the one-time sync-record migration);
   - when the tab becomes visible, throttled to once per 60 s;
   - when the browser comes back online;
   - when the websocket reconnects (`useJournalWebsocket`), plus per-file handling of `fileAdded`/`fileModified`/`fileDeleted` notifications in between;
   - as a retry after a failed sync (5 s backoff) or when skipped pushes/uploads become due;
   - manually: Sync now (sync status button, Settings → Account), pull-to-refresh on the note list.
   On a phone, home, note lists and Shared show a running sync, offline, or a failed sync in a pill in the bar above the large title (`MobileSyncPill`, `useSyncIndicator`, #1162); it is hidden when idle.
   Between full syncs, an edited note is pushed on its own (`syncNote`) by the editor's 2 s debounced save (`EditorPage` → `EditorProvider` `onSave`) and by the share dialog. Cmd+S does not sync; it is only swallowed.
2. **SyncService** (`src/lib/homebase/SyncService.ts`, steps in `src/lib/homebase/sync/`) — Pull/push orchestration
3. **PGliteProvider** (`src/lib/yjs/provider.ts`) — Persists Yjs updates, auto-compaction
4. **DocumentBroadcast** (`src/lib/broadcast/DocumentBroadcast.ts`) — Cross-tab sync

### Sync Flow

```
Editor (Yjs) ←→ PGliteProvider ←→ DocumentBroadcast ←→ SyncService ←→ Homebase
                                                              ↓
                                                     InboxProcessor (pull)
                                                     NotesDriveProvider (push)
                                                     FolderDriveProvider (push)
```

### Sync Lifecycle
1. Flush all active PGliteProviders (pending edits → DB)
2. Pull remote changes via InboxProcessor
3. Merge Yjs documents for conflicts (CRDT)
4. Push local pending changes (folders sequential, notes parallel ×5)
5. Process pending image uploads (exponential backoff)
6. Pull and push saved searches (`sync/savedSearches.ts`): all their files are listed each time, the newer `modified` wins, a delete always wins, and a failure never fails the sync
7. Update sync status in UI

### DocumentBroadcast API

```typescript
import { documentBroadcast } from '@/lib/broadcast';

documentBroadcast.notifyDocumentUpdated(docId);     // Notify editors to reload
await documentBroadcast.requestFlushAndWait();        // Flush all providers
const unsub = documentBroadcast.subscribe(handler);   // Listen for messages
```

## Routes

| Path | Component | Auth |
|------|-----------|------|
| `/` | EmptyEditorPage | Yes |
| `/:folderId` | EmptyEditorPage | Yes |
| `/:folderId/:noteId` | EditorPage | Yes |
| `/share-target` | ShareTargetPage | Yes |
| `/voice` | VoicePage (voice-note capture, `@premium`'s `VoiceCapture`; native only, the web redirects to `/`). In-app entry points (#1258: mic buttons, tray, hotkey) open it with router state `VoiceEntry` that starts recording into the current folder and tag; `journal://voice` (any page or app can send it) opens it waiting for a tap | Yes |
| `/save-shared?identity=&file=` | SaveSharedPage (saves a copy of a shared note; logic in `useSaveSharedNote`) | Yes |
| `/open-shared?identity=&file=` | OpenSharedPage (opens a share link's note that is not public, or says no access; logic in `useOpenSharedNote`) | Yes |
| `/welcome` | Landing | No |
| `/auth/finalize` | AuthFinalizePage | No |
| `/share/:identity/:noteId` | SharePage | No |
| `*` | Redirect to `/` | — |

## Feature areas (landed epics)

Short maps of how each finished epic works. The e2e folder named in each is where its specs live.

### E2E platform (#196)

`e2e/README.md` is canonical: layers, conventions, scripts, the agent loop and safety rules. Playwright config is `playwright.config.ts` (hermetic, edge, quarantine) and `playwright.live.config.ts` (live tier). Tests only ever run on test origins (`127.0.0.1:4173`, `127.0.0.1:5174`, `127.0.0.1:8788`, `e2e.dotyou.cloud:4443`), never on `dev.dotyou.cloud:5173` or your real identity; `e2e/support/network-fence.ts` and `e2e/support/origin-guard.ts` enforce it. The policy is in Testing above.
### Welcome note (#1283)

- `useWelcomeNote` (JournalLayout) runs `seedWelcomeNote` (`src/lib/onboarding/welcome.ts`) once the first sync settles: an identity with no notes (trashed included) gets one "Welcome to Journal" note from `welcomeNote.md`, opened. Never again: the `welcome-note-seeded` flag in `app_state` plus a marker file on the drive (`WelcomeSeededDriveProvider`, file type 617, sync never queries it) cover other devices. An unreachable drive counts as unmarked. Hermetic e2e skips it through `e2e-skip-welcome-note` in `e2e/fixtures/hermetic-auth.json`.


### Agent access / MCP server (#164)

- `mcp/` is a local stdio MCP server (run with `vite-node`, `npm run mcp`) with its own Homebase app registration (`journal-mcp`, `mcp/config.ts`), approved once with `npm run mcp:login -- <identity>`; credentials live in the OS keychain (`mcp/credentials.ts`). It has no local DB: every call reads and writes the connector drive (`JOURNAL_CONNECTOR_DRIVE`, #1543) directly, so the app and the server meet only at that drive. Setup and the tool list are in `mcp/README.md`; the Claude Code plugin is in `plugins/journal/`, and `plugins/journal-online/` (#1512) points Claude Code at the hosted server instead.
- Grants: Settings → Agent access (`src/components/settings/sections/AgentAccessSection.tsx`, `src/hooks/useAgentGrants.ts`) sets each folder or note to none / read / write; default none, a note grant beats its folder's, and `excludeFromAI` notes are always hidden. Stored as one grants file on the drive (`src/lib/homebase/AgentGrantsDriveProvider.ts`, file type 607, fixed unique id) and resolved by `src/lib/agent/grants.ts`, which the server re-reads on every call.
- Grants are enforced by Homebase (#1543): the MCP's grant is Read+Write on the connector drive and Write on the feed only (`mcpDriveRequests`, `mcp/config.ts`), and no MCP holds a ZK key. The app (`useAgentConnector` in `JournalLayout`, a pass after each full sync; `src/lib/agent/connectorMirror.ts`, pure rules in `src/lib/agent/connector.ts`) copies the granted notes there, never a locked or excludeFromAI one, re-copies a changed original, deletes an ungranted copy, and writes an index of each copy's access that the server reads as its grants. An agent's write to a Read+write copy is Yjs-merged into the original (a new note in a write folder becomes a real note on its home drive); a read-only copy's is dropped and the copy rewritten. `share_note` leaves a request file the app carries out with no click (or marks refused); `request_access` leaves one the owner approves or declines in Settings → Agent access. Limits (#1559): read access lasts 30 days (`readUntil` in the grants file, `src/lib/agent/grants.ts`) unless renewed in Settings → Agent access; once it has ended, or the owner turns it off or revokes, a pass deletes every copy (notes agents made are still taken in first). The MCP's `get_note` appends the note id and time (no content) to a log file on the connector drive, capped at `MAX_READ_LOG` entries, which Settings shows. Older MCP logins still hold `JOURNAL_DRIVE` and only the owner can change that (#1558): `createDriveDeps` refuses every call while its token has an explicit grant there (`src/lib/agent/oldGrant.ts`) and returns the owner console app page link, and Settings → Agent access shows a dismissible notice to anyone with a grants file (the app cannot read another app's registration). The owner console's appupdate deep link only adds drives, so no pre-filled removal exists. No MCP release until this lands. Tools carry `readOnlyHint` / `destructiveHint` annotations (`readOnly` and `destructive` in the registry), and `get_note` / `search_notes` results sit in a per-call `untrusted-note-content` envelope (`mcp/createServer.ts`).
- Edits are minimal Yjs diffs (`src/lib/agent/editEngine.ts`, `updateYFragment`), uploaded with the fetched version tag and retried on conflict, so concurrent edits merge. Agent writes set `lastEditedBy` to `agent:<client>`, shown as "Edited by …" (`src/lib/agent/attribution.ts`).
- Block edits (#560): `get_note` with `format: "blocks"` lists top-level blocks by id, the Yjs item id (`client:clock`) of the block's element, which sync keeps since it only merges updates. `edit_block` (`editBlock` in `editEngine.ts`) writes Yjs at that block, table row, column or cell only, so other blocks and cells keep their items and column widths.
- Covers (#516): `set_note_cover` / `clear_note_cover`. The image (file path or `data:` URI) is read by `mcp/imageSource.ts` and checked by `src/lib/images/imageBytes.ts` (PNG/JPEG/WebP by magic bytes, ≤ 5 MB, metadata stripped without a canvas), then uploaded through `addImageToNote` with the image as its own thumbnail. Reuse both for body images.
- Body images (#415): in markdown passed to `create_note`, `append_to_note`, `replace_in_note` (`new_text`) and `update_note`, `![alt](<path or data: URI>)` is uploaded (`editWithBodyImages` in `src/lib/agent/tools/write.ts`) and swapped to `attachment://…` by the markdown parse (`imageSrcs` in `editEngine.ts`) before the Yjs write. All images are read and checked first, so a bad one fails the call with nothing written; `create_note` creates the note empty, then writes the body, and trashes it if that fails.
- Leak guards (#948): opening a note fetches some URLs with no click (`autoFetchedUrls` in `editEngine.ts`: `http(s)` images, link preview cards, any URL in a mermaid block), so a write refuses a new one with a query string or credentials or over 100 characters, and more than 5 new ones in a call (`assertNoDataInFetchedUrls` in `src/lib/agent/tools/write.ts`); one the note already has stays. `replace_in_note` and `edit_block` check the note as the edit leaves it, since they can splice a URL together (`markdownAfter`). Short URLs across repeated writes can still carry a little, so a write's result has a `note` naming the hosts, and saying when the note is public (`writeNotices`). Not caught: an html or react block navigating its own frame; the app's Report-Only CSP (#671) would stop it if enforced. A mermaid block now runs in the no-network frame of an html block (#946), so its URLs no longer load at all; the check still counts them.
- What agents are told (#519): `initialize` instructions (a ~20-line feature summary in `mcp/createServer.ts`) and `get_authoring_guide`, which returns an index or one section of `mcp/AUTHORING.md` (inlined via `?raw` and cut on its headings in `src/lib/agent/tools/authoringGuide.ts`, #1004; a renamed heading there must be renamed in that file too). The markdown tools' descriptions only point to it. Document a new block, react import or CDN host there: `mcpServer.test.ts` fails otherwise, and `mcpRoundTrip.test.ts` round-trips every documented feature through the server.
- Scripts (#1005): `run_script` (MCP only, registered in `mcp/createServer.ts`, not the shared registry) runs agent JS in a fresh QuickJS-wasm isolate per run (`mcp/runScript.ts`, `quickjs-emscripten-core` + the single-file sync variant, so the wasm is inlined in the bundle). Its `journal` functions return promises that call the registry tools' `execute` with zod-parsed input, so grants and leak guards hold; `loadImage` and `trashNote` are replaced with refusals (owner decision: no trash from scripts). Limits: 10 s of CPU spent inside QuickJS (interrupt handler; awaiting the drive doesn't count), 64 MB, 200 reads / 50 writes (the run ends at the first over), 8000 output characters, 8 tool calls in flight. Output, error included, goes in the untrusted envelope. The API's `.d.ts` is the `script` guide section; `mcpRunScript.test.ts` checks it names exactly `SCRIPT_API`.
- Claude Desktop extension (#1457): `npm run mcp:mcpb` (`mcp/mcpb.ts`) packs the built server, manifest (`user_config.identity` → `JOURNAL_MCP_IDENTITY`), icon and the keychain module's macOS/Windows builds into `mcp/journal-mcp-<version>.mcpb`, validated with `@anthropic-ai/mcpb`; `tests.yml` packs it on every PR. With `JOURNAL_MCP_IDENTITY` and no saved login for it, the server connects at once and starts the browser login itself (`mcp/firstRun.ts`); tools return the sign-in link until it's done, and `connect_journal` opens the page again (`createJournalMcpServer` takes a deps getter, whose `connect` adds that tool; `mcp/mcpb.ts` lists it in the manifest). The agents page's Download for Claude Desktop link asks the GitHub API for the newest `mcp-v*` release's `.mcpb` on click (`site/src/agents.ts`), since MCP releases are never GitHub's latest.
- Hosted MCP spike (#1504): `mcp/http.ts` serves the same tools over stateless Streamable HTTP at `/journal` (a fresh server and transport per POST; GET/DELETE 405; loopback Host only), `npm run mcp:http` (`mcp/httpMain.ts`) runs it on 127.0.0.1:8790 with the keychain login and no auth, so never tunnel it. `mcp/spike/oauthOnNode.mjs` is the runnable proof for path-prefixed OAuth discovery and `@cloudflare/workers-oauth-provider` on Node (not built; installs its libraries outside the repo).
- Hosted MCP (#1505): `mcp/hosted/` serves the tools at `https://mcp.cloudx.run/journal` behind OAuth (`app.ts` routes exactly `/journal` and its PRM path to the resource server, since the library also treats every path under the resource as protected; a GET without `Accept: text/event-stream` gets `SERVER_INFO` JSON unauthenticated). `app.ts` wires `@cloudflare/workers-oauth-provider` 1.3.0 (pinned; `cloudflare:workers` aliased to `hosted/workers.ts` in `mcp/vite.hosted.config.ts` and `vitest.config.ts`) on a SQLite KV (`kv.ts`). Its consent page (`pages.ts`) runs YouAuth with the same app id as `mcp:login` (`mcp/youauth.ts`, shared with `login.ts`); the ECC key waits in the library's sealed upstream transaction, and the Homebase token is the grant's encrypted props. A Homebase 401/403 seen during an MCP request (an AsyncLocalStorage-scoped fetch wrapper), confirmed by `hasValidToken` and still failing on a call at least 60 s later (a `hosted:suspect:` KV marker), revokes the grant and returns a reconnect tool error. Rate limits are in memory: MCP per user; DCR, authorize and token per `X-Real-IP` (set by the reverse proxy; IPv6 by /64), DCR and authorize also across all IPs; DCR bodies over 8 KB get 413, and DCR answers 503 past 5000 stored clients. A registered client lasts an hour until its first sign-in (the code exchange), then 7 days, renewed by use. run_script runs off the main thread (`scripts.ts`: a worker on the bundle itself, `main.ts` picks the half by `isMainThread`; 3 s CPU, 20 s wall then `terminate()`, one run per user, two in all); `safeConsole.ts` prints only strings so js-lib's AxiosError logs can't leak the app token. Every outbound fetch goes through `publicFetch.ts` (undici global dispatcher on both threads, no private, IPv4-compatible, site-local, NAT64 or 6to4 addresses); `node.ts` bridges node:http with the fixed origin, a 1 MB body cap for Bearer requests to `/journal` (none read without a live token), 8 MB for a live upload URL and 64 KB for everything else; image paths are refused. Images (#1506, `images.ts`): `create_image_upload` (hosted only) returns a single-use `/journal/upload/<id>` URL (15 min; `kv.take` claims it) and an `upload://<id>` source; the agent's runtime POSTs multipart `file` there (bytes never through the model) or a person uses the GET page (`uploadPage` in `pages.ts`, nonce script: pick/camera/drop/paste, downscales over 5 MB); the checked, stripped image waits 1 h bound to the grant id and is taken once by the hosted `loadImage`, which also fetches `https:` covers (`fetchImage`: `publicOnlyAgent`, no redirects, 10 s, 5 MB) and takes `data:` up to 256 KB; `nodeListener`'s `opensLargeBody` lets only a live upload URL take an image-sized unauthenticated body; instructions and the set_note_cover description are swapped per mode in `createServer.ts`. Built by `npm run mcp:hosted:build` to `mcp/dist/http.mjs`, run with `node` behind a reverse proxy; `kv.ts`, `node.ts`, `publicFetch.ts`, `workers.ts` stay Journal-free so other MCPs can copy them; docs in `mcp/README.md`; tests in `src/__tests__/mcpHosted.test.ts`.
- Specs: `e2e/agent-access/` (live tier). Not done: live co-editing with agent presence (#171, needs design).

### Images pipeline (#184)

- In: drop, paste, toolbar button and `/image` all go through `FileHandler` → `src/lib/images/imageIngest.ts` (re-orient, strip EXIF, downscale to 2560 px; HEIC where the browser decodes it) → bytes queued in `pending_image_uploads`, node shows them via `usePendingImage` until upload, surviving reload and offline.
- Upload: `src/lib/homebase/sync/imageUploads.ts` patches a `jrnl_img<N>` payload (plus thumbnails) onto the note file and rewrites the src to `attachment://<fileId>/<payloadKey>`, with backoff and a retry/failed state. The bytes stay local so uploaded images render offline (`src/hooks/image/useLocalImage.ts`).
- Render: `ImageNode` (alt text, caption, resize, float align, lightbox in `ImageLightbox.tsx`). Caption (#583) is a string attr on the inline node, shown centred under the image: `null` shows the alt text, `""` hides it; markdown keeps it as `data-caption` on the `<img>`. `OdinImage` handles remote payloads, scoped by `parseAttachmentSrc` (`src/lib/utils/attachmentSrc.ts`) so a pasted ref to another note's file is never followed. Collaborators and public share pages render images too.
- Replace / download / zoom (#582): the image toolbar's Replace runs the file through the same ingest + queue (`replaceImageFile` in `FileHandler.ts`) and swaps `src` + `data-pending-id` in place as its own undo step; the tracker treats a changed `src` as a removal of the old payload. Download (`useImageDownload`) saves the queued/local/server original. The lightbox zooms and pans via `useZoomPan` + `lib/images/zoomPan.ts` (CSS transform, pointer events).
- Gallery (#601): a block `gallery` node (`GalleryNode.ts`, content `image+`, `layout` attr: `row`, `grid`, `masonry` or `carousel` (#602), picked in a toolbar the node view draws above the gallery) holds the inline image nodes side by side. Dropping or pasting 2+ files makes one; it unwraps to a plain paragraph when one image is left. Row layout (`galleryLayout.ts`, CSS "Image gallery" in `src/index.css`): each item grows by its image's aspect ratio (`--ar`, set on load), rows end at `.gallery-break` elements (editor decorations; `rehypeGalleryRows` on the share page): balanced rows of 2–3 above 480px, pairs at or below it. Grid is square tiles with each image whole (`object-fit: contain` on a muted ground, #1357), masonry is CSS columns (3 wide, 2 at or below 480px), carousel is a scroll-snap strip with `createCarouselNav` (buttons, dots, arrow keys; `GalleryAwareDiv` mounts it on the share page); on the share page a tap, click or Enter on any image opens it in `ImageLightbox` with the page's loaded src (`ShareImage`, #1357; a drag past 8 px doesn't) and, from a gallery image, steps through that gallery's images (#1369: arrow keys, labelled buttons, touch swipe, "2 / 5", stops at the ends; `useLightboxGallery`, editor side `galleryLightbox.ts`); only row galleries (and grids with `columns`) get `.gallery-break`s. Images per row (#1367): optional `columns` attr (integer 1-6, `toGalleryColumns`; unset = automatic) on the gallery, picked by the toolbar's "Per row" select: grid = exactly N per row as rows of equal height (not square tiles), masonry = N columns, row = at most N, carousel ignores it; at or below 480px `min(N, 2)`; it reaches the feed's Tiptap doc as `attrs.columns`. Markdown: the images on one line between `<div data-gallery="row|grid|masonry|carousel" data-columns="3">` (`data-columns` optional) and `</div>`.
- Building galleries (#603): `/gallery` (`/images`, `/grid`) picks several files into one (`insertImageGallery`). `galleryDrag.ts`: dragging an image over another shows a bar on the side it will go (`data-drop-side` node decoration, standing in for the drop cursor) and the drop makes a gallery of the two or joins/reorders that image's gallery; anywhere else it is ProseMirror's own move. Move left/right in a gallery image's toolbar is the keyboard way to reorder. Each is one undo step (`dispatchUndoStep`). `collaboration.ts` turns the node selection y-prosemirror restores after an undo into a text selection, as restoring it throws once the node has gone from that spot.
- Crop / rotate / flip (#584): non-destructive `crop` ({x, y, w, h} fractions of the original), `rotate` and `flipH`/`flipV` attrs, set in `ImageEditDialog` (one undo step per Apply; Replace clears them). Drawn with CSS only by `EditedImage` (`src/components/EditedImage.tsx`, geometry in `src/lib/images/imageEdits.ts`) in the editor, lightbox and share page; markdown keeps them as `data-crop`/`data-rotate`/`data-flip` on the `<img>`.
- Reserved size (#1387): an image node stores its own pixel size as `naturalWidth` / `naturalHeight` (set by `FileHandler` from `measureImage`; `data-width` / `data-height` in HTML and markdown, which forces the `<img>` form; `src/lib/images/imageSize.ts`), apart from the drag-resized `width`. The node view holds that box from the first render: a local `<img>` takes `width`/`height` attributes, `ImagePlaceholder` (an aria-hidden `<img>` with the real one's classes) shows the note file's tiny thumbnail while the local copy is looked up, and `OdinImage` takes `initialSize` (kept final), `previewThumbnail` and `thumbSizes`; its bytes stay lazy (`isInView` gates the load even with an embedded preview). The note file's header lists each image payload's `previewThumbnail` and thumbnails, read once per note by `useNoteImagePreviews` (own drive only) and, on the share page, by `ShareProvider` (`imagePreviews`). A node with no stored size gets one write from `useBackfillImageSize` (header size, else first load; editor only, `addToHistory: false`). A row gallery item gets `--ar` at once from the size.
- Delete: `useImageDeletionTracker` → `pending_image_deletions` → payload deletes on the next push. Export: ZIP with an `assets/` folder (`src/lib/importexport/ExportService.ts`).
- Specs: `e2e/images/`.

### Routing (#195)

- Routes are in `src/App.tsx` (Routes table above); the authenticated shell is `src/layouts/JournalLayout.tsx`. Unknown paths redirect to `/`.
- Sign-in keeps the requested URL: `AuthGuard` sends you to `/welcome?returnUrl=…`, the URL rides through the auth flow as `state`, and `AuthFinalizePage` returns you to it (same-origin only). URL actions (`?action=search|new|collaborate`, PWA shortcuts) are handled by `useLayoutUrlActions`, and session restore doesn't override them.
- Desktop tabs follow the URL through `useTabRouting`; missing/archived notes in tabs resolve instead of sticking on "Note not found"; `useMountedTabs` keeps the active tab and the three most recently used hidden ones mounted (#1487); `useTabView` puts an unmounted tab back at its scroll offset and selection. Mobile shows one pane per route (`src/layouts/mobilePane.ts`), including tag filters.
- Stale lazy chunks after a deploy reload once (`src/lib/utils/chunkReload.ts`); `useDocumentTitle` sets the title per screen; `/share/*` skips app-only boot work (`src/lib/sharePath.ts`).
- Tab stacks (#859): on a phone each route tab (Notes, Shared) keeps a back stack of its locations (`src/layouts/tabStacks.ts`, saved in sessionStorage; max 20; a sheet's history entry never goes on it). `useMobileTabs` updates it on every navigation; switching tabs replaces the current entry with the target tab's first screen and pushes the rest (marked `state.tabRebuild`), so Back walks that tab's screens. The active tab pops to its root and clears its stack. Known limit: Back from a rebuilt first screen goes to the previous browser entry, which may be from the other tab; Back is not trapped.
- Native links (#1093): `src/lib/nativeDeepLink.ts` strictly parses `journal://note/<id>|today|new?title=&text=|search?q=`; `useNativeDeepLink` (cold start + `onOpenUrl`) only navigates: note -> `/:folder/:id`, today -> `/?action=today`, new -> `/share-target?title=&text=` (prefilled, saves on confirm), search -> `/?action=search&q=`. Signed out, the AuthGuard keeps the target through sign-in. `deepLinkRoute` keeps share/auth links.
- Specs: `e2e/routing/`. Not done: in-app Back buttons and dialogs vs. browser Back (#192, needs design).

### Settings structure (#207)

- `src/components/settings/SettingsDialog.tsx` (opened from the sidebar footer, lazy via `src/components/modals/SettingsModal.tsx`): a tabbed dialog with the section list as a left nav; on a phone, `src/components/settings/MobileSettings.tsx` shows a grouped list that drills into one page per section, each with its own history entry on top of the dialog's (#831). Sections are registered in `src/components/settings/sections.ts` (order = nav order): Account, Appearance, AI, Agent access, Notifications, Security (native only), Data & storage, Keyboard shortcuts (desktop only), About, Diagnostics. Each section is one file in `src/components/settings/sections/`, with logic in hooks (`useAccountSettings`, `useAIPreferences`, `useAgentGrants`, `useImportExport`, `useStorageInfo`, …).
- Diagnostics (#800): the sync badge popover opens it on the pending list (`openSettings('diagnostics')` from `useSettingsOpener`). It lists what the badge counts with each item's newest unresolved `sync_errors` row (`getPendingSyncItems`), retries one item or the queue (clears backoff, then syncs), shows the recent log (`src/lib/diagnostics/logBuffer.ts`: last 200 console warnings/errors plus sync events, saved to `app_state`) and a status block, and copies a redacted text report (`src/lib/diagnostics/report.ts`: no tokens, keys, cookies or content; titles only if the owner turns them on). There is no "discard local change": replacing a note with the server copy cannot be undone, so it is left out for every item type. It also lists the last 10 app starts with the time of each boot step (#1655): `markBoot` (`src/lib/bootProgress.ts`) saves them to localStorage, never to the database, and sign-out clears them.
- No framer-motion in Settings; section switches are instant on desktop, and a phone's section page slides like a route (`slideNavigate`, #1702). Controls use `SettingsRow` with real labels; on a phone it puts a `Button` on its own line under the text (#1729).
- Specs: `e2e/settings/`.
- Daily reminder (#1139): Settings -> Notifications shows a "Daily reminder" switch and time row only when a native platform has called `registerReminderScheduler` (`src/lib/native/reminders.ts`: `permission`, `requestPermission`, `openSystemSettings`, `replaceAll`, `cancelAll`); the web registers none and makes no native calls. `useDailyReminder` (mounted in `JournalLayout`) re-arms `buildReminderSchedule` (`src/lib/reminderSchedule.ts`, pure: 14 days of wall-clock entries, days with a note skipped, fixed prompts, tap target `journal://today`) on launch, foreground, a note written today, settings and time-zone changes; sign-out calls `clearReminders`. The setting is device-local (`localStorage`).
- Native bridge (#1138): widgets, intents, Spotlight, shortcuts, tiles and watch apps read a snapshot and queue actions; `src/lib/native/bridgeSchema.json` is the single schema (types in `bridge.ts`, checked by `nativeBridge.test.ts`). `buildBridgeSnapshot` (pure: 20 recent notes, 120-char snippets, `localDate` + `timeZone`, licence) redacts titles and snippets when `notesVisibleOutsideApp()` is false, the only redaction switch (Settings -> Security "Show notes outside the app", a native-only section; off by default while the desktop app lock is on, #1363). `emitBridgePurge` (`bridge_wipe`) fires on the turn to hidden, sign-out and an account switch. `importBridgeActions` (`bridgeImport.ts`) imports `new_note`, `append_today` and `open` once per action id (`app_state` key `bridge-seen-actions`) and rejects all of them unless the licence is a trial or licensed. `useNativeBridge` writes the snapshot debounced (at once when the user leaves the app) and drains on launch, on foreground and on the page event `journal-bridge-actions`, only through `invokeNative('journal-bridge', …)`; after a sign-out it writes nothing until the next sign-in. `NativeBridge` (`src/components/native/`, in `JournalLayout`) mounts it with `bridgeLicense(useEntitlement())`, only where `hasNativeBridge()`: iOS today (#1097), macOS #1145 and Android #1125 later. The files are in the iOS App Group: the Swift package `native/apple/JournalBridge` writes them atomically, refuses an action without a licence (also once `trialEndsAt` has passed) and has what an extension needs: `visibleSnapshot` (nil: show a generic "Open Journal"), `enqueue`, `nextLocalMidnight`. `bridge_wipe` redacts the snapshot itself (or deletes everything on sign-out and an account switch), clears the Spotlight index and reloads the widgets, so nothing waits for the next write. The iOS widgets (#1105: Today, Recent notes, New note) are `native/apple/JournalWidgets`; they only read the snapshot and open `journal://note/<id>|today|new`. What they show and when (signed out, no licence, hidden, the roll-over at midnight) is `WidgetState.swift` in the same package.

### Share pages (#223)

- Publishing (`makeNotePublic` in `src/lib/homebase/NotesDriveProvider.ts`) re-uploads the note unencrypted with an Anonymous ACL and a small public header that carries a `card` (`description`, `coverKey`, `cardImageKey`, `indexable`; `src/lib/share/publicCard.ts`). The share dialog previews the link card and edits the description and search-engine indexing.
- The page: `/share/:identity/:noteId` → `src/pages/SharePage.tsx` reads the note with the SDK guest client (`src/lib/providers/ShareProvider.ts`) and renders it as an article: cover (the dark-mode cover in dark mode, read from the Yjs payload), byline, dates, reading time, highlighted code, live blocks (`src/components/share/`, `src/lib/share/`).
- Not public (#1002): one link per note, whatever its general access; the Share dialog copies it while restricted too. The guest read's status picks the page: odin-core answers 403 for a note the viewer can't read (and an encrypted header counts the same) and 404 for a missing one. A 403 shows "You don't have access" (`ShareUnavailable`), with Sign in when signed out; signed in, it goes to `/open-shared`, which opens the note when the local DB has it (own note, or a peer copy under the owner's uniqueId); on a miss it waits for the first sync pass, looks again after one `pullOwnerNow`, else no access. Without peer read or send (`usePeerAccess`, #1494) it makes no pull and shows the "Journal needs" grant (`ExtendPermissionDialog onNotNow`), which returns to the link. A 404 shows "Note not found".
- Link previews: the Pages Function `functions/share/[[path]].ts`, limited to `/share/*` by `public/_routes.json`, fetches the SPA shell through `env.ASSETS` (so `public/_headers` still applies), validates the identity and note id, reads the public header and profile (`functions/_lib/shareMeta.ts`, short timeouts, no redirects) and injects `<title>`, `og:*`, `twitter:*`, `robots` and JSON-LD. Meta is cached 5 min (60 s for misses); any failure serves the plain shell.
- Author index (#515): the same Function renders `/share/<identity>` (HTML, no client JS) and `/share/<identity>/sitemap.xml` from a guest `drive/query/batch` of the journal drive (`functions/_lib/authorIndex.ts`): every unencrypted, non-trashed note, newest first, up to 500. `card.indexable` ("Hide from search engines") only filters the sitemap; the page is `noindex` when no listed note is indexable. Cached like share meta; any failure is a 404, not the shell. The share header's "More notes" links there.
- Shared folders (#618): Share folder / Stop sharing folder in a folder's context menu (`useFolderSharing`). The folder's `is_public` flag is local-first and syncs in the folder file (`FolderFile.isPublic`), which `FolderDriveProvider` stores Anonymous + unencrypted while shared (a flip re-uploads it). Sharing then makes each non-trashed note in it public one at a time, as the Share dialog does; a note created in a shared folder starts public (`newNoteShareFields`, `src/lib/share/sharedFolder.ts`: new note, templates, import, MCP `create_note`). No rule on pull; moves follow #622.
- Folder page (#619): `/share/<identity>/f/<folderId>` is the same Function and renderer as the author index (`parseAuthorPath` kind `folder`, `fetchAuthorIndex(..., folderId)`, `buildAuthorIndexHtml` with `index.folder`): the folder's name from its guest-readable file (`cuid/header`, must be unencrypted and `isPublic`) and the notes query filtered by `groupId`, newest first. An unshared or unknown folder, or a bad id, is a 404. Cached 30 s (the list changes as notes move). A shared folder's context menu has Folder link (`FolderLinkDialog`, `folderShareUrl`) with copy and open. Specs: `e2e/edge/share-folder.spec.ts`.
- Move to folder (#622): "Move to folder…" in a note's context menu (not for other people's notes; an own shared note keeps its share, but cannot go into a shared folder) opens `MoveToFolderDialog`; `useMoveNote` sets `metadata.folderId` locally, pushes (the update patch carries the new `groupId`), and applies `publicAfterMove` (`src/lib/share/sharedFolder.ts`: into a shared folder public, out of one into a private folder private, otherwise unchanged) through `setNoteShared` (`useFolderSharing.ts`). `useNoteActions.moveToFolder` makes the URL follow the open note. A push that hits a version conflict keeps the server's folder (#257), so a move racing a remote edit can be reverted.
- Unlisted (#639): the Share dialog's "Show on my public page" off sets `shareUnlisted` in note metadata, published as `card.unlisted`. The Pages Function drops such a note from the author page, folder page and sitemap (`toIndexNote`; a folder whose notes are all unlisted is left out of the author page) and serves its own page `noindex` (`fetchShareMeta` folds it into `indexable`). Folder sharing and moves keep it. Specs: `e2e/edge/share-unlisted.spec.ts`, `e2e/folders/share-unlisted.spec.ts`.
- Theme (#1370): `SharePage` mounts `useThemePreference`, so the page follows the OS light/dark switch live while the stored preference is System (a stored Light or Dark wins); `applyTheme` leaves the `html` class alone when it already matches, so live-block frames do not reload. Spec: `e2e/publishing/share-theme-live.spec.ts`.
- Specs: `e2e/publishing/` and `e2e/edge/` (`npm run e2e:edge`, `wrangler pages dev` on `127.0.0.1:8788`).

## Metadata Schema (JSONB in search_index)

```json
{
  "title": "string",
  "folderId": "UUID",
  "tags": ["string"],
  "timestamps": { "created": "ISO8601", "modified": "ISO8601" },
  "excludeFromAI": "boolean",
  "isPinned": "boolean",
  "isCollaborative": "boolean",
  "circleIds": ["UUID"],
  "odinIds": ["OdinId"],
  "editorOdinIds": ["OdinId"],
  "recipients": ["OdinId"],
  "lastEditedBy": "OdinId",
  "locked": "boolean"
}
```
`locked` (#1427, also `folders.locked` and the folder file's `locked`): a note locked itself or by its folder shows only its title until Unlock asks Touch ID / Windows Hello / Face ID / a fingerprint (`src/lib/noteLock.ts`, `confirm_owner` in `src-tauri/src/db_key.rs`). Its preview, body search, AI/agent access (`resolveAccess`), export, the native bridge's snippets and the notes mirror all skip it; it can't be shared. Unlocks live in memory and end on Lock now or the app lock's "Lock after".
`circleIds` members are editors (`recipients` holds them, enrolled in the app-owned `journal-shares` circle); `odinIds` are named viewers (#897), enrolled in `journal-viewers` (Read only). Both go into the note's ACL (`sharedAcl`). A viewer's editor is read-only and its push never sends a peer update (`isViewOnly`, `src/lib/homebase/shareTargets.ts`); the owner's pull re-uploads an ACL that lost `odinIdList` to a peer update (odin-core#2002), on the journal drive only.
`editorOdinIds` (#1656) are the people named as editors, also in `recipients` so older versions let them edit; left out when a note never had any, and `[]` once the last is removed or sharing stops: an older app version drops the field but keeps `recipients`, so a pull of the owner's note that lacks it keeps the local names still in them and pushes them back (#1664). Only a note on the private drive can have them (`personEditorRefusal`, `src/lib/homebase/noteDrive.ts`): the Share dialog disables Editor for a person on a journal-drive note, `share` refuses it, and so does `share_note` when the connector index marks the note `onJournalDrive` (else the app refuses the request).
