// The December 2026 V2 survey. Each form gets its own dismissal key, so a new form shows again.
const homeQuestionnaireDismissedStorageKey =
    'home-questionnaire-dismissed:1FAIpQLSfQMS7DDvJIRBEFKdkQTXyVyknzKiSxPaErGj2MrJEwx_S3hQ';

export const homeQuestionnaireLink =
    'https://docs.google.com/forms/d/e/1FAIpQLSfQMS7DDvJIRBEFKdkQTXyVyknzKiSxPaErGj2MrJEwx_S3hQ/viewform';

// The form stops taking answers here, so the banner hides itself without a release.
export const homeQuestionnaireEndsAt = Date.parse('2026-12-06T23:59:00Z');

export function isHomeQuestionnaireVisible(now: number = Date.now()): boolean {
    if (now >= homeQuestionnaireEndsAt) return false;
    try {
        return localStorage.getItem(homeQuestionnaireDismissedStorageKey) !== 'true';
    } catch {
        return true;
    }
}

export function dismissHomeQuestionnaire(): void {
    try {
        localStorage.setItem(homeQuestionnaireDismissedStorageKey, 'true');
    } catch {
        // Storage can be blocked; the banner then hides for this visit only.
    }
}
