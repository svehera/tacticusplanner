import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dismissV2BetaBanner } from '@/fsd/3-features/meet-v2';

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

    it('hides at once when V2 is opened from another entry point', () => {
        render(<V2BetaBanner />);
        expect(screen.getByTestId('v2-beta-banner')).toBeInTheDocument();

        vi.mocked(localStorage.getItem).mockReturnValue(String(Date.now()));
        act(() => dismissV2BetaBanner());

        expect(screen.queryByTestId('v2-beta-banner')).not.toBeInTheDocument();
    });

    it('stays hidden for the visit when storage refuses the dismissal', () => {
        vi.mocked(localStorage.setItem).mockImplementation(() => {
            throw new Error('blocked');
        });
        render(<V2BetaBanner />);

        fireEvent.click(screen.getByTestId('v2-beta-banner-later'));

        expect(screen.queryByTestId('v2-beta-banner')).not.toBeInTheDocument();
    });
});
