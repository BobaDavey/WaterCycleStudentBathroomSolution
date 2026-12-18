export const WRAPPED_PREVIEW_COOKIE = 'watercycle_wrapped_preview';
/**
 * Development/test-only "pretend it's December" instant so Wrapped can be tested
 * any time of year. Set the cookie (or WATERCYCLE_WRAPPED_PREVIEW) to an ISO time,
 * e.g. 2026-12-15T17:00:00Z. Never honored in production, on Vercel, or with a
 * managed database: real requests always use the server clock.
 */
export function wrappedPreviewDate(env: Record<string, string | undefined>, localDevelopment: boolean | undefined, cookie?: string | null): Date | undefined {
 if (env.NODE_ENV === 'production' || env.VERCEL === '1' || !localDevelopment) return undefined;
 const value = cookie || env.WATERCYCLE_WRAPPED_PREVIEW;
 if (!value || value.length > 40) return undefined;
 const date = new Date(value);
 return Number.isFinite(date.getTime()) ? date : undefined;
}
