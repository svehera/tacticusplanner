import { describe, expect, it } from 'vitest';

import { getHseSchedule } from './hse-runs';

const run = (startUtc: string, endUtc: string) => ({ eventName: 'event', startUtc, endUtc });
const december = run('2026-12-12T00:00:00Z', '2026-12-16T00:00:00Z');
const january = run('2027-01-18T08:00:00Z', '2027-01-22T00:00:00Z');
const at = (iso: string) => getHseSchedule('event', new Date(iso), [january, december]);

describe('getHseSchedule', () => {
    it('returns the next run, not the latest listed one', () => {
        expect(at('2026-12-05T00:00:00Z')).toBe(december);
    });

    it('moves on once a run ends', () => {
        expect(at('2026-12-16T00:00:00Z')).toBe(january);
    });

    it('falls back to the most recent past run', () => {
        expect(at('2027-02-01T00:00:00Z')).toBe(january);
    });
});
