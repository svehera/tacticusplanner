import { describe, expect, it } from 'vitest';

import { getGuildBossBoard, getUnitMapEncounters, layoutGuildBossBoard } from './guild-boss-boards';
import { getGuildBossMapUrl } from './guild-boss-maps';
import { getSetPrimeEncounters, getUnitSetId, guildBossData } from './guild-boss.service';

describe('guild boss boards', () => {
    const board = getGuildBossBoard('GB_support_01')!;

    it('has data and art for a board', () => {
        expect(board).toBeDefined();
        expect(getGuildBossMapUrl('GB_support_01')).toBeTruthy();
    });

    it('puts the Nth enemy on the Nth enemy spawn point, and the boss on its platform', () => {
        const layout = layoutGuildBossBoard(board, 4);
        const set = board.spawnSets.find(s => s.enemy.length >= 4)!;
        expect(layout.enemies).toEqual(set.enemy.slice(0, 4));
        expect(layout.bossStart).toBeDefined();
    });

    it('leaves enemies without a spawn point unplaced', () => {
        expect(layoutGuildBossBoard(board, 50).enemies[49]).toBeUndefined();
    });

    it('finds every board a boss rotates through, plus its primes', () => {
        const encounters = getUnitMapEncounters('GuildBoss9Boss1ThousMagnus', true);
        const boss = encounters.filter(item => item.role === 'boss').map(item => item.boardId);
        const primes = encounters.filter(item => item.role === 'prime').map(item => item.boardId);
        expect(new Set(boss).size).toBe(boss.length);
        expect(boss).toEqual(['GB_Magnus_01', 'GB_Magnus_02', 'GB_Magnus_03', 'GB_Magnus_04']);
        expect(primes.length).toBe(4);
    });

    it('lists every board for Silent King, with art and layout for each', () => {
        const encounters = getUnitMapEncounters('GuildBoss3Boss1NecroSilentKing', true);
        expect(encounters.filter(item => item.role === 'boss')).toHaveLength(4);
        expect(encounters.filter(item => item.role === 'prime')).toHaveLength(8);
        for (const item of encounters) {
            expect(getGuildBossBoard(item.boardId), item.boardId).toBeDefined();
            expect(getGuildBossMapUrl(item.boardId), item.boardId).toBeDefined();
        }
    });

    it('puts the boards the selected encounter is played on first and flags them', () => {
        const config = guildBossData.guildBossSeasonDataConfigsGDTO.guild_boss_season_config_2;
        const set = config.tiers
            .flatMap(tier => tier.sets)
            .find(item => item.encounters.some(encounter => encounter.boardId.includes('Magnus')));
        const boss = set!.encounters.find(item => item.guildBossEncounterType === 'Boss')!;
        const primes = getSetPrimeEncounters(set!.encounters);
        const encounters = getUnitMapEncounters(getUnitSetId(boss.unitId), true, boss, primes);
        const played = encounters.filter(item => item.played);
        expect(played.map(item => item.boardId).toSorted()).toEqual(
            [boss.boardId, ...primes.map(item => item.boardId)].toSorted()
        );
        expect(encounters.slice(0, played.length).every(item => item.played) || encounters[0].played).toBe(true);
        expect(encounters.find(item => item.role === 'boss')?.boardId).toBe(boss.boardId);
    });
});
