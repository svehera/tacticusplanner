import { afterEach, describe, expect, it, vi } from 'vitest';

import { dismissHomeQuestionnaire, homeQuestionnaireEndsAt, isHomeQuestionnaireVisible } from './questionnaire-banner';

const storageKey = 'home-questionnaire-dismissed:1FAIpQLSfQMS7DDvJIRBEFKdkQTXyVyknzKiSxPaErGj2MrJEwx_S3hQ';

describe('home questionnaire banner', () => {
    afterEach(() => {
        vi.mocked(localStorage.getItem).mockReset();
        vi.mocked(localStorage.setItem).mockReset();
    });

    it('closes at 2026-12-06 23:59 UTC', () => {
        expect(homeQuestionnaireEndsAt).toBe(Date.UTC(2026, 11, 6, 23, 59));
    });

    it('shows until the survey closes, then hides', () => {
        expect(isHomeQuestionnaireVisible(homeQuestionnaireEndsAt - 1)).toBe(true);
        expect(isHomeQuestionnaireVisible(homeQuestionnaireEndsAt)).toBe(false);
    });

    it('stores the dismissal', () => {
        dismissHomeQuestionnaire();
        expect(localStorage.setItem).toHaveBeenCalledWith(storageKey, 'true');
    });

    it('stays hidden after a dismissal', () => {
        vi.mocked(localStorage.getItem).mockReturnValue('true');
        expect(isHomeQuestionnaireVisible(homeQuestionnaireEndsAt - 1)).toBe(false);
    });
});
