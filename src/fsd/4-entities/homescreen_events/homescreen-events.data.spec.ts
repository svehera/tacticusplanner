import { describe, expect, it } from 'vitest';

import { homescreenEvents } from './homescreen-events.data';

const eventFiles = import.meta.glob<{ eventName: string }>('./data/*.json', { eager: true, import: 'default' });

describe('homescreenEvents', () => {
    it('registers every event data file', () => {
        const registered = new Set(homescreenEvents.map(event => event.eventName));
        const unregistered = Object.entries(eventFiles)
            .filter(([, event]) => !registered.has(event.eventName))
            .map(([path]) => path);
        expect(unregistered).toEqual([]);
    });
});
