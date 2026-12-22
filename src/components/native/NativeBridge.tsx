import { lazy, Suspense } from "react";
import { useNativeBridge } from "@/hooks/useNativeBridge";
import { bridgeLicense, hasNativeBridge } from "@/lib/native/bridge";

// The bridge needs the entitlement, which lives in the private native/ module (`@premium`).
// Without it (a failed load) nothing is shared outside the app.
const Bridge = lazy(() =>
  import("@premium")
    .then((m) => ({
      default: function Bridge() {
        useNativeBridge(bridgeLicense(m.useEntitlement()));
        return null;
      },
    }))
    .catch(() => ({ default: () => null })),
);

/** The notes snapshot and action queue for widgets, intents and Spotlight (#1097). iOS app only. */
export function NativeBridge() {
  if (!hasNativeBridge()) return null;
  return (
    <Suspense fallback={null}>
      <Bridge />
    </Suspense>
  );
}
