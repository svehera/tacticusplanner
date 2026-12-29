import { describe, expect, it } from 'vitest';

import { ITeam2 } from './models';
import { countTeamsWithNotes, enforceTeamLimits, MAX_TEAMS, MAX_TEAMS_WITH_NOTES } from './teams2.limits';

const team = (index: number, notes?: string): ITeam2 => ({
    name: `team-${index}`,
    priority: index + 1,
    chars: [],
    notes,
});

const teams = (count: number, withNotes: (index: number) => boolean): ITeam2[] =>
    Array.from({ length: count }, (_, index) => team(index, withNotes(index) ? `note ${index}` : undefined));

describe('enforceTeamLimits', () => {
    it('returns the same list when within both caps', () => {
        const input = teams(MAX_TEAMS, index => index < MAX_TEAMS_WITH_NOTES);
        expect(enforceTeamLimits(input)).toBe(input);
    });

    it('drops notes beyond the cap, keeping the first teams that have notes', () => {
        const input = teams(MAX_TEAMS, () => true);
        const result = enforceTeamLimits(input);
        expect(countTeamsWithNotes(result)).toBe(MAX_TEAMS_WITH_NOTES);
        expect(result[MAX_TEAMS_WITH_NOTES - 1].notes).toBeDefined();
        expect(result[MAX_TEAMS_WITH_NOTES].notes).toBeUndefined();
        expect(result).toHaveLength(MAX_TEAMS);
    });

    it('is not fooled by team order: the cap counts teams with notes, wherever they are', () => {
        // Notes only on the last 25 teams, i.e. none of the first 5.
        const input = teams(MAX_TEAMS, index => index >= 5);
        expect(countTeamsWithNotes(enforceTeamLimits(input))).toBe(MAX_TEAMS_WITH_NOTES);
    });

    it('does not count blank notes', () => {
        const input = [...teams(MAX_TEAMS_WITH_NOTES, () => true), team(99, '   ')];
        expect(enforceTeamLimits(input)).toBe(input);
    });

    it('trims the list to the maximum number of teams', () => {
        expect(enforceTeamLimits(teams(MAX_TEAMS + 5, () => false))).toHaveLength(MAX_TEAMS);
    });
});
