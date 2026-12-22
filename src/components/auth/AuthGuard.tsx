import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { dropBootStart } from "@/lib/bootProgress";
import { CanEditReporter } from "@/components/license/License";

interface AuthGuardProps {
  children: ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { isAuthenticated, authenticationState } = useAuth();
  const location = useLocation();

  // A signed-out page load ends on the sign-in page, so Diagnostics does not list it (#1655).
  useEffect(() => {
    if (authenticationState === "anonymous") dropBootStart();
  }, [authenticationState]);

  if (authenticationState === "unknown") {
    return (
      <div className="flex items-center justify-center h-dvh bg-background">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-4 border-foreground/30 border-t-foreground rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground animate-pulse">
            Authenticating...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    console.debug("[AuthGuard] Not authenticated, redirecting to /welcome");
    const target = location.pathname + location.search + location.hash;
    const returnUrlParam =
      target === "/" ? "" : `?returnUrl=${encodeURIComponent(target)}`;
    return <Navigate to={`/welcome${returnUrlParam}`} replace />;
  }

  // Signed in: the native app's read-only mode (#1176) reads its entitlement from here on.
  return (
    <>
      <CanEditReporter />
      {children}
    </>
  );
}
