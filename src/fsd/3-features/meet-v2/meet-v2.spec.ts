import { afterEach, describe, expect, it, vi } from 'vitest';

import { dismissV2BetaBanner, isV2BetaBannerVisible, isV2PromoActive } from './meet-v2';

const day = 24 * 60 * 60 * 1000;
// Before the December promo, which changes visibility on its own.
const dismissedAt = new Date(2026, 10, 20).getTime();

describe('V2 beta banner', () => {
    afterEach(() => {
        vi.mocked(localStorage.getItem).mockReset();
        vi.mocked(localStorage.setItem).mockReset();
    });

    it('shows when it was never dismissed', () => {
        expect(isV2BetaBannerVisible(dismissedAt)).toBe(true);
    });

    it('stores the dismissal time', () => {
        dismissV2BetaBanner(dismissedAt);
        expect(localStorage.setItem).toHaveBeenCalledWith('home-v2-beta-banner-dismissed', String(dismissedAt));
    });

    it('stays hidden for 7 days after a dismissal, then shows again', () => {
        vi.mocked(localStorage.getItem).mockReturnValue(String(dismissedAt));

        expect(isV2BetaBannerVisible(dismissedAt + 7 * day - 1)).toBe(false);
        expect(isV2BetaBannerVisible(dismissedAt + 7 * day)).toBe(true);
    });

    it('shows again for players who dismissed it before dismissals expired', () => {
        vi.mocked(localStorage.getItem).mockReturnValue('true');
        expect(isV2BetaBannerVisible(dismissedAt)).toBe(true);
    });

    it('mentions the V2 promo code from 4 through 13 December', () => {
        expect(isV2PromoActive(new Date(2026, 11, 3, 23, 59).getTime())).toBe(false);
        expect(isV2PromoActive(new Date(2026, 11, 4).getTime())).toBe(true);
        expect(isV2PromoActive(new Date(2026, 11, 13, 23, 59).getTime())).toBe(true);
        expect(isV2PromoActive(new Date(2026, 11, 14).getTime())).toBe(false);
    });

    it('shows the promo hint to players who dismissed the banner before the promo started', () => {
        vi.mocked(localStorage.getItem).mockReturnValue(String(new Date(2026, 11, 1).getTime()));
        expect(isV2BetaBannerVisible(new Date(2026, 11, 5).getTime())).toBe(true);
    });

    it('respects a dismissal made during the promo', () => {
        const duringPromo = new Date(2026, 11, 5).getTime();
        vi.mocked(localStorage.getItem).mockReturnValue(String(duringPromo));
        expect(isV2BetaBannerVisible(duringPromo + day)).toBe(false);
    });
});
