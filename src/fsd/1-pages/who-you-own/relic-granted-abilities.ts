/* eslint-disable import-x/no-internal-modules */
import bannerIcon from '@/assets/images/snowprint_assets/abilities/ui_icon_ability2_BannerOfTheEmperorVictorious.png';
import columnIcon from '@/assets/images/snowprint_assets/abilities/ui_icon_ability2_ColumnFromTheMajorAltar.png';
import waterIcon from '@/assets/images/snowprint_assets/abilities/ui_icon_ability2_WaterFromTheStoupOfElucidation.png';

/** Icons for abilities that only a relic grants; the generated `ability-icons.ts` doesn't cover them. */
export const relicGrantedAbilityIcons: Record<string, string> = {
    BannerOfTheEmperorVictorious: bannerIcon,
    ColumnFromTheMajorAltar: columnIcon,
    WaterFromTheStoupOfElucidation: waterIcon,
};

interface LinkedAbility {
    text: { currentLevelDescription: string };
    variables: Record<string, unknown>;
}

/**
 * The abilities a relic grants: those its description links to as `tooltip:Keywords/{abilityId}`.
 * Links that aren't abilities (plain keywords) are ignored.
 */
export function getRelicGrantedAbilities<T extends LinkedAbility>(
    relicAbility: LinkedAbility,
    abilities: ReadonlyMap<string, T>
): T[] {
    const links = relicAbility.text.currentLevelDescription.matchAll(/tooltip:Keywords\/(\w+)/g);
    const ids = new Set(Array.from(links, match => match[1]));
    return [...ids].flatMap(id => abilities.get(id) ?? []);
}

/** `variables` minus the ones a granted ability already charts on its own. */
export function omitGrantedVariables<V>(variables: Record<string, V>, granted: LinkedAbility[]): Record<string, V> {
    return Object.fromEntries(
        Object.entries(variables).filter(([name]) => !granted.some(ability => name in ability.variables))
    );
}
