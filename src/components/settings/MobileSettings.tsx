import { useLayoutEffect } from "react";
import { ChevronRight } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import { DialogTitle } from "@/components/ui/dialog";
import { OwnerImage } from "@/components/author/AuthorImage";
import { useDotYouClientContext } from "@/components/auth";
import { TrialChip } from "@/components/license/License";
import { useAccountSettings } from "@/hooks/useAccountSettings";
import { useOwnerName } from "@/hooks/useOwnerPhoto";
import { useThemePreference } from "@/hooks/useThemePreference";
import { routeRendered, slideNavigate } from "@/lib/navDirection";
import { isAndroidPhone } from "@/lib/settingsPlatform";
import { cn, formatRelativeTime } from "@/lib/utils/index";
import type { SettingsSection, SettingsSectionId } from "./sections";

// Rows are grouped like iOS Settings, a label above a group where it says more than its rows.
// A section missing here still shows, in a last group.
const GROUPS: { ids: SettingsSectionId[]; label?: string }[] = [
  { ids: ["account"] },
  { ids: ["appearance", "ai", "notifications", "license"], label: "General" },
  { ids: ["data"] },
  { ids: ["agent-access", "security"], label: "Privacy & agents" },
  { ids: ["about"] },
];

// Diagnostics is a page under About ("Troubleshooting"), not a list row.
const NESTED: SettingsSectionId[] = ["diagnostics"];

const THEME_LABEL = { light: "Light", dark: "Dark", system: "System" } as const;

interface MobileSettingsProps {
  sections: SettingsSection[];
  /** The open section page, or null for the list. */
  page: SettingsSectionId | null;
  onPage: (page: SettingsSectionId | null) => void;
  onClose: () => void;
}

/** Phone Settings (#831): a grouped list that drills into one page per section. */
export default function MobileSettings({ sections, page, onPage, onClose }: MobileSettingsProps) {
  const { identity, pendingTotal, lastSyncedAt } = useAccountSettings();
  const { theme } = useThemePreference();
  const syncStatus = pendingTotal
    ? `${pendingTotal} ${pendingTotal === 1 ? "change" : "changes"} waiting`
    : lastSyncedAt
      ? `Synced ${formatRelativeTime(lastSyncedAt)}`
      : null;
  // Pages slide like routes (#1702). The system Back and the iOS swipe change `page` from
  // outside, so they play no slide of ours, as everywhere else.
  const goTo = (next: SettingsSectionId | null) =>
    slideNavigate(next ? "forward" : "back", () => onPage(next));
  useLayoutEffect(routeRendered, [page]);
  const hints: Partial<Record<SettingsSectionId, string | null>> = {
    appearance: THEME_LABEL[theme],
    about: `v${__APP_VERSION__}`,
  };
  const current = sections.find((s) => s.id === page);
  const grouped = new Set([...GROUPS.flatMap((g) => g.ids), ...NESTED]);
  const groups = [
    ...GROUPS.map(({ ids, label }) => ({ label, rows: sections.filter((s) => ids.includes(s.id)) })),
    { label: undefined, rows: sections.filter((s) => !grouped.has(s.id)) },
  ].filter((g) => g.rows.length > 0);
  const diagnostics = sections.find((s) => s.id === "diagnostics");
  // Android (Material): full-width rows under section labels. iOS and other phones: inset cards.
  const android = isAndroidPhone();
  const listClass = android ? "-mx-5 border-y bg-card" : "overflow-hidden rounded-xl border bg-card";
  const rowClass = android ? "" : "border-b last:border-b-0";

  return (
    <div className="flex h-[var(--dialog-max-h,100dvh)] min-w-0 flex-col md:h-[min(640px,85dvh)]">
      {current ? (
        <>
          <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-border/60 px-2 pt-[env(safe-area-inset-top)]">
            <BackButton label="Settings" onClick={() => goTo(null)} className="-ml-1 justify-self-start" />
            {/* The dialog keeps its "Settings" name on every page. */}
            <DialogTitle className="sr-only">Settings</DialogTitle>
            <h2 className="text-base font-semibold">{current.label}</h2>
          </header>
          {/* key: Troubleshooting opens from About at its own top. */}
          <div
            key={current.id}
            role="region"
            aria-label={current.label}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-5"
          >
            <current.Component close={onClose} />
            {current.id === "about" && diagnostics && (
              <ul className={cn("mt-6", listClass)}>
                <li>
                  <button
                    type="button"
                    onClick={() => goTo("diagnostics")}
                    className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left active:bg-foreground/5"
                  >
                    <diagnostics.icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1 text-base">Troubleshooting</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          <header className="flex shrink-0 items-center justify-end px-2 pt-[env(safe-area-inset-top)]">
            {/* The native trial's "Trial: 2 days left" (#1177); opens the paywall. */}
            <div className="mr-auto">
              <TrialChip />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 min-w-11 rounded-md px-3 text-base font-semibold text-primary active:opacity-60"
            >
              Done
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
            <DialogTitle className="pb-4 pt-1 text-3xl font-bold tracking-tight">Settings</DialogTitle>
            <div className="space-y-6">
              {groups.map(({ label, rows }) => (
                <div key={rows[0].id}>
                  {label && (
                    <h3
                      className={cn(
                        "pb-1.5 text-muted-foreground",
                        android ? "-mx-5 px-4 text-sm font-medium" : "px-4 text-xs uppercase tracking-wide",
                      )}
                    >
                      {label}
                    </h3>
                  )}
                  <ul className={listClass}>
                    {rows.map((section) => {
                      const Icon = section.icon;
                      const hint = hints[section.id];
                      if (section.id === "account") {
                        return (
                          <li key={section.id}>
                            <AccountRow identity={identity} syncStatus={syncStatus} onClick={() => goTo(section.id)} />
                          </li>
                        );
                      }
                      return (
                        <li key={section.id} className={rowClass}>
                          <button
                            type="button"
                            onClick={() => goTo(section.id)}
                            aria-labelledby={`settings-row-${section.id}`}
                            aria-describedby={hint ? `settings-hint-${section.id}` : undefined}
                            className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left active:bg-foreground/5"
                          >
                            <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span id={`settings-row-${section.id}`} className="flex-1 text-base">{section.label}</span>
                            {hint && <span id={`settings-hint-${section.id}`} className="min-w-0 max-w-[45%] truncate text-sm text-muted-foreground">{hint}</span>}
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Photo, name, then the address and sync status, as in iOS Settings (#1728). */
function AccountRow({ identity, syncStatus, onClick }: { identity: string | null; syncStatus: string | null; onClick: () => void }) {
  const name = useOwnerName(useDotYouClientContext().getHostIdentity());
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={["Account", name, identity].filter(Boolean).join(", ")}
      className="flex min-h-[68px] w-full items-center gap-3 px-4 py-2 text-left active:bg-foreground/5"
    >
      <span aria-hidden="true" className="shrink-0">
        <OwnerImage size="custom" className="size-11" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base">{name ?? identity ?? "Account"}</span>
        {name && <span className="block truncate text-sm text-muted-foreground">{identity}</span>}
        {syncStatus && <span className="block truncate text-sm text-muted-foreground">{syncStatus}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
