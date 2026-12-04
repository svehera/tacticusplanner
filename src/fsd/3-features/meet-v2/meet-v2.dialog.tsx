import React from 'react';

import { trackEvent } from '@/fsd/5-shared/monitoring';
import { Button } from '@/fsd/5-shared/ui/button';
import { LinkButton } from '@/fsd/5-shared/ui/link';
import { Modal } from '@/fsd/5-shared/ui/modal';

import { dismissV2BetaBanner, v2BetaLink, v2MissingFeaturesLink } from './meet-v2';

interface Props {
    isOpen: boolean;
    onClose: () => void;
}

const trackV2LinkClick = (destinationType: string) => {
    trackEvent('external_link_click', {
        feature: 'navigation',
        action: 'open',
        destination_type: destinationType,
    });
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="flex flex-col gap-1">
        <h3 className="m-0 text-base font-semibold text-(--fg)">{title}</h3>
        <div className="flex flex-col gap-1 text-sm text-(--soft-fg)">{children}</div>
    </section>
);

/** What V2 is, how its account and the V1 import work, and that V1 stays, before the player leaves for V2. */
export const MeetV2Dialog: React.FC<Props> = ({ isOpen, onClose }) => {
    const openV2 = () => {
        trackV2LinkClick('v2');
        dismissV2BetaBanner();
        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={value => {
                if (!value) onClose();
            }}>
            <Modal.Content size="xl" aria-label="Meet Tacticus Planner V2">
                <Modal.Header>
                    <Modal.Title>Meet Tacticus Planner V2</Modal.Title>
                </Modal.Header>
                <Modal.Body className="gap-4 pb-2" data-testid="meet-v2-dialog">
                    <Section title="What it is">
                        <p className="m-0">
                            The rebuilt planner from the same team, in public beta. It covers about 70% of V1&apos;s
                            features today, plus things V1 never had: a daily plan across raids, events and upgrades,
                            projects that show which goals will be ready for a Legendary Event, Incursion planning and
                            Legendary Event clear estimates.
                        </p>
                    </Section>
                    <Section title="Your account">
                        <p className="m-0">
                            V2 is a separate app, so it needs its own sign-in: Google, or an email and a password. No
                            Microsoft account needed, and the planner doesn&apos;t store your email.
                        </p>
                    </Section>
                    <Section title="Your data">
                        <p className="m-0">
                            During setup, choose Import from V1 and sign in with your V1 username and password.
                            They&apos;re used once and never saved. It brings over:
                        </p>
                        <ul className="m-0 list-disc pl-5">
                            <li>your Tacticus API key, user ID and guild key</li>
                            <li>goals, and your teams for every mode, Guild War included</li>
                            <li>Legendary Event teams, notes and run plans</li>
                            <li>Onslaught and campaign event progress, and roster snapshots</li>
                        </ul>
                        <p className="m-0">
                            Your roster and Legendary Event battle progress sync from the game with your API key. Not
                            imported yet: War Offense deployed units and War Defense slot picks.
                        </p>
                    </Section>
                    <Section title="V1 stays">
                        <p className="m-0">
                            V1 stays up during the beta and nothing in it changes. Use both as long as you like.
                        </p>
                    </Section>
                </Modal.Body>
                <Modal.Footer>
                    <Button intent="secondary" appearance="plain" onPress={onClose}>
                        Not now
                    </Button>
                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                        <LinkButton
                            intent="secondary"
                            appearance="outline"
                            href={v2MissingFeaturesLink}
                            target="_blank"
                            rel="noreferrer"
                            onPress={() => trackV2LinkClick('v2_missing_features')}>
                            What&apos;s still missing
                        </LinkButton>
                        <LinkButton
                            intent="primary"
                            href={v2BetaLink}
                            target="_blank"
                            rel="noreferrer"
                            data-testid="meet-v2-open"
                            onPress={openV2}>
                            Open V2
                        </LinkButton>
                    </div>
                </Modal.Footer>
            </Modal.Content>
        </Modal>
    );
};
