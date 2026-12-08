import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { QueryClient, defaultShouldDehydrateQuery } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import EditorPage from "@/pages/EditorPage.lazy";
const EmptyEditorPage = lazy(() => import("@/pages/EmptyEditorPage"));
const TodayPage = lazy(() => import("@/pages/TodayPage"));
const SharePage = lazy(() => import("@/pages/SharePage"));
const LandingPage = lazy(() => import("@/pages/Landing"));
const AuthFinalizePage = lazy(() => import("@/pages/AuthFinalizePage"));
const McpCodePage = lazy(() => import("@/pages/McpCodePage"));
const ShareTargetPage = lazy(() => import("@/pages/ShareTargetPage"));
const SaveSharedPage = lazy(() => import("@/pages/SaveSharedPage"));
const CapturePage = lazy(() => import("@/pages/CapturePage"));
const VoicePage = lazy(() => import("@/pages/VoicePage"));
const OpenSharedPage = lazy(() => import("@/pages/OpenSharedPage"));
const JournalLayout = lazy(() => import("@/layouts/JournalLayout"));
import { Toaster } from "@/components/ui/sonner";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  DotYouClientProvider,
  AuthGuard,
} from "@/components/auth";
import { SyncProvider } from "@/components/providers/SyncProvider";
import { OnlineProvider } from "@/components/providers/OnlineProvider";
import { UpdatePrompt } from "@/components/pwa/UpdatePrompt";
// Direct module path, not the layout barrel: that barrel also exports Sidebar,
// NoteList and friends, which would land in the main bundle instead of the
// lazily loaded JournalLayout chunk.
import { BootErrorScreen } from "@/components/layout/SplashScreen";
import { isPublicSharePath } from "@/lib/sharePath";
import { markBoot } from "@/lib/bootProgress";
import { QUERY_CACHE_KEY, queryCacheStorage } from "@/lib/queryCache";
import { useCloseOtherAppNotifications } from "@/hooks/useCloseOtherAppNotifications";
import { useDeepLinks } from "@/hooks/useDeepLinks";
import { useOpenedNotifications } from "@/hooks/useOpenedNotifications";
import { useNativeDeepLink } from "@/hooks/useNativeDeepLink";
import { isMainWindow } from "@/lib/native";

// Computed once at boot, not per route: UpdatePrompt sits outside BrowserRouter.
// A visitor who clicks from a share page into the app gets the SW registered
// on the next full load, which is fine.
const isShareBoot = isPublicSharePath(window.location.pathname);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 days - keep in cache for offline
      refetchOnWindowFocus: false,
    },
  },
});

// IndexedDB persister for offline support, sealed in the native app (#1429)
const persister = createAsyncStoragePersister({
  storage: queryCacheStorage(),
  key: QUERY_CACHE_KEY,
});

// Inside the router: a deep link navigates. Main window only: the quick capture
// window isn't granted these commands (#1571).
function DeepLinks() {
  useDeepLinks();
  useOpenedNotifications();
  useNativeDeepLink();
  return null;
}

function App() {
  useCloseOtherAppNotifications();
  return (
    <MotionConfig reducedMotion="user">
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: 1000 * 60 * 60 * 24 * 7,
          // A query with `meta: { persist: false }` stays out of IndexedDB (the native license, #301).
          dehydrateOptions: { shouldDehydrateQuery: (query) => defaultShouldDehydrateQuery(query) && query.meta?.persist !== false },
        }}
        // Queries wait for this restore, so a stuck IndexedDB read here holds the splash (#806).
        onSuccess={() => markBoot("query-cache")}
      >
        <ErrorBoundary>
          <BrowserRouter>
            {isMainWindow() && <DeepLinks />}
            <OnlineProvider>
              <DotYouClientProvider>
                <Suspense
                  fallback={<div className="min-h-dvh bg-background" />}
                >
                  <Routes>
                    {/* Protected route */}
                    <Route
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <JournalLayout />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    >
                      <Route index element={<EmptyEditorPage />} />
                      <Route path="/today" element={<TodayPage />} />
                      <Route path="/:folderId" element={<EmptyEditorPage />} />
                      <Route
                        path="/:folderId/:noteId"
                        element={<EditorPage />}
                      />
                    </Route>

                    {/* Secure Share Target Route - requires auth to save */}
                    <Route
                      path="/share-target"
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <ShareTargetPage />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    />

                    {/* Desktop quick-capture window (#1014): a text area that becomes a note */}
                    <Route
                      path="/capture"
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <CapturePage />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    />

                    {/* Voice note capture (#1250): native only, the web goes home */}
                    <Route
                      path="/voice"
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <VoicePage />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    />

                    {/* Save a copy of a shared note - requires auth; sign-in returns here with the query intact */}
                    <Route
                      path="/save-shared"
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <SaveSharedPage />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    />

                    {/* Open a share link's note that is not public, for a viewer it was shared with (#1002) */}
                    <Route
                      path="/open-shared"
                      element={
                        <AuthGuard>
                          <SyncProvider>
                            <OpenSharedPage />
                          </SyncProvider>
                        </AuthGuard>
                      }
                    />

                    {/* Public routes */}
                    <Route path="/welcome" element={<LandingPage />} />
                    <Route
                      path="/auth/finalize"
                      element={<AuthFinalizePage />}
                    />
                    <Route path="/mcp/code" element={<McpCodePage />} />
                    <Route
                      path="/share/:identity/:noteId"
                      element={<SharePage />}
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </DotYouClientProvider>
            </OnlineProvider>
          </BrowserRouter>

          <Toaster />
          {!isShareBoot && <UpdatePrompt />}
          <BootErrorScreen />
        </ErrorBoundary>
      </PersistQueryClientProvider>
    </MotionConfig>
  );
}

export default App;
