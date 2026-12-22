export function withSecurityFloor(
    manifest: Record<string, unknown>,
    options: { security: boolean; earlier?: Record<string, unknown>[] },
): Record<string, unknown>;
