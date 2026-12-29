import { ITeam2 } from './models';

/** The most teams a user can save. */
export const MAX_TEAMS = 30;

/**
 * The most teams that can carry notes. This is a cap on the *number* of teams with notes (not on their
 * position), so reordering teams can never be used to get around it.
 */
export const MAX_TEAMS_WITH_NOTES = 20;

export const hasNotes = (team: Pick<ITeam2, 'notes'>): boolean => (team.notes ?? '').trim().length > 0;

export const countTeamsWithNotes = (teams: ReadonlyArray<Pick<ITeam2, 'notes'>>): number =>
    teams.filter(team => hasNotes(team)).length;

/**
 * Enforces the team and notes caps on a team list: keeps the first `MAX_TEAMS` teams, and the notes of the
 * first `MAX_TEAMS_WITH_NOTES` teams that have any (in list order); notes on the rest are dropped. Returns the
 * same array when nothing needs to change.
 */
export const enforceTeamLimits = (teams: ITeam2[]): ITeam2[] => {
    const limited = teams.length > MAX_TEAMS ? teams.slice(0, MAX_TEAMS) : teams;
    let withNotes = 0;
    let changed = limited !== teams;
    const result = limited.map(team => {
        if (!hasNotes(team)) return team;
        withNotes++;
        if (withNotes <= MAX_TEAMS_WITH_NOTES) return team;
        changed = true;
        return { ...team, notes: undefined };
    });
    return changed ? result : teams;
};
