import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useSyncExternalStore } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

// Follow the theme the app actually applied to <html> (useThemePreference
// toggles a .light/.dark class). next-themes isn't wired up here, so reading
// from it leaves Sonner on "system" — i.e. the OS scheme — and a light app on a
// dark OS renders unreadable light-on-light toast text.
function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  })
  return () => observer.disconnect()
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    () => "light" as const,
  )

  // On a phone, toasts sit above the New note button while it shows (#878). From lg they sit left of
  // the docked assistant while it is open (#840).
  return (
    <Sonner
      theme={theme}
      className="toaster group pointer-events-auto"
      offset={{ bottom: "calc(var(--fab-clearance, 24px) + env(safe-area-inset-bottom))", right: "var(--assistant-clearance, 24px)" }}
      mobileOffset={{ bottom: "calc(var(--fab-clearance, 16px) + env(safe-area-inset-bottom))" }}
      toastOptions={{
        classNames: {
          actionButton: "justify-center [@media(pointer:coarse)]:!h-11 [@media(pointer:coarse)]:!min-w-11",
          cancelButton: "[@media(pointer:coarse)]:!h-11",
        },
      }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
