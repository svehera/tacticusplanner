import { FactionId } from '@/fsd/5-shared/model';

import { getFactionImageUrl } from './faction-images';

export const FactionImage = ({ faction }: { faction: FactionId }) => {
    const imageUrl = getFactionImageUrl(faction);

    return (
        <img
            loading={'lazy'}
            className="pointer-events-none [content-visibility:auto]"
            src={imageUrl}
            width={25}
            alt={faction}
        />
    );
};
