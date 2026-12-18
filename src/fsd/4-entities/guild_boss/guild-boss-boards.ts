/* eslint-disable import-x/no-internal-modules */
import boardsJson from './data/guild_boss_boards.json';
import type { GuildBossEncounter } from './guild-boss.model';
import { getSetPrimeEncounters, getUnitSetId, guildBossData } from './guild-boss.service';

interface IBoardPlatform {
    tiles: IMapPoint[];
    /** 1 for the platform the boss starts on, 0 for the others. */
    initial: number;
}

interface IBoardSpawnSet {
    player: IMapPoint[];
    /** Enemy start tiles; the Nth enemy listed for an encounter starts on the Nth point. */
    enemy: IMapPoint[];
}

export interface IGuildBossBoard {
    /** Which spawn set the baked map art draws its deploy tiles from, and the enemies start on. */
    spawnSetIndex: number;
    /** Width of one hex tile as a percentage of the map art. */
    tileWidthPct: number;
    spawnSets: IBoardSpawnSet[];
    platforms: IBoardPlatform[];
}

export interface IMapPoint {
    /** Tile centre as a percentage of the map art (elevation-corrected). */
    x: number;
    y: number;
}

export interface IBoardLayout {
    /** Width of one tile as a percentage of the map art. */
    tileWidthPct: number;
    bossStart: IMapPoint | undefined;
    /** Tiles the boss's start platform covers; 1 means the boss is a single-hex unit. */
    bossTileCount: number;
    /** All boss platform tiles, for outlining where the boss can sit. */
    platformTiles: IMapPoint[];
    /** One entry per enemy, in listed order. Undefined when the board has no spawn point for that enemy. */
    enemies: (IMapPoint | undefined)[];
    playerStarts: IMapPoint[];
}

const boards = boardsJson as unknown as Record<string, IGuildBossBoard>;

export function getGuildBossBoard(boardId: string): IGuildBossBoard | undefined {
    return boards[boardId];
}

function centroid(points: IMapPoint[]): IMapPoint | undefined {
    if (points.length === 0) return undefined;
    return {
        x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
        y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
    };
}

/** Places the boss and the encounter's enemies (in listed order) on the board's start tiles. */
export function layoutGuildBossBoard(board: IGuildBossBoard, enemyCount: number): IBoardLayout {
    const spawnSet = board.spawnSets[board.spawnSetIndex];
    const startPlatform = board.platforms.find(platform => platform.initial === 1) ?? board.platforms[0];
    return {
        tileWidthPct: board.tileWidthPct,
        bossStart: startPlatform && centroid(startPlatform.tiles),
        bossTileCount: startPlatform?.tiles.length ?? 0,
        platformTiles: board.platforms.flatMap(platform => platform.tiles),
        enemies: Array.from({ length: enemyCount }, (_, index) => spawnSet?.enemy[index]),
        playerStarts: spawnSet?.player ?? [],
    };
}

export interface IUnitMapEncounter {
    boardId: string;
    encounter: GuildBossEncounter;
    /** 'boss': the unit itself starts on this board. 'prime': one of its primes' boards, from a set the unit appears in. */
    role: 'boss' | 'prime';
    /** True when no season data lists enemies for this board; `encounter` is only a placeholder and its enemies and unit must not be shown. */
    enemiesAssumed?: boolean;
    /** True for the board(s) this boss/prime is actually played on in the selected season slot. */
    played?: boolean;
}

/**
 * Every distinct board the unit fights on, across all seasons, tiers and sets (a boss rotates through
 * several boards), then the boards of the primes that appear alongside a boss. The first encounter seen
 * for each board is kept, except `preferred`, which wins for its own board. Primes get only their own boards.
 */
export function getUnitMapEncounters(
    unitSetId: string,
    isBoss: boolean,
    preferred?: GuildBossEncounter,
    playedPrimes: (GuildBossEncounter | undefined)[] = []
): IUnitMapEncounter[] {
    const own: IUnitMapEncounter[] = [];
    const primes: IUnitMapEncounter[] = [];
    const seen = new Set<string>();
    const add = (list: IUnitMapEncounter[], encounter: GuildBossEncounter, role: IUnitMapEncounter['role']) => {
        if (seen.has(`${role}:${encounter.boardId}`)) return;
        seen.add(`${role}:${encounter.boardId}`);
        list.push({ boardId: encounter.boardId, encounter, role });
    };

    if (preferred) add(own, preferred, 'boss');
    if (isBoss) for (const encounter of playedPrimes) if (encounter) add(primes, encounter, 'prime');
    const playedKeys = new Set(seen);
    for (const config of Object.values(guildBossData.guildBossSeasonDataConfigsGDTO)) {
        for (const tier of config.tiers) {
            for (const set of tier.sets) {
                const mine = set.encounters.filter(encounter => getUnitSetId(encounter.unitId) === unitSetId);
                if (mine.length === 0) continue;
                for (const encounter of mine) add(own, encounter, 'boss');
                if (!isBoss) continue;
                for (const encounter of getSetPrimeEncounters(set.encounters)) add(primes, encounter, 'prime');
            }
        }
    }
    if (isBoss) {
        const bossBoardIds = new Set(
            (guildBossData.boards ?? [])
                .filter(board => board.SanboxGuildBosses.some(id => getUnitSetId(id) === unitSetId))
                .map(board => board.BoardId)
        );
        for (const boardId of bossBoardIds) {
            if (!getGuildBossBoard(boardId)) continue;
            const isSupport = boardId.includes('_support_');
            const role = isSupport ? 'prime' : 'boss';
            if (seen.has(`${role}:${boardId}`)) continue;
            const template = isSupport ? primes[0]?.encounter : (preferred ?? own[0]?.encounter);
            if (!template) continue;
            seen.add(`${role}:${boardId}`);
            (isSupport ? primes : own).push({
                boardId,
                encounter: { ...template, boardId },
                role,
                enemiesAssumed: true,
            });
        }
    }
    const byBoard = (a: IUnitMapEncounter, b: IUnitMapEncounter) =>
        a.boardId.localeCompare(b.boardId, undefined, { numeric: true });
    const sortPlayedFirst = (list: IUnitMapEncounter[]) => {
        const flagged = list.map(item => ({ ...item, played: playedKeys.has(`${item.role}:${item.boardId}`) }));
        return [...flagged.filter(item => item.played), ...flagged.filter(item => !item.played).toSorted(byBoard)];
    };
    return [...sortPlayedFirst(own), ...sortPlayedFirst(primes)];
}
