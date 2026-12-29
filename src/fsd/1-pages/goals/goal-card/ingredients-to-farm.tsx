import React from 'react';

import { IMaterialQuantityInfo } from '@/fsd/3-features/goals';

interface Props {
    ingredients: NonNullable<IMaterialQuantityInfo['ingredientsToFarm']>;
}

/** For craftable materials: the farmable ingredients still needed, since the material itself can't be farmed. */
export const IngredientsToFarm: React.FC<Props> = ({ ingredients }) => {
    if (ingredients.length === 0) {
        return <div className="text-xs text-(--soft-fg)">Nothing left to farm for this material.</div>;
    }
    return (
        <div className="flex flex-col gap-0.5 text-xs text-(--soft-fg)">
            <span className="font-medium">Farm these ingredients:</span>
            <span className="text-(--fg)">{ingredients.map(item => `${item.count}× ${item.label}`).join(', ')}</span>
        </div>
    );
};
