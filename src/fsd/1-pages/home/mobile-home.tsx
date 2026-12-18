import { Tooltip } from '@mui/material';
import IconButton from '@mui/material/IconButton';
import { Rocket } from 'lucide-react';
import { useContext, useState } from 'react';
import { isMobile } from 'react-device-detect';
import { Link, useNavigate } from 'react-router-dom';

// TODO refactor for FSD
// eslint-disable-next-line import-x/no-internal-modules
import { DispatchContext, StoreContext } from '@/reducers/store.provider';
// eslint-disable-next-line import-x/no-internal-modules
import { UserMenu } from '@/shared-components/user-menu/user-menu';
// eslint-disable-next-line import-x/no-internal-modules
import { menuItemById } from 'src/models/menu-items';

import { discordInvitationLink, bmcLink } from '@/fsd/5-shared/ui';
import { DiscordIcon, BmcIcon } from '@/fsd/5-shared/ui/icons';
import { SyncButton } from '@/fsd/5-shared/ui/sync-button';

import { MeetV2Dialog } from '@/fsd/3-features/meet-v2';
import { ThemeSwitch } from '@/fsd/3-features/theme-switch';
import { WhatsNewDialog } from 'src/fsd/3-features/whats-new';

import { AddToHomeScreen } from './add-to-home-screen';
import { DesktopHome } from './desktop-home';
import { usePwaInstall } from './use-pwa-install';

export const MobileHome = () => {
    const dispatch = useContext(DispatchContext);
    const { seenAppVersion } = useContext(StoreContext);
    const navigate = useNavigate();
    const { deviceLink, isInstalled } = usePwaInstall();

    const [showPwaInstall, setShowPwaInstall] = useState(isMobile);
    const [showWhatsNew, setShowWhatsNew] = useState(false);
    const [showMeetV2, setShowMeetV2] = useState(false);

    const handleWhatsNewClose = () => {
        const currentAppVersion = localStorage.getItem('appVersion') ?? undefined;
        if (seenAppVersion !== currentAppVersion) {
            dispatch.seenAppVersion(currentAppVersion);
        }
    };

    return (
        <div>
            <div className="flex items-center justify-between px-4 py-2">
                <div className="flex items-center gap-1">
                    <ThemeSwitch />
                    <IconButton color="inherit" onClick={() => navigate('/mobile/faq')}>
                        <Tooltip title="Frequently Asked Questions">{menuItemById.faq.icon}</Tooltip>
                    </IconButton>
                    <Tooltip title="Sync">
                        <SyncButton showText={false} iconButton={true} />
                    </Tooltip>

                    <Tooltip title="Tacticus Planner V2 is in public beta. See how to move over.">
                        <IconButton
                            color="inherit"
                            aria-label="Try V2"
                            data-testid="mobile-home-try-v2"
                            onClick={() => setShowMeetV2(true)}>
                            <Rocket size={22} />
                        </IconButton>
                    </Tooltip>

                    <Tooltip title="Join Tacticus Planner community on Discord">
                        <IconButton component={Link} to={discordInvitationLink} target={'_blank'}>
                            <DiscordIcon />
                        </IconButton>
                    </Tooltip>

                    <Tooltip title="Buy me a trooper">
                        <IconButton color="inherit" component={Link} to={bmcLink} target={'_blank'}>
                            <BmcIcon />
                        </IconButton>
                    </Tooltip>
                </div>
                <UserMenu />
            </div>

            {!isInstalled && showPwaInstall && (
                <AddToHomeScreen link={deviceLink} dismiss={() => setShowPwaInstall(false)} />
            )}
            <DesktopHome />

            <WhatsNewDialog
                isOpen={showWhatsNew}
                onClose={() => {
                    handleWhatsNewClose();
                    setShowWhatsNew(false);
                }}
                onMeetV2={() => {
                    handleWhatsNewClose();
                    setShowWhatsNew(false);
                    setShowMeetV2(true);
                }}
            />
            <MeetV2Dialog isOpen={showMeetV2} onClose={() => setShowMeetV2(false)} />
        </div>
    );
};
