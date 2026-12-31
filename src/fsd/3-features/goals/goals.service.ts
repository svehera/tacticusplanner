/* eslint-disable boundaries/element-types */
/* eslint-disable import-x/no-internal-modules */
import { cloneDeep, orderBy, sum } from 'lodash';

import { rankToLevel, rarityToStars } from 'src/models/constants';
import { CampaignsLocationsUsage, PersonalGoalType } from 'src/models/enums';
import { IInventory, IPersonalGoal } from 'src/models/interfaces';

import {
    Alliance,
    Rank,
    Rarity,
    RarityStars,
    XP_BOOK_GOLD_COST,
    XP_BOOK_VALUE,
    XP_BOOK_ORDER,
    pickXpBookRarity,
} from '@/fsd/5-shared/model';

import { CharactersService } from '@/fsd/4-entities/character';
import { ICharacter2 } from '@/fsd/4-entities/character/model';
import { IPreFarmMaterialForGoalsGoal, IUpgradeMaterialGoal } from '@/fsd/4-entities/goal/model';
import { IMow2, IMowLevelMaterials, MowsService } from '@/fsd/4-entities/mow';
import { OrbAscensionCalculator } from '@/fsd/4-entities/unit/unit-ascension.service';
import { isCharacter, isMow } from '@/fsd/4-entities/unit/units.functions';

import { CharactersAbilitiesService } from '@/fsd/3-features/characters/characters-abilities.service';
import { CharactersXpService } from '@/fsd/3-features/characters/characters-xp.service';
import { IUnit } from '@/fsd/3-features/characters/characters.models';
import {
    CharacterRaidGoalSelect,
    ICharacterAscendGoal,
    ICharacterRaidGoalSelectBase,
    ICharacterUnlockGoal,
    ICharacterUpgradeAbilities,
    ICharacterUpgradeMow,
    ICharacterUpgradeRankGoal,
    IEstimatedUpgrades,
    IGoalEstimate,
    IMaterialQuantityInfo,
    TypedGoalSelect,
} from '@/fsd/3-features/goals/goals.models';
import { UpgradesService } from '@/fsd/3-features/goals/upgrades.service';

import {
    IOnslaughtPreferences,
    defaultOnslaughtPreferences,
    getOnslaughtMidpointForCharacter,
} from '@/fsd/1-pages/input-onslaught/onslaught-rewards';
import { XpUseState } from '@/fsd/1-pages/input-resources';
import { XpIncomeState } from '@/fsd/1-pages/input-xp-income';
import { MowLookupService } from '@/fsd/1-pages/learn-mow/mow-lookup.service';

interface RevisedGoals {
    goalEstimates: IGoalEstimate[];
    neededBadges: Record<Alliance, Record<Rarity, number>>;
    neededForgeBadges: Record<Rarity, number>;
    neededComponents: Record<Alliance, number>;
    neededXp: number;
    neededOrbs: Record<Alliance, Record<Rarity, number>>;
}

interface IXpLevel {
    currentLevel: number;
    xpAtLevel: number;
    xpFromPriorGoalApplied?: boolean;
}

interface XpBookAccrual {
    accruedDate: Date;
    booksAccrued: number;
}

export class GoalsService {
    private static currentCharacterXp(
        characterId: string,
        goals: (ICharacterUpgradeRankGoal | ICharacterUpgradeMow | ICharacterUpgradeAbilities)[],
        currentGoalPriority: number,
        characters: ICharacter2[]
    ): IXpLevel {
        // Only active prior goals count as reached: a paused goal farms nothing, so its XP must be owed here.
        const priorGoals = goals.filter(g => g.priority < currentGoalPriority && g.unitId === characterId && g.include);
        const character = characters.find(c => c.snowprintId === characterId);
        const returnValue: IXpLevel = {
            currentLevel: Math.max(character?.level ?? 1, 1),
            xpAtLevel: character?.xp ?? 0,
        };
        for (const goal of priorGoals) {
            if (goal.type === PersonalGoalType.UpgradeRank) {
                const upgradeGoal = goal as ICharacterUpgradeRankGoal;
                const rankApplied = upgradeGoal.rankAppliedUpgrades ?? 0;
                const targetLevel =
                    rankApplied > 0 && upgradeGoal.rankEnd >= Rank.Diamond3
                        ? rankToLevel[upgradeGoal.rankEnd as Rank] + rankApplied - 1
                        : rankToLevel[(upgradeGoal.rankEnd ?? Rank.Stone2) as Rank];
                if (targetLevel > returnValue.currentLevel) {
                    returnValue.currentLevel = targetLevel;
                    returnValue.xpAtLevel = 0;
                    returnValue.xpFromPriorGoalApplied = true;
                }
            } else if (goal.type === PersonalGoalType.CharacterAbilities) {
                const abilityGoal = goal as ICharacterUpgradeAbilities;
                const targetLevel = Math.max(abilityGoal.activeEnd, abilityGoal.passiveEnd);
                if (targetLevel > returnValue.currentLevel) {
                    returnValue.currentLevel = targetLevel;
                    returnValue.xpAtLevel = 0;
                    returnValue.xpFromPriorGoalApplied = true;
                }
            }
        }

        return returnValue;
    }

    public static buildGoalEstimates(
        estimatedUpgradesTotal: IEstimatedUpgrades,
        shardsGoals: Array<ICharacterUnlockGoal | ICharacterAscendGoal>,
        upgradeMaterialGoals: IUpgradeMaterialGoal[],
        upgradeRankOrMowGoals: Array<ICharacterUpgradeRankGoal | ICharacterUpgradeMow>,
        upgradeAbilities: Array<ICharacterUpgradeAbilities>,
        characters: ICharacter2[],
        isGoalPriority: boolean = false,
        preFarmGoals: IPreFarmMaterialForGoalsGoal[] = []
    ): IGoalEstimate[] {
        const result: IGoalEstimate[] = [];

        for (const goal of [shardsGoals, upgradeMaterialGoals, upgradeRankOrMowGoals, preFarmGoals].flat()) {
            const estimate: IGoalEstimate = {
                goalId: goal.goalId,
                energyTotal: 0,
                daysTotal: 0,
                oTokensTotal: 0,
                daysLeft: 0,
                xpBooksTotal: 0,
            };
            for (const [index, day] of estimatedUpgradesTotal.upgradesRaids.entries()) {
                let raidedToday = false;
                for (const raid of day.raids) {
                    if (!raid.relatedGoals.includes(goal.goalId)) continue;
                    for (const location of raid.raidLocations) {
                        if (UpgradesService.isOnslaughtLocation(location)) {
                            estimate.oTokensTotal += location.raidsToPerform;
                        }
                    }
                    if (raid.raidLocations.some(location => location.raidsToPerform > 0)) {
                        raidedToday = true;
                    }
                    const totalRequired = Object.values(raid.countByGoalId ?? {}).reduce(
                        (sum, count) => sum + count,
                        0
                    );
                    const goalRequired = raid.countByGoalId?.[goal.goalId] ?? 0;
                    estimate.energyTotal +=
                        totalRequired > 0 && goalRequired > 0
                            ? Math.round(raid.energyTotal * (goalRequired / totalRequired))
                            : Math.round(raid.energyTotal / Math.max(1, raid.relatedCharacters.length));
                }
                if (raidedToday) {
                    ++estimate.daysTotal;
                    estimate.daysLeft = index + 1;
                }
            }
            if (goal.type === PersonalGoalType.UpgradeRank && !goal.manuallyFarmXp) {
                const rankApplied = goal.rankAppliedUpgrades ?? 0;
                const targetLevel =
                    rankApplied > 0 && goal.rankEnd >= Rank.Diamond3
                        ? rankToLevel[goal.rankEnd as Rank] + rankApplied - 1
                        : rankToLevel[(goal.rankEnd ?? Rank.Stone2) as Rank];
                const currentXp = this.currentCharacterXp(
                    goal.unitId,
                    [...upgradeRankOrMowGoals, ...upgradeAbilities],
                    goal.priority,
                    characters
                );
                const xpEstimate = CharactersXpService.getLegendaryTomesCount(
                    currentXp.currentLevel,
                    currentXp.xpAtLevel,
                    targetLevel
                );
                if (xpEstimate) {
                    xpEstimate.xpFromPreviousGoalApplied = currentXp.xpFromPriorGoalApplied;
                    estimate.xpEstimate = xpEstimate;
                }
            }
            if (goal.type === PersonalGoalType.MowAbilities) {
                const mowMaterials = MowsService.getMaterialsList(goal.unitId, goal.unitName, goal.unitAlliance);

                // Collect indices already covered by higher-priority goals on the same MoW.
                const coveredPrimary = new Set<number>();
                const coveredSecondary = new Set<number>();
                for (const otherGoal of upgradeRankOrMowGoals) {
                    if (
                        otherGoal.type !== PersonalGoalType.MowAbilities ||
                        otherGoal.unitId !== goal.unitId ||
                        otherGoal.priority >= goal.priority
                    )
                        continue;
                    for (let index = otherGoal.primaryStart - 1; index < otherGoal.primaryEnd - 1; index++) {
                        if (mowMaterials[index] !== undefined) coveredPrimary.add(index);
                    }
                    for (let index = otherGoal.secondaryStart - 1; index < otherGoal.secondaryEnd - 1; index++) {
                        if (mowMaterials[index] !== undefined) coveredSecondary.add(index);
                    }
                }

                const filteredMaterials: IMowLevelMaterials[] = [];
                for (let index = goal.primaryStart - 1; index < goal.primaryEnd - 1; index++) {
                    const m = mowMaterials[index];
                    if (m !== undefined && !coveredPrimary.has(index)) filteredMaterials.push(m);
                }
                for (let index = goal.secondaryStart - 1; index < goal.secondaryEnd - 1; index++) {
                    const m = mowMaterials[index];
                    if (m !== undefined && !coveredSecondary.has(index)) filteredMaterials.push(m);
                }

                estimate.mowEstimate = MowLookupService.getTotals(filteredMaterials);
            }
            if (goal.type === PersonalGoalType.Ascend) {
                const ascendGoal = goal as ICharacterAscendGoal;
                const orbs = OrbAscensionCalculator.calculateOrbs(
                    ascendGoal.rarityStart,
                    ascendGoal.starsStart,
                    ascendGoal.rarityEnd,
                    ascendGoal.starsEnd
                );
                estimate.orbsEstimate = {
                    orbs: orbs,
                    alliance: ascendGoal.unitAlliance,
                };
            }
            if (goal.type === PersonalGoalType.Ascend && goal.unitLocked) {
                // Estimate-only: the unit can't be farmed yet, so there are no raids, energy or days.
                estimate.oTokensTotal = goal.lockedUnitTokens ?? 0;
                estimate.unitLocked = true;
            }
            estimate.included = goal.include;
            const blockedEntries = estimatedUpgradesTotal.blockedMaterials.filter(m =>
                m.relatedGoals.includes(goal.goalId)
            );
            if (blockedEntries.length === 0) {
                estimate.blocked = false;
            } else if (isGoalPriority) {
                const allGoals = [...shardsGoals, ...upgradeMaterialGoals, ...upgradeRankOrMowGoals, ...preFarmGoals];
                const goalPriorityMap = new Map(allGoals.map(g => [g.goalId, g.priority]));

                estimate.blocked = blockedEntries.some(blockedEntry => {
                    const available = blockedEntry.acquiredCount ?? 0;

                    const requiredForThisGoal = sum(
                        estimatedUpgradesTotal.characters
                            .filter(unit => unit.goalId === goal.goalId)
                            .map(unit => unit.baseUpgradesTotal[blockedEntry.id] ?? 0)
                    );

                    let requiredForHigher = 0;
                    for (const unit of estimatedUpgradesTotal.characters) {
                        const pr = goalPriorityMap.get(unit.goalId);
                        if (pr === undefined) continue;
                        if (pr >= (goal.priority ?? Number.POSITIVE_INFINITY)) continue;
                        requiredForHigher += unit.baseUpgradesTotal[blockedEntry.id] ?? 0;
                    }

                    return available < requiredForHigher + requiredForThisGoal;
                });
            } else {
                estimate.blocked = true;
            }
            estimate.completed =
                !estimate.blocked && estimate.included && estimate.oTokensTotal === 0 && estimate.energyTotal === 0;
            result.push(estimate);
        }

        if (upgradeAbilities.length > 0) {
            for (const goal of upgradeAbilities) {
                const targetLevel = Math.max(goal.activeEnd, goal.passiveEnd);
                const currentXp = this.currentCharacterXp(
                    goal.unitId,
                    [...upgradeRankOrMowGoals, ...upgradeAbilities],
                    goal.priority,
                    characters
                );
                const xpEstimate = CharactersXpService.getLegendaryTomesCount(
                    currentXp.currentLevel,
                    currentXp.xpAtLevel,
                    targetLevel
                );
                const activeAbility = CharactersAbilitiesService.getMaterials(goal.activeStart, goal.activeEnd);
                const passiveAbility = CharactersAbilitiesService.getMaterials(goal.passiveStart, goal.passiveEnd);

                const abilitiesEstimate = CharactersAbilitiesService.getTotals(
                    [...activeAbility, ...passiveAbility],
                    goal.unitAlliance
                );

                result.push({
                    goalId: goal.goalId,
                    abilitiesEstimate,
                    xpEstimateAbilities: xpEstimate,
                    daysLeft: 0,
                    energyTotal: 0,
                    oTokensTotal: 0,
                    daysTotal: 0,
                    xpBooksTotal: 0,
                    included: goal.include,
                    completed: goal.activeStart >= goal.activeEnd && goal.passiveStart >= goal.passiveEnd,
                });
            }
        }

        this.reopenGoalsWaitingOnPreFarm(result, preFarmGoals);

        return result;
    }

    /**
     * A goal whose materials are covered by an active pre-farm goal has nothing left to raid itself, so it
     * looks complete. It isn't until the pre-farm goal that supplies it is done, so reopen it.
     */
    private static reopenGoalsWaitingOnPreFarm(
        estimates: IGoalEstimate[],
        preFarmGoals: IPreFarmMaterialForGoalsGoal[]
    ) {
        const estimateById = new Map(estimates.map(estimate => [estimate.goalId, estimate]));
        for (const preFarm of preFarmGoals) {
            if (!preFarm.include || estimateById.get(preFarm.goalId)?.completed !== false) continue;
            for (const goalId of preFarm.goalIds) {
                const covered = estimateById.get(goalId);
                if (!covered) continue;
                if (covered.completed) {
                    covered.completed = false;
                    covered.waitingOnPreFarm = true;
                } else if (!covered.waitingOnPreFarm) {
                    covered.partlyCoveredByPreFarm = true;
                }
            }
        }
    }

    // TODO - fix all callers
    static prepareGoals(
        goals: IPersonalGoal[],
        characters: IUnit[],
        onlySelected: boolean,
        onslaughtPreferences: IOnslaughtPreferences = defaultOnslaughtPreferences
    ): {
        allGoals: TypedGoalSelect[];
        shardsGoals: Array<ICharacterUnlockGoal | ICharacterAscendGoal>;
        upgradeRankOrMowGoals: Array<ICharacterUpgradeRankGoal | ICharacterUpgradeMow>;
        upgradeMaterialGoals: IUpgradeMaterialGoal[];
        preFarmGoals: IPreFarmMaterialForGoalsGoal[];
        upgradeAbilities: Array<ICharacterUpgradeAbilities>;
        ascendGoals: Array<ICharacterAscendGoal>;
    } {
        const allGoals = goals
            .map(g => {
                const resolvedChar = CharactersService.resolveCharacter(g.character);
                const resolvedMow =
                    MowsService.resolveToStatic(g.character) ?? MowsService.resolveOldIdToStatic(g.character);
                const relatedCharacter = characters.find(
                    x =>
                        x.snowprintId === (resolvedChar?.snowprintId ?? '') ||
                        x.snowprintId === (resolvedMow?.snowprintId ?? '')
                );
                if (
                    g.type === PersonalGoalType.UpgradeMaterial ||
                    g.type === PersonalGoalType.PreFarmMaterialForGoals
                ) {
                    return this.convertToTypedGoal(g);
                } else if (
                    ![
                        PersonalGoalType.UpgradeRank,
                        PersonalGoalType.Ascend,
                        PersonalGoalType.Unlock,
                        PersonalGoalType.MowAbilities,
                        PersonalGoalType.CharacterAbilities,
                    ].includes(g.type) ||
                    !relatedCharacter
                ) {
                    console.warn('Goal not applicable for character or mow:', g);
                    return;
                }
                return this.convertToTypedGoal(g, relatedCharacter, onslaughtPreferences);
            })
            .filter(g => !!g) as TypedGoalSelect[];

        const selectedGoals = onlySelected ? allGoals.filter(x => x.include) : allGoals;

        const shardsGoals = selectedGoals.filter(x =>
            [PersonalGoalType.Ascend, PersonalGoalType.Unlock].includes(x.type)
        ) as Array<ICharacterUnlockGoal | ICharacterAscendGoal>;

        const upgradeRankOrMowGoals = selectedGoals.filter(x =>
            [PersonalGoalType.UpgradeRank, PersonalGoalType.MowAbilities].includes(x.type)
        ) as Array<ICharacterUpgradeRankGoal>;

        const upgradeMaterialGoals = selectedGoals.filter(
            x => x.type === PersonalGoalType.UpgradeMaterial
        ) as IUpgradeMaterialGoal[];

        const preFarmGoals = selectedGoals.filter(
            x => x.type === PersonalGoalType.PreFarmMaterialForGoals
        ) as IPreFarmMaterialForGoalsGoal[];

        const upgradeAbilities = selectedGoals.filter(x =>
            [PersonalGoalType.CharacterAbilities].includes(x.type)
        ) as Array<ICharacterUpgradeAbilities>;

        const ascendGoals = selectedGoals.filter(x =>
            [PersonalGoalType.Ascend].includes(x.type)
        ) as Array<ICharacterAscendGoal>;

        return {
            allGoals,
            shardsGoals,
            upgradeRankOrMowGoals,
            upgradeMaterialGoals,
            preFarmGoals,
            upgradeAbilities,
            ascendGoals,
        };
    }
    static convertToTypedGoal(
        g: IPersonalGoal,
        unit?: IUnit,
        onslaughtPreferences: IOnslaughtPreferences = defaultOnslaughtPreferences
    ): TypedGoalSelect | undefined {
        if (g.type === PersonalGoalType.UpgradeMaterial) {
            if (g.upgradeMaterialId === undefined) return;
            if ((g.upgradeMaterialQuantity ?? 0) < 1) return;
            return {
                type: PersonalGoalType.UpgradeMaterial,
                priority: g.priority,
                goalId: g.id,
                include: g.dailyRaids,
                upgradeMaterialId: g.upgradeMaterialId,
                quantity: g.upgradeMaterialQuantity,
                notes: g.notes,
            } as IUpgradeMaterialGoal;
        }

        if (g.type === PersonalGoalType.PreFarmMaterialForGoals) {
            if (!g.upgradeMaterialId) return;
            return {
                type: PersonalGoalType.PreFarmMaterialForGoals,
                priority: g.priority,
                goalId: g.id,
                include: g.dailyRaids,
                upgradeMaterialId: g.upgradeMaterialId,
                goalIds: g.preFarmGoalIds ?? [],
                notes: g.notes ?? '',
            } as IPreFarmMaterialForGoalsGoal;
        }

        if (!unit) {
            return;
        }

        if (isMow(unit)) {
            const base: ICharacterRaidGoalSelectBase = {
                priority: g.priority,
                goalId: g.id,
                include: g.dailyRaids,
                unitId: unit.snowprintId,
                unitName: unit.name,
                unitIcon: unit.icon,
                unitRoundIcon: unit.roundIcon,
                notes: g.notes ?? '',
                unitAlliance: unit.alliance as Alliance,
            };

            if (g.type === PersonalGoalType.MowAbilities) {
                const mow = unit as IMow2;
                const primaryStart = Math.max(
                    g.startingFirstAbilityLevel ?? mow.primaryAbilityLevel,
                    mow.primaryAbilityLevel
                );
                const secondaryStart = Math.max(
                    g.startingSecondAbilityLevel ?? mow.secondaryAbilityLevel,
                    mow.secondaryAbilityLevel
                );
                const result: ICharacterUpgradeMow = {
                    type: PersonalGoalType.MowAbilities,
                    primaryStart,
                    primaryEnd: g.firstAbilityLevel ?? mow.primaryAbilityLevel,
                    secondaryStart,
                    secondaryEnd: g.secondAbilityLevel ?? mow.secondaryAbilityLevel,
                    upgradesRarity: g.upgradesRarity ?? [],
                    rarity: unit.rarity,
                    stars: unit.stars,
                    shards: unit.shards,
                    ...base,
                };
                return result;
            }

            if (g.type === PersonalGoalType.Ascend) {
                const rarityStart = Math.max(g.startingRarity ?? unit.rarity, unit.rarity) as Rarity;
                const starsStart: RarityStars =
                    rarityStart === unit.rarity
                        ? (Math.max(g.startingStars ?? unit.stars, unit.stars) as RarityStars)
                        : (g.startingStars ?? rarityToStars[rarityStart]);
                const useActualProgress = rarityStart === unit.rarity && starsStart === unit.stars;
                const result: ICharacterAscendGoal = {
                    type: PersonalGoalType.Ascend,
                    rarityStart,
                    rarityEnd: g.targetRarity!,
                    shards: useActualProgress ? unit.shards : 0,
                    mythicShards: useActualProgress ? (unit.mythicShards ?? 0) : 0,
                    starsStart,
                    starsEnd: g.targetStars ?? rarityToStars[g.targetRarity!],
                    onslaughtShards: unit.alliance
                        ? getOnslaughtMidpointForCharacter(
                              unit.rarity,
                              unit.stars,
                              unit.alliance as Alliance,
                              onslaughtPreferences
                          )
                        : 0,
                    onslaughtMythicShards: unit.alliance
                        ? getOnslaughtMidpointForCharacter(
                              Math.max(unit.rarity, Rarity.Legendary) as Rarity,
                              Math.max(unit.stars, RarityStars.OneBlueStar) as RarityStars,
                              unit.alliance as Alliance,
                              onslaughtPreferences
                          )
                        : 0,
                    campaignsUsage: g.campaignsUsage ?? CampaignsLocationsUsage.LeastEnergy,
                    mythicCampaignsUsage: g.mythicCampaignsUsage ?? CampaignsLocationsUsage.LeastEnergy,
                    farmType: g.shardFarmType ?? 'both',
                    ...base,
                };
                if (!(unit as IMow2).unlocked) {
                    result.unitLocked = true;
                    result.lockedUnitTokens = UpgradesService.getLockedUnitAscensionTokens(
                        result,
                        Rarity.Common,
                        onslaughtPreferences
                    );
                }
                return result;
            }
        }

        if (isCharacter(unit)) {
            const base: ICharacterRaidGoalSelectBase = {
                priority: g.priority,
                goalId: g.id,
                include: g.dailyRaids,
                unitId: unit.snowprintId,
                unitName: unit.shortName,
                unitIcon: unit.icon,
                unitRoundIcon: unit.roundIcon,
                unitAlliance: unit.alliance,
                notes: g.notes ?? '',
            };

            if (g.type === PersonalGoalType.Ascend) {
                const targetStars = g.targetStars ?? rarityToStars[g.targetRarity!];
                const targetNeedsMythicShards =
                    g.targetRarity! >= Rarity.Mythic ||
                    (g.targetRarity! === Rarity.Legendary && targetStars >= RarityStars.OneBlueStar);
                // Mythic shards are earned once the character reaches Legendary+OneBlueStar.
                // Clamp to that threshold so cross-boundary goals don't use the regular shard rate.
                const defaultMythicShards =
                    targetNeedsMythicShards && unit.alliance
                        ? getOnslaughtMidpointForCharacter(
                              Math.max(unit.rarity, Rarity.Legendary) as Rarity,
                              Math.max(unit.stars, RarityStars.OneBlueStar) as RarityStars,
                              unit.alliance,
                              onslaughtPreferences
                          )
                        : 0;
                const rarityStart = Math.max(g.startingRarity ?? unit.rarity, unit.rarity) as Rarity;
                const starsStart: RarityStars =
                    rarityStart === unit.rarity
                        ? (Math.max(g.startingStars ?? unit.stars, unit.stars) as RarityStars)
                        : (g.startingStars ?? rarityToStars[rarityStart]);
                const useActualProgress = rarityStart === unit.rarity && starsStart === unit.stars;
                const result: ICharacterAscendGoal = {
                    type: PersonalGoalType.Ascend,
                    rarityStart,
                    rarityEnd: g.targetRarity!,
                    shards: useActualProgress ? unit.shards : 0,
                    mythicShards: useActualProgress ? (unit.mythicShards ?? 0) : 0,
                    starsStart,
                    starsEnd: targetStars,
                    onslaughtShards: unit.alliance
                        ? getOnslaughtMidpointForCharacter(unit.rarity, unit.stars, unit.alliance, onslaughtPreferences)
                        : 0,
                    onslaughtMythicShards: defaultMythicShards,
                    campaignsUsage: g.campaignsUsage ?? CampaignsLocationsUsage.LeastEnergy,
                    mythicCampaignsUsage: g.mythicCampaignsUsage ?? CampaignsLocationsUsage.LeastEnergy,
                    farmType: g.shardFarmType ?? 'both',
                    ...base,
                };
                if (unit.rank === Rank.Locked) {
                    result.unitLocked = true;
                    result.lockedUnitTokens = UpgradesService.getLockedUnitAscensionTokens(
                        result,
                        unit.initialRarity,
                        onslaughtPreferences
                    );
                }
                return result;
            }

            if (g.type === PersonalGoalType.CharacterAbilities) {
                const result: ICharacterUpgradeAbilities = {
                    type: PersonalGoalType.CharacterAbilities,
                    level: unit.level,
                    xp: unit.xp,
                    activeStart: unit.activeAbilityLevel,
                    activeEnd: g.firstAbilityLevel ?? unit.activeAbilityLevel,
                    passiveStart: unit.passiveAbilityLevel,
                    passiveEnd: g.secondAbilityLevel ?? unit.passiveAbilityLevel,
                    ...base,
                };
                return result;
            }

            if (g.type === PersonalGoalType.Unlock) {
                const result: ICharacterUnlockGoal = {
                    type: PersonalGoalType.Unlock,

                    shards: unit.shards,
                    mythicShards: 0,
                    rarity: unit.rarity,
                    rank: unit.rank,
                    faction: unit.faction,
                    campaignsUsage: g.campaignsUsage ?? CampaignsLocationsUsage.LeastEnergy,
                    ...base,
                };
                return result;
            }

            if (g.type === PersonalGoalType.UpgradeRank) {
                const rankStart = Math.max(g.startingRank ?? unit.rank, unit.rank);
                const rankEnd = g.targetRank!;
                // Diamond3+ ranks use the appliedUpgrades (partial target) system, not the .5 flag.
                // Clear any stale point5 so goals saved before the rank changed don't keep a phantom .5.
                const result: ICharacterUpgradeRankGoal = {
                    type: PersonalGoalType.UpgradeRank,
                    rankStart,
                    rankEnd,
                    rankPoint5: rankEnd >= Rank.Diamond3 ? false : g.rankPoint5!,
                    rankStartPoint5: rankStart >= Rank.Diamond3 ? false : (g.startingRankPoint5 ?? false),
                    rankAppliedUpgrades: g.rankAppliedUpgrades ?? 0,
                    rankStartAppliedUpgrades: g.startingRankAppliedUpgrades ?? 0,
                    upgradesRarity: g.upgradesRarity ?? [],
                    appliedUpgrades: rankStart === unit.rank ? unit.upgrades : [],
                    level: unit.level,
                    xp: unit.xp,
                    rarity: unit.rarity,
                    manuallyFarmXp: g.manuallyFarmXp ?? false,
                    ...base,
                };
                return result;
            }
        }

        return;
    }

    static convertToGenericGoal(goal: TypedGoalSelect): IPersonalGoal | undefined {
        const base: IPersonalGoal = {
            id: goal.goalId,
            type: goal.type,
            priority: goal.priority,
            dailyRaids: goal.include,
            character: '',
            notes: goal.notes,
        };
        switch (goal.type) {
            case PersonalGoalType.Unlock: {
                return {
                    ...base,
                    character: goal.unitId,
                    campaignsUsage: goal.campaignsUsage,
                };
            }
            case PersonalGoalType.UpgradeRank: {
                return {
                    ...base,
                    character: goal.unitId,
                    startingRank: goal.rankStart,
                    startingRankPoint5: goal.rankStartPoint5,
                    startingRankAppliedUpgrades: goal.rankStartAppliedUpgrades,
                    targetRank: goal.rankEnd,
                    rankPoint5: goal.rankPoint5,
                    rankAppliedUpgrades: goal.rankAppliedUpgrades,
                    upgradesRarity: goal.upgradesRarity,
                    manuallyFarmXp: goal.manuallyFarmXp,
                };
            }
            case PersonalGoalType.Ascend: {
                return {
                    ...base,
                    character: goal.unitId,
                    startingRarity: goal.rarityStart,
                    startingStars: goal.starsStart,
                    targetRarity: goal.rarityEnd,
                    targetStars: goal.starsEnd,
                    campaignsUsage: goal.campaignsUsage,
                    mythicCampaignsUsage: goal.mythicCampaignsUsage,
                    shardFarmType: goal.farmType,
                };
            }
            case PersonalGoalType.MowAbilities: {
                return {
                    ...base,
                    character: goal.unitId,
                    startingFirstAbilityLevel: goal.primaryStart,
                    startingSecondAbilityLevel: goal.secondaryStart,
                    firstAbilityLevel: goal.primaryEnd,
                    secondAbilityLevel: goal.secondaryEnd,
                    upgradesRarity: goal.upgradesRarity,
                };
            }
            case PersonalGoalType.CharacterAbilities: {
                return {
                    ...base,
                    character: goal.unitId,
                    firstAbilityLevel: goal.activeEnd,
                    secondAbilityLevel: goal.passiveEnd,
                };
            }
            case PersonalGoalType.UpgradeMaterial: {
                return {
                    ...base,
                    upgradeMaterialId: goal.upgradeMaterialId,
                    upgradeMaterialQuantity: goal.quantity,
                };
            }
            case PersonalGoalType.PreFarmMaterialForGoals: {
                return {
                    ...base,
                    upgradeMaterialId: goal.upgradeMaterialId,
                    preFarmGoalIds: goal.goalIds,
                };
            }
            default: {
                return;
            }
        }
    }

    /** Validation error for a MoW-ability goal's start/end levels, or undefined if valid. */
    public static getMowGoalValidationError(
        primaryStart: number | undefined,
        primaryEnd: number | undefined,
        secondaryStart: number | undefined,
        secondaryEnd: number | undefined
    ): string | undefined {
        if (
            primaryStart === undefined ||
            primaryEnd === undefined ||
            secondaryStart === undefined ||
            secondaryEnd === undefined
        ) {
            return 'Please enter a valid end goal';
        }
        if (primaryEnd <= primaryStart && secondaryEnd <= secondaryStart) {
            return 'Please enter a valid end goal';
        }
        return undefined;
    }

    /**
     * Computes inventory/demand info for an UpgradeMaterial goal card.
     *
     * Total-materials mode: returns held / totalNeeded across all goals / this goal's quantity.
     * Goal-priority mode: also returns how much of this goal is covered by inventory remaining
     * after all higher-priority goals for the same material have taken their share.
     *
     * @param thisGoal - the UpgradeMaterial goal being rendered
     * @param allDemands - flat list of ALL goals (any type) that need this same material, with
     *   their priority and quantity. This MUST include rank, mow, and other upgrade-material goals.
     * @param held - units of this material currently in inventory
     * @param isGoalPriority - whether the farm mode is goal-priority
     */
    static computeMaterialQuantityInfo(
        thisGoal: IUpgradeMaterialGoal,
        allDemands: Array<{ goalId: string; priority: number; quantity: number }>,
        held: number,
        isGoalPriority: boolean
    ): IMaterialQuantityInfo {
        const totalNeeded = sum(allDemands.map(d => d.quantity));

        if (!isGoalPriority) {
            return { held, totalNeeded, thisGoalQuantity: thisGoal.quantity, isGoalPriority: false };
        }

        // Allocate held inventory greedily in priority order (lower number = higher priority).
        const sorted = [...allDemands].toSorted((a, b) => a.priority - b.priority);
        let remaining = held;
        let coveredByInventory = 0;
        for (const d of sorted) {
            const allocated = Math.min(remaining, d.quantity);
            remaining -= allocated;
            if (d.goalId === thisGoal.goalId) {
                coveredByInventory = allocated;
                break;
            }
        }

        return { held, totalNeeded, thisGoalQuantity: thisGoal.quantity, coveredByInventory, isGoalPriority: true };
    }

    static isGoalCompleted(goal: CharacterRaidGoalSelect, goalEstimate: IGoalEstimate): boolean {
        if (goal.type == PersonalGoalType.UpgradeRank) {
            const adamantinePartial = goal.rankAppliedUpgrades ?? 0;
            const hasPartialTarget = goal.rankPoint5 || adamantinePartial > 0;
            return (
                (!hasPartialTarget && goal.rankStart >= goal.rankEnd) ||
                (hasPartialTarget &&
                    (goal.rankStart > goal.rankEnd ||
                        (goal.rankStart === goal.rankEnd &&
                            goal.appliedUpgrades.length >= (adamantinePartial > 0 ? adamantinePartial : 3) &&
                            goalEstimate.energyTotal <= 0)))
            );
        }

        if (goal.type == PersonalGoalType.Ascend) {
            return goal.rarityStart >= goal.rarityEnd && goal.starsStart >= goal.starsEnd;
        }

        if (goal.type == PersonalGoalType.MowAbilities) {
            return goal.primaryStart >= goal.primaryEnd && goal.secondaryStart >= goal.secondaryEnd;
        }

        if (goal.type == PersonalGoalType.CharacterAbilities) {
            return goal.activeStart >= goal.activeEnd && goal.passiveStart >= goal.passiveEnd;
        }

        if (goal.type == PersonalGoalType.Unlock) {
            return goal.rank > Rank.Locked;
        }

        return false;
    }

    public static getGoalAlliance(goalId: string, goals: CharacterRaidGoalSelect[]): Alliance | undefined {
        const goal = goals.find(g => g.goalId === goalId);
        return goal?.unitAlliance;
    }

    public static getGoalUnitName(goalId: string, goals: CharacterRaidGoalSelect[]): string | undefined {
        const goal = goals.find(g => g.goalId === goalId);
        return goal?.unitName;
    }

    private static daysDifference(dateA: Date, dateB: Date): number {
        const msPerDay = 1000 * 60 * 60 * 24;
        return (dateA.getTime() - dateB.getTime()) / msPerDay;
    }

    private static addDays(date: Date, days: number): Date {
        const msPerDay = 1000 * 60 * 60 * 24;
        return new Date(date.getTime() + days * msPerDay);
    }

    /**
     * Calculates the new XpBookAccrual state after using books for a single goal.
     * The process determines the goal's final completion date ONLY based on the book requirement
     * and calculates the resulting surplus/deficit.
     *
     * @param goal The GoalEstimate being completed.
     * @param currentAccrual The current balance of books and the date it was last calculated.
     * @param booksPerDay The constant daily income of books (floating point).
     * @returns A new XpBookAccrual object reflecting the state after the goal is completed.
     */
    private static processGoalAccrual(
        booksNeeded: number,
        currentAccrual: XpBookAccrual,
        booksPerDay: number
    ): XpBookAccrual {
        const netBooksNeeded = booksNeeded - currentAccrual.booksAccrued;

        let bookCompletionDate: Date;

        if (netBooksNeeded <= 0) {
            bookCompletionDate = currentAccrual.accruedDate;
        } else {
            const daysToAccrueFractional = netBooksNeeded / booksPerDay;
            const daysToWaitWhole = Math.ceil(daysToAccrueFractional);
            bookCompletionDate = this.addDays(currentAccrual.accruedDate, daysToWaitWhole);
        }
        const totalDaysElapsed = this.daysDifference(bookCompletionDate, currentAccrual.accruedDate);
        const totalAccruedBooks = currentAccrual.booksAccrued + totalDaysElapsed * booksPerDay;
        const newBooksAccrued = totalAccruedBooks - booksNeeded;
        return {
            accruedDate: bookCompletionDate,
            booksAccrued: newBooksAccrued,
        };
    }

    /**
     * Consumes held books against `xpNeeded`. Returns the XP still uncovered and the gold it costs
     * to apply the books that were consumed.
     */
    private static adjustNeededXp(
        xpNeeded: number,
        heldBooks: Record<Rarity, number>
    ): { xpNeeded: number; goldForHeldBooks: number } {
        let goldForHeldBooks = 0;
        for (const rarity of XP_BOOK_ORDER) {
            const usable = Math.min(Math.floor(xpNeeded / XP_BOOK_VALUE[rarity]), heldBooks[rarity]);
            heldBooks[rarity] -= usable;
            xpNeeded -= usable * XP_BOOK_VALUE[rarity];
            goldForHeldBooks += usable * XP_BOOK_GOLD_COST[rarity];
        }

        if (xpNeeded > 0) {
            for (const rarity of XP_BOOK_ORDER.toReversed()) {
                while (xpNeeded > 0 && heldBooks[rarity] > 0) {
                    xpNeeded = Math.max(0, xpNeeded - XP_BOOK_VALUE[rarity]);
                    heldBooks[rarity] -= 1;
                    goldForHeldBooks += XP_BOOK_GOLD_COST[rarity];
                }
            }
        }

        return { xpNeeded, goldForHeldBooks };
    }

    private static computeHeldBooks(inventory: IInventory, xpUseState: XpUseState): Record<Rarity, number> {
        const heldBooks = { ...inventory.xpBooks };
        if (!xpUseState.useCommon) heldBooks[Rarity.Common] = 0;
        if (!xpUseState.useUncommon) heldBooks[Rarity.Uncommon] = 0;
        if (!xpUseState.useRare) heldBooks[Rarity.Rare] = 0;
        if (!xpUseState.useEpic) heldBooks[Rarity.Epic] = 0;
        if (!xpUseState.useLegendary) heldBooks[Rarity.Legendary] = 0;
        if (!xpUseState.useMythic) heldBooks[Rarity.Mythic] = 0;
        return heldBooks;
    }

    private static _adjustItemCount(
        count: number,
        getHeld: () => number,
        setHeld: (value: number) => void,
        getNeeded: () => number,
        setNeeded: (value: number) => void
    ): number {
        const held = getHeld();
        const toRemove = Math.min(count, held);
        setHeld(held - toRemove);
        const newCount = count - toRemove;
        setNeeded(getNeeded() + newCount);
        return newCount;
    }

    private static _adjustAllianceRarityItems(
        items: Record<Rarity, number> | undefined,
        alliance: Alliance | undefined,
        heldItems: Record<Alliance, Record<Rarity, number>>,
        neededItems: Record<Alliance, Record<Rarity, number>>
    ): void {
        if (!items || alliance === undefined) {
            return;
        }

        for (const [rarityString, rawCount] of Object.entries(items)) {
            const rarity = Number(rarityString) as Rarity;
            if (neededItems[alliance]?.[rarity] === undefined) {
                neededItems[alliance][rarity] = 0;
            }
            items[rarity] = this._adjustItemCount(
                rawCount,
                () => heldItems[alliance]?.[rarity] ?? 0,
                v => {
                    if (heldItems[alliance]) {
                        heldItems[alliance][rarity] = v;
                    }
                },
                () => neededItems[alliance]?.[rarity] ?? 0,
                v => {
                    if (neededItems[alliance]) {
                        neededItems[alliance][rarity] = v;
                    }
                }
            );
        }
    }

    private static _adjustForgeBadges(
        goalMowEstimate: IGoalEstimate['mowEstimate'],
        heldForgeBadges: Record<Rarity, number>,
        neededForgeBadges: Record<Rarity, number>
    ): void {
        if (!goalMowEstimate) {
            return;
        }
        for (const [rarityString, count] of Object.entries(goalMowEstimate.forgeBadges)) {
            const rarity = Number(rarityString) as Rarity;
            goalMowEstimate.forgeBadges[rarity] = this._adjustItemCount(
                count ?? 0,
                () => heldForgeBadges[rarity] ?? 0,
                v => (heldForgeBadges[rarity] = v),
                () => neededForgeBadges[rarity] ?? 0,
                v => (neededForgeBadges[rarity] = v)
            );
        }
    }

    private static _adjustMowComponents(
        goalMowEstimate: IGoalEstimate['mowEstimate'],
        alliance: Alliance | undefined,
        heldComponents: Record<Alliance, number>,
        neededComponents: Record<Alliance, number>
    ): void {
        if (!goalMowEstimate || !alliance) {
            return;
        }
        goalMowEstimate.components = this._adjustItemCount(
            goalMowEstimate.components,
            () => heldComponents[alliance] ?? 0,
            v => (heldComponents[alliance] = v),
            () => neededComponents[alliance] ?? 0,
            v => (neededComponents[alliance] = v)
        );
    }

    private static _adjustGoalXp(
        goal: IGoalEstimate,
        heldBooks: Record<Rarity, number>,
        xpIncomeState: XpIncomeState,
        xpBooksAccrual: XpBookAccrual,
        today: Date,
        xpBookRarityToUse: Rarity
    ): { xpNeeded: number; newXpBooksAccrual: XpBookAccrual } {
        const remainingXp = goal.xpEstimate?.xpLeft ?? goal.xpEstimateAbilities?.xpLeft ?? 0;
        const currentEstimate = goal.xpEstimate ?? goal.xpEstimateAbilities;

        if (!remainingXp || !currentEstimate) {
            if (currentEstimate) {
                if (goal.xpEstimate) goal.xpEstimate = undefined;
                if (goal.xpEstimateAbilities) goal.xpEstimateAbilities = undefined;
            }
            return { xpNeeded: 0, newXpBooksAccrual: xpBooksAccrual };
        }

        const displayRarity = pickXpBookRarity(remainingXp, xpBookRarityToUse);
        const displayBookValue = XP_BOOK_VALUE[displayRarity];
        // Codices are indivisible, so every XP→book conversion rounds UP.
        goal.xpBooksRequired = Math.ceil(remainingXp / displayBookValue);
        goal.xpRequiredTotal = remainingXp;
        const { xpNeeded, goldForHeldBooks } = this.adjustNeededXp(remainingXp, heldBooks);
        goal.xpBooksApplied = goal.xpBooksRequired - Math.ceil(xpNeeded / displayBookValue);
        goal.xpDaysLeft = undefined;

        let newAccrual = xpBooksAccrual;

        goal.xpBooksTotal = Math.ceil(xpNeeded / displayBookValue);
        currentEstimate.bookRarity = displayRarity;
        // Applying a book costs gold whether it's already held or still to be farmed: held books at
        // their own rarity's cost, outstanding books at the display rarity.
        currentEstimate.gold =
            goldForHeldBooks + Math.ceil(xpNeeded / displayBookValue) * XP_BOOK_GOLD_COST[displayRarity];
        if (xpNeeded === 0) {
            currentEstimate.books = 0;
            currentEstimate.xpLeft = 0;
            return { xpNeeded: 0, newXpBooksAccrual: xpBooksAccrual };
        }

        currentEstimate.books = Math.ceil(xpNeeded / displayBookValue);
        currentEstimate.xpLeft = xpNeeded;

        if (xpIncomeState.manualCodicesPerDay > 0) {
            // Accrual stays in the PREFERRED codex — income is earned in those, not in whatever
            // rarity the meter happens to display.
            const booksToAccrue = Math.ceil(xpNeeded / XP_BOOK_VALUE[xpBookRarityToUse]);
            newAccrual = this.processGoalAccrual(booksToAccrue, xpBooksAccrual, xpIncomeState.manualCodicesPerDay);
            goal.xpDaysLeft = Math.ceil((newAccrual.accruedDate.getTime() - today.getTime()) / 86_400_000);
        }

        return { xpNeeded, newXpBooksAccrual: newAccrual };
    }

    private static _processGoalAdjustments(
        goal: IGoalEstimate,
        heldBadges: Record<Alliance, Record<Rarity, number>>,
        neededBadges: Record<Alliance, Record<Rarity, number>>,
        heldOrbs: Record<Alliance, Record<Rarity, number>>,
        neededOrbs: Record<Alliance, Record<Rarity, number>>,
        heldForgeBadges: Record<Rarity, number>,
        neededForgeBadges: Record<Rarity, number>,
        heldComponents: Record<Alliance, number>,
        neededComponents: Record<Alliance, number>,
        upgradeRankOrMowGoals: (ICharacterUpgradeRankGoal | ICharacterUpgradeMow)[],
        ascendGoals: ICharacterAscendGoal[]
    ) {
        if (goal.abilitiesEstimate || goal.mowEstimate) {
            const badgeEstimate = goal.mowEstimate ?? goal.abilitiesEstimate!;
            // Snapshot the full requirement before held badges are subtracted so the UI can show progress.
            badgeEstimate.badgesRequired ??= { ...badgeEstimate.badges };
            const badges = badgeEstimate.badges;
            const alliance =
                goal.abilitiesEstimate?.alliance ?? GoalsService.getGoalAlliance(goal.goalId, upgradeRankOrMowGoals)!;
            this._adjustAllianceRarityItems(badges, alliance, heldBadges, neededBadges);
        }

        if (goal.orbsEstimate) {
            goal.orbsEstimate.orbsRequired ??= { ...goal.orbsEstimate.orbs };
            const orbs = goal.orbsEstimate.orbs;
            const alliance = goal.orbsEstimate.alliance ?? GoalsService.getGoalAlliance(goal.goalId, ascendGoals);
            this._adjustAllianceRarityItems(orbs, alliance, heldOrbs, neededOrbs);
        }

        if (goal.mowEstimate) {
            goal.mowEstimate.forgeBadgesRequired ??= { ...goal.mowEstimate.forgeBadges };
            goal.mowEstimate.componentsRequired ??= goal.mowEstimate.components;
            this._adjustForgeBadges(goal.mowEstimate, heldForgeBadges, neededForgeBadges);
            const alliance = GoalsService.getGoalAlliance(goal.goalId, upgradeRankOrMowGoals)!;
            this._adjustMowComponents(goal.mowEstimate, alliance, heldComponents, neededComponents);
        }
    }

    /**
     * Computes the total number of remaining resources needed AND adjusts all goals to use as
     * many possible resources from our existing inventory.
     */
    public static adjustGoalEstimates(
        goals: IPersonalGoal[],
        goalsEstimate: IGoalEstimate[],
        inventory: IInventory,
        xpUseState: XpUseState,
        upgradeRankOrMowGoals: (ICharacterUpgradeRankGoal | ICharacterUpgradeMow)[],
        ascendGoals: ICharacterAscendGoal[],
        xpIncomeState: XpIncomeState
    ): RevisedGoals {
        const createRarityRecord = (): Record<Rarity, number> => ({
            [Rarity.Common]: 0,
            [Rarity.Uncommon]: 0,
            [Rarity.Rare]: 0,
            [Rarity.Epic]: 0,
            [Rarity.Legendary]: 0,
            [Rarity.Mythic]: 0,
        });

        const heldBooks = this.computeHeldBooks(inventory, xpUseState);

        const neededBadges: Record<Alliance, Record<Rarity, number>> = {
            [Alliance.Chaos]: createRarityRecord(),
            [Alliance.Imperial]: createRarityRecord(),
            [Alliance.Xenos]: createRarityRecord(),
        };

        const neededOrbs: Record<Alliance, Record<Rarity, number>> = {
            [Alliance.Chaos]: createRarityRecord(),
            [Alliance.Imperial]: createRarityRecord(),
            [Alliance.Xenos]: createRarityRecord(),
        };

        const neededForgeBadges: Record<Rarity, number> = createRarityRecord();
        const neededComponents: Record<Alliance, number> = {
            [Alliance.Chaos]: 0,
            [Alliance.Imperial]: 0,
            [Alliance.Xenos]: 0,
        };
        const heldBadges = cloneDeep(inventory.abilityBadges);
        const heldOrbs = cloneDeep(inventory?.orbs) || {};
        const heldForgeBadges = cloneDeep(inventory.forgeBadges);
        const heldComponents = cloneDeep(inventory.components);

        const newGoalsEstimates: IGoalEstimate[] = cloneDeep(goalsEstimate);
        const goalsByPrio = orderBy(
            goals.map(x => ({ id: x.id, priority: x.priority, unit: x.character })),
            ['priority'],
            ['asc']
        );
        let totalXpNeeded = 0;
        const today = new Date();
        let xpBooksAccrual = { accruedDate: today, booksAccrued: 0 } as XpBookAccrual;
        try {
            for (const goalIdAndPriority of goalsByPrio) {
                const goal = newGoalsEstimates.find(x => x.goalId === goalIdAndPriority.id);

                if (goal === undefined) {
                    console.error('could not find goal estimate for goal id ' + goalIdAndPriority.id);
                    continue;
                }

                if (goal.included !== false) {
                    const { xpNeeded, newXpBooksAccrual } = this._adjustGoalXp(
                        goal,
                        heldBooks,
                        xpIncomeState,
                        xpBooksAccrual,
                        today,
                        xpIncomeState.defaultCodexToUse
                    );
                    totalXpNeeded += xpNeeded;
                    xpBooksAccrual = newXpBooksAccrual;
                }

                if (goal.included !== false) {
                    this._processGoalAdjustments(
                        goal,
                        heldBadges,
                        neededBadges,
                        heldOrbs,
                        neededOrbs,
                        heldForgeBadges,
                        neededForgeBadges,
                        heldComponents,
                        neededComponents,
                        upgradeRankOrMowGoals,
                        ascendGoals
                    );
                }
                if (
                    goal.completed &&
                    goal.orbsEstimate &&
                    Object.values(goal.orbsEstimate.orbs).some(count => count > 0)
                ) {
                    goal.completed = false;
                }
            }
        } catch (error) {
            console.error('Error adjusting goal estimates:', error);
            console.error('goals:', JSON.stringify(goals));
            console.error('goalsEstimate:', JSON.stringify(goalsEstimate));
            console.error('inventory:', JSON.stringify(inventory));
            console.error('xpUseState:', JSON.stringify(xpUseState));
            console.error('upgradeRankOrMowGoals:', JSON.stringify(upgradeRankOrMowGoals));
            console.error('xpIncomeState:', JSON.stringify(xpIncomeState));
        }

        return {
            neededBadges,
            neededForgeBadges,
            neededComponents,
            goalEstimates: newGoalsEstimates,
            neededXp: totalXpNeeded,
            neededOrbs,
        };
    }
}
