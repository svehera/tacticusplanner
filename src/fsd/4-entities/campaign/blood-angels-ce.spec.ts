import { describe, expect, it } from 'vitest';

import { campaignsByGroup, campaignEventsLocations } from './campaigns.constants';
import { CampaignsService } from './campaigns.service';
import { Campaign } from './enums';

describe('Blood Angels campaign event battle data', () => {
    const battles = Object.entries(CampaignsService.rawBattleData).filter(([key]) => key.startsWith('BA'));

    it('uses BA battle ids and Blood Angels campaign names', () => {
        expect(battles.length).toBeGreaterThan(0);
        const known = new Set<string>([Campaign.BAS, Campaign.BASC, Campaign.BAE, Campaign.BAEC]);
        for (const [, battle] of battles) expect(known.has(battle.campaign)).toBe(true);
    });

    it('has no leftover Astra Militarum event battles', () => {
        const stray = Object.keys(CampaignsService.rawBattleData).filter(
            key => key.startsWith('IGS') || key.startsWith('IGE')
        );
        expect(stray).toEqual([]);
    });

    it('is composed as Blood Angels event locations for daily raids', () => {
        const composed = Object.values(CampaignsService.campaignsComposed).filter(b => b.campaign === Campaign.BAS);
        expect(composed.length).toBeGreaterThan(0);
        expect(campaignEventsLocations).toContain(Campaign.BAS);
        expect(Object.values(campaignsByGroup).some(group => group.includes(Campaign.BAS))).toBe(true);
    });
});
