import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { getImageUrl } from '@/fsd/5-shared/ui';

import {
    getGuildBossBoard,
    getGuildBossMapUrl,
    getUnitDisplayName,
    getUnitSetId,
    layoutGuildBossBoard,
    resolveNpcUnitPortraitPath,
    resolvePrimePortraitPath,
} from '@/fsd/4-entities/guild_boss';
import type { IMapPoint } from '@/fsd/4-entities/guild_boss';

interface BossMapProps {
    title: string;
    boardId: string;
    /** Raw enemy ids in listed order; the Nth starts on the board's Nth enemy spawn point. */
    enemyIds: string[];
    /** Round portrait of the unit that starts on the boss platform. */
    bossPortraitUrl?: string;
    bossName?: string;
    /** True when the unit on the platform is a prime rather than the boss, which is drawn at half size. */
    isPrime?: boolean;
    /** The game data lists no enemies for this map: draw none (and no prime) rather than guess. */
    noEnemyData?: boolean;
    /** Label (e.g. "Season 116 (Current)") when this is a map played in the selected season: highlights it. */
    playedLabel?: string;
}

const MINION_SCALE = 0.425;
const BOSS_SCALE = 1.36;
const PRIME_SCALE = BOSS_SCALE / 2;

const getEnemyPortraitUrl = (rawEnemyId: string): string | undefined => {
    const unitSetId = getUnitSetId(rawEnemyId);
    const path = resolveNpcUnitPortraitPath(unitSetId) ?? resolvePrimePortraitPath(unitSetId);
    return path ? getImageUrl(path) : undefined;
};

const Token = ({
    point,
    sizePct,
    url,
    label,
    className = '',
}: {
    point: IMapPoint;
    sizePct: number;
    url?: string;
    label: string;
    className?: string;
}) => (
    <div
        title={label}
        className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-white bg-black/60 shadow-md ${className}`}
        style={{ left: `${point.x}%`, top: `${point.y}%`, width: `${sizePct}%`, aspectRatio: '1' }}>
        {url ? (
            <img src={url} alt={label} className="h-full w-full object-cover" />
        ) : (
            <span className="flex h-full w-full items-center justify-center text-[10px] text-white">?</span>
        )}
    </div>
);

/** The map art with the boss and enemy portraits on their start tiles; sized by its container. */
function MapCanvas({
    title,
    boardId,
    mapUrl,
    enemyIds,
    bossPortraitUrl,
    bossName,
    isPrime,
    noEnemyData,
}: BossMapProps & { mapUrl: string }) {
    const board = getGuildBossBoard(boardId);
    if (!board) return;
    const layout = layoutGuildBossBoard(board, enemyIds.length);

    const bossScale = layout.bossTileCount === 1 ? MINION_SCALE : isPrime ? PRIME_SCALE : BOSS_SCALE;

    return (
        <div className="relative w-full">
            <img src={mapUrl} alt={`${title} map`} loading="lazy" className="block w-full" />
            <div className="pointer-events-none absolute inset-0">
                {layout.bossStart && !(noEnemyData && isPrime) && (
                    <Token
                        point={layout.bossStart}
                        sizePct={layout.tileWidthPct * bossScale}
                        url={bossPortraitUrl}
                        label={bossName ?? 'Boss'}
                        className="border-red-500"
                    />
                )}
                {(noEnemyData ? [] : enemyIds).map((rawId, index) => {
                    const point = layout.enemies[index];
                    if (!point) return;
                    return (
                        <Token
                            key={`${rawId}-${index}`}
                            point={point}
                            sizePct={layout.tileWidthPct * MINION_SCALE}
                            url={getEnemyPortraitUrl(rawId)}
                            label={getUnitDisplayName(getUnitSetId(rawId))}
                        />
                    );
                })}
            </div>
        </div>
    );
}

/** Full-screen view of a map; closes on Escape, a click anywhere, or the close button. */
function MapModal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [onClose]);

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed inset-0 z-[200] flex cursor-zoom-out flex-col items-center justify-center bg-black/90 p-4"
            onClick={onClose}>
            <button
                type="button"
                aria-label="Close map"
                onClick={onClose}
                className="absolute top-3 right-4 z-10 rounded-full bg-black/60 px-3 py-1 text-xl text-white hover:bg-black/80">
                ✕
            </button>
            <div className="mb-2 text-sm font-semibold text-white">{title}</div>
            <div className="w-[min(100%,calc(100vh-4.5rem))]">{children}</div>
        </div>,
        document.body
    );
}

export function BossMap(props: BossMapProps) {
    const { title, boardId, enemyIds } = props;
    const [open, setOpen] = useState(false);
    const board = getGuildBossBoard(boardId);
    const mapUrl = getGuildBossMapUrl(boardId);
    if (!board || !mapUrl) return;

    const layout = layoutGuildBossBoard(board, enemyIds.length);
    const unplaced = (props.noEnemyData ? [] : enemyIds).filter((_, index) => !layout.enemies[index]);

    return (
        <div
            className={`flex flex-col gap-2 rounded-lg p-2 ${props.playedLabel ? 'bg-(--primary)/10 ring-2 ring-(--primary)' : ''}`}>
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-(--fg)">
                <span>
                    {title} <span className="font-normal text-(--fg-muted)">({boardId})</span>
                </span>
                {props.playedLabel && (
                    <span className="rounded-full bg-(--primary) px-2 py-0.5 text-xs font-semibold text-(--primary-fg)">
                        {props.playedLabel}
                    </span>
                )}
            </h3>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={`Enlarge ${title} map`}
                className="w-full max-w-[520px] cursor-zoom-in overflow-hidden rounded-md border border-(--border)">
                <MapCanvas {...props} mapUrl={mapUrl} />
            </button>
            {props.noEnemyData && <p className="text-xs font-semibold text-red-500">No minion data for this map.</p>}
            {unplaced.length > 0 && (
                <p className="text-xs text-(--fg-muted)">
                    No start tile for: {unplaced.map(id => getUnitDisplayName(getUnitSetId(id))).join(', ')}
                </p>
            )}
            {open && (
                <MapModal title={`${title} (${boardId})`} onClose={() => setOpen(false)}>
                    <MapCanvas {...props} mapUrl={mapUrl} />
                </MapModal>
            )}
        </div>
    );
}
