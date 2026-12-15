/* eslint-disable import-x/no-internal-modules */
import { FactionId, Rarity } from '@/fsd/5-shared/model';
import { abilityIcons } from '@/fsd/5-shared/ui/ability-icons';

import { AbilityText } from '@/fsd/3-features/character-details/ability-text-renderer';
import { AbilityVariablesChart } from '@/fsd/3-features/character-details/ability-variables-chart';

import { relicGrantedAbilityIcons } from './relic-granted-abilities';
import { AbilityEntry } from './unit-details-page.data';

interface Props {
    ability: AbilityEntry;
    level: number;
    rarity: Rarity;
    unitName: string;
    factionId: FactionId;
}

export const RelicGrantedAbility = ({ ability, level, rarity, unitName, factionId }: Props) => {
    const icon = relicGrantedAbilityIcons[ability.id] ?? abilityIcons[ability.id]?.file;
    const hasChart = Object.keys(ability.variables).length > 0;

    return (
        <div className="border-t border-(--ability-panel-divider) px-4 py-2">
            <div className="flex items-center gap-2">
                {icon && <img src={icon} alt="" className="h-10 w-10 object-contain" />}
                <span className="text-sm font-semibold text-(--fg)">{ability.text.name}</span>
            </div>
            <AbilityText
                text={ability.text.currentLevelDescription}
                level={level}
                variables={ability.variables}
                constants={ability.constants ?? {}}
                scaledVariableNames={[]}
                rarity={rarity}
                unitName={unitName}
                factionId={factionId}
            />
            {hasChart ? (
                <AbilityVariablesChart
                    variables={ability.variables}
                    scaledVariableNames={[]}
                    rarity={rarity}
                    currentLevel={level}
                />
            ) : (
                <span className="text-xs text-(--soft-fg)">Same at every relic level.</span>
            )}
        </div>
    );
};
