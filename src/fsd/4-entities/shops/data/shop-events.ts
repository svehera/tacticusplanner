import { adaptSeasonalEventJson, ShopEventMeta } from '../shop-event-adapt';
import type { SeasonalEventRaw } from '../shop-event-adapt';
import type { ShopEventData } from '../shop.models';

// Keyed by the `event` field inside each shop-event JSON file (e.g. "June2026"). None of this
// presentation metadata is derivable from the extracted data itself - `startUtc` is a real
// calendar date, `earningsInfographic` is hand-curated, and `id` is a persisted key used in
// saved user purchase-tracking state (see `ShopEventsState`) and in `migrations.ts`
// (`migrateShopEventsState` hardcodes the legacy `armageddon` key) - so `id` must stay stable
// even as the underlying file/event naming evolves.
export const EVENT_META: Record<string, ShopEventMeta> = {
    June2026: {
        id: 'armageddon',
        displayName: 'Armageddon Shop',
        currencyType: 'seasonalEventCurrencyJune2026',
        startUtc: Date.UTC(2026, 5, 22),
        earningsInfographic: [
            { kind: 'f2p', label: 'F2P per week', amount: 'ca. 1,000' },
            { kind: 'bonusShipment', label: 'Bonus shipment', amount: 'ca. +900 per week' },
        ],
    },
    August2026: {
        id: 'august2026',
        displayName: 'War Amongst the Stars',
        currencyType: 'seasonalEventCurrencyAugust2026',
        startUtc: Date.UTC(2026, 7, 5),
        earningsInfographic: [
            { kind: 'f2p', label: 'F2P per week', amount: 'ca. 750' },
            { kind: 'bonusShipment', label: 'Bonus shipment', amount: 'ca. +1,000 per week' },
        ],
    },
    October2026: {
        id: 'october2026',
        displayName: 'Armageddon Shop',
        currencyType: 'seasonalEventCurrencyOctober2026',
        startUtc: Date.UTC(2026, 9, 26),
    },
    November2026: {
        id: 'november2026',
        displayName: 'Skull Harvest',
        currencyType: 'seasonalEventCurrencyNovember2026',
        startUtc: Date.UTC(2026, 10, 23),
        earningsInfographic: [
            { kind: 'f2p', label: 'F2P per week', amount: 'ca. 850' },
            { kind: 'bonusShipment', label: 'Bonus shipment', amount: 'ca. +1,100' },
        ],
    },
    Holidays2026: {
        id: 'holidays2026',
        displayName: 'Spoils of Grotmas',
        currencyType: 'seasonalEventCurrencyHolidays2026',
        startUtc: Date.UTC(2026, 11, 25),
        earningsInfographic: [
            { kind: 'f2p', label: 'F2P per week', amount: 'ca. 750' },
            { kind: 'bonusShipment', label: 'Bonus shipment', amount: 'ca. +1,090 per week' },
        ],
    },
};

// Every shop-event data file is named `YYYY-MM(-kebab-title).json` (e.g. `2026-06-armageddon.json`),
// which keeps this glob from picking up the other shop data files living in the same directory
// (`new-guild-shop.json`, `new-war-shop.json`, `new-rogue-trader.json`, `new-crusade-shop-data.json`).
const modules = import.meta.glob<{ default: SeasonalEventRaw }>('./[0-9][0-9][0-9][0-9]-*.json', { eager: true });

export const shopEventRawByPath: [string, SeasonalEventRaw][] = Object.entries(modules)
    .toSorted(([pathA], [pathB]) => pathA.localeCompare(pathB))
    .map(([path, module_]) => [path, module_.default]);

export const shopEvents: ShopEventData[] = shopEventRawByPath
    .map(([, raw]) => raw)
    .filter(raw => EVENT_META[raw.event])
    .map(raw => adaptSeasonalEventJson(EVENT_META[raw.event], raw));
