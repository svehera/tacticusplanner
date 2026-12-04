import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { V2BetaBanner } from './v2-beta-banner-card';

vi.mock('@/fsd/5-shared/monitoring', () => ({ trackEvent: vi.fn() }));

// The dialog measures its header and footer and checks the screen width; jsdom has neither API.
vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
}));
vi.stubGlobal(
    'ResizeObserver',
    class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
);

describe('V2BetaBanner', () => {
    afterEach(() => {
        vi.mocked(localStorage.getItem).mockReset();
        vi.mocked(localStorage.setItem).mockReset();
    });

    it('explains V2 in a dialog before sending the player there', () => {
        render(<V2BetaBanner />);

        fireEvent.click(screen.getByTestId('v2-beta-banner-try'));

        expect(screen.getByRole('heading', { name: 'Meet Tacticus Planner V2' })).toBeInTheDocument();
        expect(screen.getByText(/needs its own sign-in/)).toBeInTheDocument();
        expect(screen.getByText(/choose Import from V1/)).toBeInTheDocument();
        const open = screen.getByTestId('meet-v2-open');
        expect(open).toHaveAttribute('href', 'https://new.tacticusplanner.app');
        expect(open).toHaveAttribute('target', '_blank');
        expect(localStorage.setItem).not.toHaveBeenCalled();
    });

    it('snoozes the banner once the player opens V2 from the dialog', () => {
        render(<V2BetaBanner />);
        fireEvent.click(screen.getByTestId('v2-beta-banner-try'));

        fireEvent.click(screen.getByTestId('meet-v2-open'));

        expect(localStorage.setItem).toHaveBeenCalledWith('home-v2-beta-banner-dismissed', expect.any(String));
    });
});
