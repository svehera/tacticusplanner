/* eslint-disable boundaries/element-types */
/* eslint-disable import-x/no-internal-modules */
import { CampaignsLocationsUsage, PersonalGoalType } from 'src/models/enums';
import {
    ICampaignBattleComposed,
    ICampaignsProgress,
    ICampaignsFilters,
    IDailyRaidsPreferences,
} from 'src/models/interfaces';

import { Rarity } from '@/fsd/5-shared/model';

import { IUnitUpgradeRank } from '@/fsd/4-entities/character';
import { IUnitShards } from '@/fsd/4-entities/character/model';
import {
    ICharacterAscendGoal,
    ICharacterRaidGoalSelectBase,
    ICharacterUnlockGoal,
    ICharacterUpgradeMow,
    ICharacterUpgradeRankGoal,
} from '@/fsd/4-entities/goal';
import { IPreFarmMaterialForGoalsGoal, IUpgradeMaterialGoal } from '@/fsd/4-entities/goal/model';
import { IBaseUpgrade } from '@/fsd/4-entities/upgrade';

import {
    ICharacterAbilitiesMaterialsTotal,
    ICharacterAscendOrbsTotal,
    IXpEstimate,
} from '@/fsd/3-features/characters/characters.models';

export interface IMowMaterialsTotal {
    components: number;
    salvage: number;
    gold: number;
    /** Badges still to farm once held ones are applied (equals `badgesRequired` before adjustment). */
    badges: Record<Rarity, number>;
    /** Full badge requirement, set once inventory adjustment runs so the UI can show have/required. */
    badgesRequired?: Record<Rarity, number>;
    forgeBadges: Record<Rarity, number>;
    forgeBadgesRequired?: Record<Rarity, number>;
    componentsRequired?: number;
    orbs: Record<Rarity, number>;
}

export type CharacterRaidGoalSelect =
    | ICharacterUpgradeRankGoal
    | ICharacterAscendGoal
    | ICharacterUnlockGoal
    | ICharacterUpgradeMow
    | ICharacterUpgradeAbilities;

export type TypedGoalSelect = CharacterRaidGoalSelect | IUpgradeMaterialGoal | IPreFarmMaterialForGoalsGoal;

/** Returns true for goals that have no associated unit (material-farming and pre-farm goals). */
export function isUnitlessMaterialGoal(
    goal: TypedGoalSelect
): goal is IUpgradeMaterialGoal | IPreFarmMaterialForGoalsGoal {
    return goal.type === PersonalGoalType.UpgradeMaterial || goal.type === PersonalGoalType.PreFarmMaterialForGoals;
}

/**
 * Personal goal payload for upgrading a character's abilities.
 *
 * This interface is the discriminated branch for PersonalGoalType.CharacterAbilities and is consumed by
 * the planner, goal persistence, and UI selection code to represent which ability slots are targeted
 * and how much progress has been applied.
 *
 * - type: Discriminator set to PersonalGoalType.CharacterAbilities (identifies this shape in unions).
 * - level: The current xp level of the unit.
 *
 * - xp: The current XP from `level` the unit already has. Once the unit advances another XP level, this resets to zero.
 *
 * - activeStart / activeEnd: Inclusive, 0-based indices of the active-ability slots selected by the goal.
 *   These define a contiguous range of active abilities to which the level/xp upgrade applies. When a single
 *   active slot is targeted start and end will be equal. Calling code enumerates indices in [activeStart, activeEnd]
 *   to identify affected abilities for cost calculation, validation and UI highlighting.
 *
 * - passiveStart / passiveEnd: Inclusive, 0-based indices of the passive-ability slots selected by the goal.
 *   Semantically equivalent to the active range fields but for passive abilities. Use [passiveStart, passiveEnd]
 *   to enumerate affected passive ability slots.
 *
 * Remarks:
 * - Consumers should treat the start/end pairs as an inclusive range and validate indices against the
 *   character's actual ability arrays before applying upgrades.
 * - The selection/UI layer is responsible for populating these numeric fields (they are not optional). If no
 *   abilities of a category are targeted the selection logic should represent that consistently (e.g. by
 *   setting start/end to an agreed sentinel or by ensuring the planner skips empty/invalid ranges).
 * - This shape is used by serialization, the planner's cost/progress calculations, and by UI components to
 *   present, edit and validate character-ability upgrade goals.
 */
export interface ICharacterUpgradeAbilities extends ICharacterRaidGoalSelectBase {
    type: PersonalGoalType.CharacterAbilities;

    level: number;
    xp: number;

    activeStart: number;
    activeEnd: number;

    passiveStart: number;
    passiveEnd: number;
}

/** Inventory/demand summary for an UpgradeMaterial goal, used to display stock status on the card. */
export interface IMaterialQuantityInfo {
    /** How many of this material are currently in inventory. */
    held: number;
    /** Total demanded by ALL upgrade-material goals for this material. */
    totalNeeded: number;
    /** The quantity demanded by this specific goal. */
    thisGoalQuantity: number;
    /**
     * (Goal-priority mode only) How many of this goal's quantity is covered by
     * the remaining inventory after all higher-priority goals have taken their share.
     */
    coveredByInventory?: number;
    isGoalPriority: boolean;
    /**
     * Only for craftable materials, which are never farmed directly: the farmable ingredients still
     * needed (net of crafted stock held), largest first.
     */
    ingredientsToFarm?: Array<{ id: string; label: string; count: number }>;
}

export interface IGoalEstimate {
    goalId: string;
    daysTotal: number;
    daysLeft: number;
    xpDaysLeft?: number;
    energyTotal: number;
    oTokensTotal: number;
    /** The goal's unit is locked, so the token count is an estimate for after it is unlocked. */
    unitLocked?: boolean;
    /** Its materials are covered by a pre-farm goal that still has work left, so it isn't done yet. */
    waitingOnPreFarm?: boolean;
    /** Some of its materials are covered by a pre-farm goal that still has work left; the rest it farms itself. */
    partlyCoveredByPreFarm?: boolean;
    xpBooksTotal: number;
    xpEstimate?: IXpEstimate;
    xpEstimateAbilities?: IXpEstimate;
    mowEstimate?: IMowMaterialsTotal;
    abilitiesEstimate?: ICharacterAbilitiesMaterialsTotal;
    orbsEstimate?: ICharacterAscendOrbsTotal;
    xpBooksApplied?: number;
    xpBooksRequired?: number;
    /** Total XP owed before held books were applied — `xpEstimate.xpLeft` keeps only the remainder. */
    xpRequiredTotal?: number;
    materialQuantityInfo?: IMaterialQuantityInfo;

    /** If the goal is already done and no further raiding/onslaught is required. */
    completed?: boolean;
    /** If the goal is currently blocked and cannot be completed (though you might be able to progress). */
    blocked?: boolean;

    /** Set if the goal is selected to be included in raiding. False otherwise. */
    included?: boolean;
}

export interface IEstimatedAscensionSettings {
    raidedLocations: IItemRaidLocation[];
    campaignsProgress: ICampaignsProgress;
    preferences: IDailyRaidsPreferences;
    filters?: ICampaignsFilters;
}

export interface IEstimatedShards {
    shardsRaids: IShardsRaid[];
    materials: ICharacterShardsEstimate[];
    energyTotal: number;
    raidsTotal: number;
    onslaughtTokens: number;
    daysTotal: number;
    energyPerDay: number;
}

export interface IShardMaterial {
    goalId: string;
    characterId: string;
    label: string;
    acquiredCount: number;
    requiredCount: number;
    acquiredMythicCount: number;
    requiredMythicCount: number;
    iconPath: string;
    relatedCharacters: string[];
    possibleLocations: ICampaignBattleComposed[];
    onslaughtShards: number;
    onslaughtMythicShards: number;
    campaignsUsage: CampaignsLocationsUsage;
}

export interface IShardsRaid extends ICharacterShardsEstimate {
    isCompleted: boolean;
    locations: Array<IItemRaidLocation>;
}

export interface ICharacterShardsEstimate extends IShardMaterial {
    availableLocations: ICampaignBattleComposed[];
    raidsLocations: ICampaignBattleComposed[];
    energyTotal: number;
    raidsTotal: number;
    daysTotal: number;
    onslaughtTokensTotal: number;
    isBlocked: boolean;
    energyPerDay: number;
}

export interface IEstimatedUpgrades {
    upgradesRaids: IUpgradesRaidsDay[];
    inProgressMaterials: ICharacterUpgradeEstimate[];
    blockedMaterials: ICharacterUpgradeEstimate[];
    finishedMaterials: ICharacterUpgradeEstimate[];
    characters: IUnitUpgrade[];
    byCharactersPriority: ICharacterUpgradeRankEstimate[];
    relatedUpgrades: string[];
    energyTotal: number;
    raidsTotal: number;
    daysTotal: number;
    freeEnergyDays: number;
}

export interface IUpgradesRaidsDay {
    raids: IUpgradeRaid[];
    energyTotal: number;
    raidsTotal: number;
    onslaughtTokens: number;
    /** Sum of HSE points earned this day; only populated when `customHseEventName` was set on the settings used to produce this day (see `postProcessRaidsForHse`). */
    hsePointsTotal?: number;
}

export interface IUpgradeRaid extends ICharacterUpgradeEstimate {
    raidLocations: IItemRaidLocation[];
    countByGoalId?: Record<string, number>;
}

export interface IItemRaidLocation extends ICampaignBattleComposed {
    raidsAlreadyPerformed: number;
    raidsToPerform: number;
    farmedItems: number;
    energySpent: number;
    isShardsLocation: boolean;
}

export interface IUnitUpgrade {
    goalId: string;
    unitId: string;
    label: string;
    upgradeMaterials: Record<string, number>;
    upgradeRanks: IUnitUpgradeRank[];
    upgradeShards: IUnitShards | undefined;
    baseUpgradesTotal: Record<string, number>;
    relatedUpgrades: string[];
}

interface ICharacterUpgradeRankEstimate {
    goalId: string;
    upgrades: ICharacterUpgradeEstimate[];
}

export interface ICombinedUpgrade extends IBaseUpgrade {
    countByGoalId: Record<string, number>;
    goalToUnit: Record<string, string>;
    requiredCount: number;
    relatedCharacters: string[];
    relatedGoals: string[];
}

export interface ICharacterUpgradeEstimate extends IBaseUpgrade {
    energyTotal: number;
    energyLeft: number;
    daysTotal: number;
    raidsTotal: number;

    acquiredCount: number;
    requiredCount: number;
    relatedCharacters: string[];
    relatedGoals: string[];
    /** unitId → total required count. Empty-string key aggregates all material-only goals. */
    countByUnitId?: Record<string, number>;

    isBlocked: boolean;
    isFinished: boolean;
}

export {
    type ICharacterAscendGoal,
    type ICharacterRaidGoalSelectBase,
    type ICharacterUpgradeMow,
    type ICharacterUnlockGoal,
    type ICharacterUpgradeRankGoal,
} from '@/fsd/4-entities/goal';
