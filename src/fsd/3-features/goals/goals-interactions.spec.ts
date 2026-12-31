/* eslint-disable boundaries/element-types */
/* eslint-disable import-x/no-internal-modules */
import { describe, expect, it } from 'vitest';

import { CampaignsLocationsUsage, PersonalGoalType } from 'src/models/enums';

import { Alliance, Rank, Rarity, RarityStars, UnitType } from '@/fsd/5-shared/model';

import { CharactersService, ICharacter2 } from '@/fsd/4-entities/character';
import { ICharacterAscendGoal, IPreFarmMaterialForGoalsGoal, IUpgradeMaterialGoal } from '@/fsd/4-entities/goal/model';

import { GoalsService } from '@/fsd/3-features/goals/goals.service';
import { UpgradesService } from '@/fsd/3-features/goals/upgrades.service';

import { defaultOnslaughtPreferences } from '@/fsd/1-pages/input-onslaught/onslaught-rewards';

// upgHpU004C (crafted) = 6 x upgHpC002 (base)
const CRAFTED = 'upgHpU004C';
const BASE_INGREDIENT = 'upgHpC002';
const INGREDIENT_COUNT = 6;
// upgHpR013C (crafted) = 5 x upgHpU007 (base) + 1 x upgHpU018C (crafted)
const MULTI_LEVEL = 'upgHpR013C';

const specificGoal = (overrides: Partial<IUpgradeMaterialGoal> = {}): IUpgradeMaterialGoal => ({
    type: PersonalGoalType.UpgradeMaterial,
    priority: 2,
    goalId: 'specific',
    include: true,
    notes: '',
    upgradeMaterialId: CRAFTED,
    quantity: 3,
    ...overrides,
});

const preFarmGoal = (overrides: Partial<IPreFarmMaterialForGoalsGoal> = {}): IPreFarmMaterialForGoalsGoal => ({
    type: PersonalGoalType.PreFarmMaterialForGoals,
    priority: 1,
    goalId: 'prefarm',
    include: true,
    notes: '',
    upgradeMaterialId: CRAFTED,
    goalIds: ['specific'],
    ...overrides,
});

const totalsFor = (units: ReturnType<typeof UpgradesService.getUpgrades>, goalId: string) =>
    units.find(unit => unit.goalId === goalId)?.baseUpgradesTotal;

describe('specific material goals with craftable materials', () => {
    it('expands a craftable material into its farmable ingredients', () => {
        const units = UpgradesService.getUpgrades({}, [], [], [specificGoal({ priority: 1 })]);
        expect(totalsFor(units, 'specific')).toEqual({ [BASE_INGREDIENT]: INGREDIENT_COUNT * 3 });
    });

    it('subtracts crafted stock the user already holds', () => {
        const units = UpgradesService.getUpgrades({ [CRAFTED]: 1 }, [], [], [specificGoal({ priority: 1 })]);
        expect(totalsFor(units, 'specific')).toEqual({ [BASE_INGREDIENT]: INGREDIENT_COUNT * 2 });
    });

    it('never asks to farm a craftable material directly, even for multi-level recipes', () => {
        const units = UpgradesService.getUpgrades(
            {},
            [],
            [],
            [specificGoal({ priority: 1, upgradeMaterialId: MULTI_LEVEL, quantity: 1 })]
        );
        const farmed = Object.keys(totalsFor(units, 'specific') ?? {});
        expect(farmed.length).toBeGreaterThan(0);
        expect(farmed.every(id => !UpgradesService.isCraftedMaterial(id))).toBe(true);
    });

    it('counts a craftable material nested in another recipe', () => {
        const count = UpgradesService.computeRawMaterialCountForGoal(
            'upgHpU018C',
            specificGoal({ upgradeMaterialId: MULTI_LEVEL, quantity: 2 })
        );
        expect(count).toBe(2);
    });
});

describe('pre-farm goals', () => {
    it('can cover a specific material goal for a base material', () => {
        const goals = [
            preFarmGoal({ upgradeMaterialId: BASE_INGREDIENT }),
            specificGoal({ upgradeMaterialId: BASE_INGREDIENT, quantity: 5 }),
        ];
        expect(UpgradesService.computeRawDemandForPreFarmGoal(goals[0] as IPreFarmMaterialForGoalsGoal, goals)).toBe(5);
        const units = UpgradesService.getUpgrades({}, [], [], goals);
        expect(totalsFor(units, 'prefarm')).toEqual({ [BASE_INGREDIENT]: 5 });
        // The covered goal doesn't double count the material.
        expect(totalsFor(units, 'specific')).toEqual({});
    });

    it('tells the user to farm the ingredients of a craftable material, not the material', () => {
        const goals = [preFarmGoal(), specificGoal()];
        const units = UpgradesService.getUpgrades({}, [], [], goals);
        expect(totalsFor(units, 'prefarm')).toEqual({ [BASE_INGREDIENT]: INGREDIENT_COUNT * 3 });
        expect(totalsFor(units, 'specific')).toEqual({});
    });

    it('gives the same result when the specific goal has higher priority than the pre-farm goal', () => {
        const goals = [specificGoal({ priority: 1 }), preFarmGoal({ priority: 2 })];
        const units = UpgradesService.getUpgrades({}, [], [], goals);
        expect(totalsFor(units, 'prefarm')).toEqual({ [BASE_INGREDIENT]: INGREDIENT_COUNT * 3 });
        expect(totalsFor(units, 'specific')).toEqual({});
    });

    it('nets crafted stock off the ingredients to farm', () => {
        const units = UpgradesService.getUpgrades({ [CRAFTED]: 1 }, [], [], [preFarmGoal(), specificGoal()]);
        expect(totalsFor(units, 'prefarm')).toEqual({ [BASE_INGREDIENT]: INGREDIENT_COUNT * 2 });
        expect(totalsFor(units, 'specific')).toEqual({});
    });

    it('ignores inactive referenced goals', () => {
        const goals = [preFarmGoal(), specificGoal({ include: false })];
        expect(UpgradesService.computeRawDemandForPreFarmGoal(goals[0] as IPreFarmMaterialForGoalsGoal, goals)).toBe(0);
    });
});

const createMythicCharacter = (): ICharacter2 =>
    ({
        ...CharactersService.charactersData[0],
        rarity: Rarity.Mythic,
        rank: Rank.Adamantine3,
        stars: RarityStars.TwoBlueStars,
        unitType: UnitType.character,
        shards: 0,
        mythicShards: 2,
    }) as ICharacter2;

const createMythicGoal = (character: ICharacter2, overrides: Partial<ICharacterAscendGoal>): ICharacterAscendGoal => ({
    priority: 1,
    include: true,
    goalId: 'goal',
    unitId: character.snowprintId,
    unitName: character.name,
    unitIcon: '',
    unitRoundIcon: '',
    unitAlliance: Alliance.Imperial,
    notes: '',
    rarityStart: Rarity.Mythic,
    rarityEnd: Rarity.Mythic,
    starsStart: RarityStars.TwoBlueStars,
    starsEnd: RarityStars.ThreeBlueStars,
    shards: 0,
    mythicShards: 0,
    onslaughtShards: 0,
    onslaughtMythicShards: 2,
    campaignsUsage: CampaignsLocationsUsage.LeastEnergy,
    mythicCampaignsUsage: CampaignsLocationsUsage.LeastEnergy,
    type: PersonalGoalType.Ascend,
    farmType: 'both',
    ...overrides,
});

describe('stacked mythic ascension goals for one unit', () => {
    const character = createMythicCharacter();
    const first = createMythicGoal(character, { goalId: 'first', priority: 1, mythicShards: 2 });
    const second = createMythicGoal(character, {
        goalId: 'second',
        priority: 2,
        starsStart: RarityStars.ThreeBlueStars,
        starsEnd: RarityStars.MythicWings,
    });
    const inventory = (mythic: number) => ({ [`mythicShards_${character.snowprintId}`]: mythic });

    it('counts what higher-priority goals still need toward the lower-priority goal', () => {
        // First needs 50 incremental mythic shards, second needs 100. The unit holds 100 shards in one counter.
        expect(UpgradesService.getOnslaughtTokensForGoal(inventory(100), [character], [], first, [first, second])).toBe(
            0
        );
        expect(
            UpgradesService.getOnslaughtTokensForGoal(inventory(100), [character], [], second, [first, second])
        ).toBe(25);
    });

    it('does not stop farming once the lower-priority goal alone looks done', () => {
        expect(UpgradesService.getOnslaughtTokensForGoal(inventory(100), [character], [], second)).toBe(0);
        const chosen = UpgradesService.findLongestOnslaughtGoal(inventory(100), [character], [], [first, second]);
        expect(chosen?.goalId).toBe('second');
    });
});

const lockedGoal = (overrides: Partial<ICharacterAscendGoal>): ICharacterAscendGoal =>
    createMythicGoal(createMythicCharacter(), {
        rarityStart: Rarity.Legendary,
        starsStart: RarityStars.RedThreeStars,
        rarityEnd: Rarity.Legendary,
        starsEnd: RarityStars.OneBlueStar,
        onslaughtShards: 6,
        onslaughtMythicShards: 0,
        ...overrides,
    });

describe('getLockedUnitAscensionTokens', () => {
    it('needs no tokens when the goal ends where the unit unlocks', () => {
        const tokens = UpgradesService.getLockedUnitAscensionTokens(
            lockedGoal({ starsEnd: RarityStars.RedThreeStars }),
            Rarity.Legendary,
            defaultOnslaughtPreferences
        );
        expect(tokens).toBe(0);
    });

    it('estimates tokens for the shards above the unlock threshold only', () => {
        // Legendary unlocks at 500 shards and blue star is 1400, so 900 shards are needed.
        const tokens = UpgradesService.getLockedUnitAscensionTokens(
            lockedGoal({}),
            Rarity.Legendary,
            defaultOnslaughtPreferences
        );
        expect(tokens).toBeGreaterThan(0);
        expect(tokens).toBeLessThan(900); // at least one shard per token
        const withoutUnlockCost = UpgradesService.getLockedUnitAscensionTokens(
            lockedGoal({ starsEnd: RarityStars.RedFiveStars }),
            Rarity.Legendary,
            defaultOnslaughtPreferences
        );
        expect(withoutUnlockCost).toBeLessThan(tokens);
    });

    it('adds mythic shard tokens when the goal reaches blue stars', () => {
        const base = UpgradesService.getLockedUnitAscensionTokens(
            lockedGoal({}),
            Rarity.Legendary,
            defaultOnslaughtPreferences
        );
        const withMythic = UpgradesService.getLockedUnitAscensionTokens(
            lockedGoal({ rarityEnd: Rarity.Mythic, starsEnd: RarityStars.MythicWings, onslaughtMythicShards: 4 }),
            Rarity.Legendary,
            defaultOnslaughtPreferences
        );
        expect(withMythic).toBe(base + 50); // 200 mythic shards at 4 per token
    });
});

const estimates = (preFarmDone: boolean) => {
    const pre = preFarmGoal({ upgradeMaterialId: BASE_INGREDIENT });
    const specific = specificGoal({ upgradeMaterialId: BASE_INGREDIENT, quantity: 5 });
    const upgrades = {
        characters: [],
        blockedMaterials: [],
        upgradesRaids: preFarmDone
            ? []
            : [
                  {
                      raids: [
                          {
                              relatedGoals: [pre.goalId],
                              raidLocations: [],
                              energyTotal: 50,
                              countByGoalId: { [pre.goalId]: 5 },
                              relatedCharacters: [],
                          },
                      ],
                  },
              ],
    } as unknown as Parameters<typeof GoalsService.buildGoalEstimates>[0];
    return GoalsService.buildGoalEstimates(upgrades, [], [specific], [], [], [], true, [pre]);
};

describe('goals covered by a pre-farm goal', () => {
    it('is not completed while the pre-farm goal still has work', () => {
        const result = estimates(false);
        expect(result.find(estimate => estimate.goalId === 'prefarm')?.completed).toBe(false);
        expect(result.find(estimate => estimate.goalId === 'specific')?.completed).toBe(false);
        expect(result.find(estimate => estimate.goalId === 'specific')?.waitingOnPreFarm).toBe(true);
    });

    it('is completed once the pre-farm goal is done too', () => {
        const result = estimates(true);
        expect(result.find(estimate => estimate.goalId === 'prefarm')?.completed).toBe(true);
        expect(result.find(estimate => estimate.goalId === 'specific')?.completed).toBe(true);
        expect(result.find(estimate => estimate.goalId === 'specific')?.waitingOnPreFarm).toBeUndefined();
    });
});

const raid = (goalId: string) => ({
    relatedGoals: [goalId],
    raidLocations: [],
    energyTotal: 50,
    countByGoalId: { [goalId]: 5 },
    relatedCharacters: [],
});

describe('goals partly covered by a pre-farm goal', () => {
    it('is flagged when it still has work of its own', () => {
        const pre = preFarmGoal({ upgradeMaterialId: BASE_INGREDIENT });
        const specific = specificGoal({ upgradeMaterialId: BASE_INGREDIENT, quantity: 5 });
        const upgrades = {
            characters: [],
            blockedMaterials: [],
            upgradesRaids: [{ raids: [raid(pre.goalId), raid(specific.goalId)] }],
        } as unknown as Parameters<typeof GoalsService.buildGoalEstimates>[0];
        const result = GoalsService.buildGoalEstimates(upgrades, [], [specific], [], [], [], true, [pre]);
        const estimate = result.find(item => item.goalId === 'specific');
        expect(estimate?.completed).toBe(false);
        expect(estimate?.partlyCoveredByPreFarm).toBe(true);
        expect(estimate?.waitingOnPreFarm).toBeUndefined();
    });
});
