import { useState, useSyncExternalStore } from 'react';

import {
    MeetV2Dialog,
    dismissV2BetaBanner,
    isV2BetaBannerVisible,
    isV2PromoActive,
    subscribeToV2BetaBannerDismissal,
    v2BetaUpdatesLink,
} from '@/fsd/3-features/meet-v2';

export const V2BetaBanner = () => {
    // Any entry point that opens V2 (this card, the top bar, the menu) snoozes the card, so it hides at once.
    const isVisible = useSyncExternalStore(subscribeToV2BetaBannerDismissal, () => isV2BetaBannerVisible());
    const [isDialogOpen, setIsDialogOpen] = useState(false);

    return (
        <>
            {isVisible && (
                <section
                    aria-labelledby="v2-beta-banner-title"
                    data-testid="v2-beta-banner"
                    className="mx-auto mb-4 flex max-w-[720px] flex-col items-center justify-between gap-3 rounded-xl border border-(--primary)/35 bg-(--card) px-4 py-3 text-center shadow-sm sm:flex-row sm:text-left">
                    <div>
                        <p id="v2-beta-banner-title" className="inline-flex items-center gap-2 font-semibold">
                            <span className="size-2 rounded-full bg-(--primary)" />
                            Tacticus Planner V2 is in public beta
                        </p>
                        <p className="text-sm text-(--soft-fg)">
                            {isV2PromoActive()
                                ? 'The rebuilt planner from the same team. Claim a promo code on its home page, valid until 13 December.'
                                : 'The rebuilt planner from the same team. See how to move your data.'}{' '}
                            <a
                                href={v2BetaUpdatesLink}
                                target="_blank"
                                rel="noreferrer"
                                data-testid="v2-beta-banner-updates"
                                className="underline">
                                Read the latest updates
                            </a>
                        </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsDialogOpen(true)}
                            data-testid="v2-beta-banner-try"
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-(--primary) px-3 py-2 text-sm font-semibold text-(--primary-fg) transition-transform hover:scale-[1.03] active:scale-[0.98]">
                            Give it a try
                        </button>
                        <button
                            type="button"
                            onClick={() => dismissV2BetaBanner()}
                            data-testid="v2-beta-banner-later"
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold text-(--soft-fg) transition-colors hover:bg-(--primary)/10 hover:text-(--fg)">
                            Later
                        </button>
                    </div>
                </section>
            )}
            <MeetV2Dialog isOpen={isDialogOpen} onClose={() => setIsDialogOpen(false)} />
        </>
    );
};
