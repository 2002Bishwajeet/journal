import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AccessLane = 'private' | 'people' | 'public';

interface ShareAccessOptionProps {
    lane: AccessLane;
    icon: LucideIcon;
    name: string;
    description?: ReactNode;
    checked: boolean;
    disabled?: boolean;
    onPick: (lane: AccessLane) => void;
    /** Under the row: the controls of the checked row, or what a disabled row needs. */
    children?: ReactNode;
}

/**
 * One row of "Who can open the note" (#1593): a radio with its icon, name and a line under it.
 * The whole row picks it. On a phone the line shows only on the checked row.
 */
export function ShareAccessOption({ lane, icon: Icon, name, description, checked, disabled = false, onPick, children }: ShareAccessOptionProps) {
    const id = `share-access-${lane}`;
    return (
        <div className="min-w-0">
            <label className={cn('grid grid-cols-[18px_20px_minmax(0,1fr)] items-start gap-3 px-3.5 py-3 max-md:py-3.5', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
                <input
                    type="radio"
                    name="share-access"
                    value={lane}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onPick(lane)}
                    aria-labelledby={id}
                    aria-describedby={description ? `${id}-description` : undefined}
                    // Drawn, not native: a ring, and a dot on the card's colour inside it when checked
                    className="mt-px size-[18px] cursor-[inherit] appearance-none rounded-full border-[1.5px] border-muted-foreground/75 bg-card outline-none transition-shadow duration-100 checked:border-foreground checked:bg-foreground checked:shadow-[inset_0_0_0_3.5px_var(--card)] focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                />
                <Icon aria-hidden className={cn('mt-px size-[18px]', checked ? 'text-foreground' : 'text-muted-foreground')} />
                <span className="min-w-0">
                    <span id={id} className={cn('block text-sm leading-5 font-medium', disabled && 'text-muted-foreground')}>
                        {name}
                    </span>
                    {description && (
                        <span
                            id={`${id}-description`}
                            className={cn('mt-0.5 block text-sm leading-snug text-pretty text-muted-foreground', !checked && !disabled && 'max-md:hidden')}
                        >
                            {description}
                        </span>
                    )}
                </span>
            </label>
            {children && <div className="flex min-w-0 flex-col gap-3 pr-3.5 pb-4 pl-[76px] max-md:pl-3.5">{children}</div>}
        </div>
    );
}
