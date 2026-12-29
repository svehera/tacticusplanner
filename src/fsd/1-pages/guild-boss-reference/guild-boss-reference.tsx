import { useSearchParams } from 'react-router-dom';

import { CURRENT_GUILD_BOSS_SEASON, getSeasonConfig, getSortedTiers } from '@/fsd/4-entities/guild_boss';

import { SeasonSelector, TierRow } from '@/fsd/3-features/guild-boss-reference';

export function GuildBossReference() {
    const [searchParams, setSearchParameters] = useSearchParams();
    const seasonId = searchParams.get('season') ?? CURRENT_GUILD_BOSS_SEASON.configId;
    const isCurrent = seasonId === CURRENT_GUILD_BOSS_SEASON.configId;

    const config = getSeasonConfig(seasonId);

    function handleSeasonChange(id: string) {
        setSearchParameters({ season: id });
    }

    return (
        <div className="flex flex-col gap-6 p-6">
            <div className="flex items-center gap-4">
                <h1 className="text-2xl font-bold text-(--fg)">Guild Raid Season</h1>
                <SeasonSelector value={seasonId} onChange={handleSeasonChange} />
                {isCurrent ? (
                    <span className="rounded-full bg-(--primary) px-3 py-1 text-xs font-semibold text-(--primary-fg)">
                        Current: guild raid season {CURRENT_GUILD_BOSS_SEASON.gameSeason}
                    </span>
                ) : (
                    <button
                        type="button"
                        onClick={() => handleSeasonChange(CURRENT_GUILD_BOSS_SEASON.configId)}
                        className="rounded border border-(--border) px-3 py-1 text-sm text-(--fg) hover:bg-(--overlay)">
                        Back to current season
                    </button>
                )}
            </div>
            {config ? (
                <div className="flex flex-col gap-6">
                    {getSortedTiers(config).map(tierData => (
                        <TierRow key={tierData.tier} tier={tierData.tier} sets={tierData.sets} seasonId={seasonId} />
                    ))}
                </div>
            ) : (
                <p className="text-(--fg-muted)">Season config not found.</p>
            )}
        </div>
    );
}
