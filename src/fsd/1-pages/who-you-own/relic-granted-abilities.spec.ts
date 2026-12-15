import { describe, expect, it } from 'vitest';

import { getRelicGrantedAbilities, omitGrantedVariables } from './relic-granted-abilities';
import { abilityById } from './unit-details-page.data';

const templeRelics = abilityById.get('TempleRelics')!;

describe('relic granted abilities', () => {
    it('finds all three abilities granted by Temple Relics', () => {
        expect(getRelicGrantedAbilities(templeRelics, abilityById).map(ability => ability.id)).toEqual([
            'BannerOfTheEmperorVictorious',
            'WaterFromTheStoupOfElucidation',
            'ColumnFromTheMajorAltar',
        ]);
    });

    it('drops variables that a granted ability charts itself', () => {
        const granted = getRelicGrantedAbilities(templeRelics, abilityById);
        expect(omitGrantedVariables({ dmgReduction: [1], critDamageBonus: [2] }, granted)).toEqual({
            critDamageBonus: [2],
        });
    });
});
