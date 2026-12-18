const v2BetaBannerDismissedStorageKey = 'home-v2-beta-banner-dismissed';

export const v2BetaLink = 'https://new.tacticusplanner.app';

export const v2BetaUpdatesLink = 'https://tacticusplanner.userjot.com/updates';

/** The one-month beta post, whose table lists what V2 has and what is still missing. */
export const v2MissingFeaturesLink = 'https://tacticusplanner.userjot.com/updates/v2-public-beta-one-month';

// A dismissal hides the banner for 7 days, then it comes back so players see new V2 updates.
const v2BetaBannerSnoozeMs = 7 * 24 * 60 * 60 * 1000;

// V2's Home shows the ZAPSPLANNA promo code from 4 December through 13 December 2026, local time.
const v2PromoStartsAt = new Date(2026, 11, 4).getTime();
const v2PromoEndsAt = new Date(2026, 11, 14).getTime();

/** Whether V2's Home currently offers a promo code, so the banner can point players to it. */
export function isV2PromoActive(now: number = Date.now()): boolean {
    return now >= v2PromoStartsAt && now < v2PromoEndsAt;
}

// Set only when storage refused the dismissal, so the banner still hides for this visit.
let unsavedDismissedAt: number | undefined;

const dismissalListeners = new Set<() => void>();

/** Calls `listener` whenever any entry point snoozes the banner, so a mounted banner can hide at once. */
export function subscribeToV2BetaBannerDismissal(listener: () => void): () => void {
    dismissalListeners.add(listener);
    return () => dismissalListeners.delete(listener);
}

function isSnoozed(dismissedAt: number, now: number): boolean {
    return Number.isFinite(dismissedAt) && dismissedAt > 0 && now - dismissedAt < v2BetaBannerSnoozeMs;
}

export function isV2BetaBannerVisible(now: number = Date.now()): boolean {
    if (unsavedDismissedAt !== undefined && isSnoozed(unsavedDismissedAt, now)) return false;
    try {
        // Older builds stored 'true' with no time; it parses as NaN, so those players see the banner again.
        const dismissedAt = Number(localStorage.getItem(v2BetaBannerDismissedStorageKey));
        // A dismissal from before the promo started doesn't hide the promo hint.
        if (isV2PromoActive(now) && dismissedAt < v2PromoStartsAt) return true;
        return !isSnoozed(dismissedAt, now);
    } catch {
        return true;
    }
}

/** Hides the Home banner for 7 days: after "Later", or once the player opened V2 from any entry point. */
export function dismissV2BetaBanner(now: number = Date.now()): void {
    try {
        localStorage.setItem(v2BetaBannerDismissedStorageKey, String(now));
    } catch {
        // Storage can be blocked; the banner then hides for this visit only.
        unsavedDismissedAt = now;
    }
    for (const listener of dismissalListeners) listener();
}
