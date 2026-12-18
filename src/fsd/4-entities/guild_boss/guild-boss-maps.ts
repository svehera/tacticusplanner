const mapUrls = import.meta.glob<string>('../../../assets/images/snowprint_assets/guild_boss_maps/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
});

const urlByBoardId = new Map(
    Object.entries(mapUrls).map(([filePath, url]) => [
        filePath
            .split('/')
            .pop()!
            .replace(/\.png$/, ''),
        url,
    ])
);

/** @returns the URL of the top-down art for a guild boss board (`boardId` as used by encounters), if we have it. */
export const getGuildBossMapUrl = (boardId: string): string | undefined => urlByBoardId.get(boardId);
