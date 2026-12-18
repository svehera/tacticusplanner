import { Button, TextField } from '@mui/material';
import { sum } from 'lodash';
import { useContext, useEffect, useMemo, useState } from 'react';

// eslint-disable-next-line import-x/no-internal-modules
import { StoreContext } from '@/reducers/store.provider';

import { Accordion, AccordionHeader, AccordionBody } from '@/fsd/5-shared/ui';

import { ILegendaryEvent } from '@/fsd/3-features/lre';

import { LeDailyDeliveryService } from './le-daily-delivery.service';
import { LeNextGoalProgress } from './le-next-goal-progress';
import { LeProgressOverviewMissions } from './le-progress-overview-missions';
import { useLreProgress } from './le-progress.hooks';
import { LeRoundOutcomeForecast } from './le-round-outcome-forecast';
import { LreTrackOverallProgress } from './le-track-overall-progress';
import { EventProgress, TokenEstimationService } from './token-estimation-service';

/**
 * UI Element to display the progress of missions and tracks in a legendary event.
 */
export const LeProgress = ({
    legendaryEvent,
    progress,
}: {
    legendaryEvent: ILegendaryEvent;
    progress: EventProgress;
}) => {
    const { leSelectedTeams, leSettings } = useContext(StoreContext);
    const { model, updateNotes, updateOccurrenceProgress, updateForecastConfig, createNewModel, updateDto } =
        useLreProgress(legendaryEvent);
    const [accordionExpanded, setAccordionExpanded] = useState<string | false>('tracks');
    const [notesDraft, setNotesDraft] = useState(model.notes);
    useEffect(() => {
        const handler = (event: BeforeUnloadEvent) => {
            if (!notesDraft || notesDraft === model.notes) return;
            event.preventDefault();
            event.returnValue = '';
            return '';
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [notesDraft, model.notes]);

    const teams = leSelectedTeams[legendaryEvent.id]?.teams ?? [];

    const handleAccordionToggle = (section: string) => (isExpanded: boolean) => {
        setAccordionExpanded(isExpanded ? section : false);
    };

    const tracksTotalProgress = model.tracksProgress
        .map(track =>
            Math.round(
                (sum(
                    track.battles
                        .flatMap(x => x.requirementsProgress)
                        .filter(x => x.completed)
                        .map(x => x.points)
                ) /
                    track.totalPoints) *
                    100
            )
        )
        .join('-');

    const tokenUses = useMemo(
        () => TokenEstimationService.computeAllTokenUsage(model.tracksProgress, teams),
        [model.tracksProgress, teams]
    );
    const tokenIncrements = useMemo(() => tokenUses.map(token => token.incrementalPoints), [tokenUses]);
    const tokenObjectives = useMemo(
        () => tokenUses.map(token => LeDailyDeliveryService.countObjectives(token.restrictionsCleared)),
        [tokenUses]
    );
    const initialObjectivesCleared = useMemo(
        () => LeDailyDeliveryService.countClearedObjectives(model.tracksProgress),
        [model.tracksProgress]
    );

    return (
        <div className="gap-2">
            <div className="w-full">
                <LeNextGoalProgress progress={progress} />
                <Accordion
                    expanded={accordionExpanded === 'missionAndNotes'}
                    onToggle={handleAccordionToggle('missionAndNotes')}>
                    <AccordionHeader>
                        <span>Notes & Missions</span>
                    </AccordionHeader>

                    <AccordionBody className="flex flex-wrap gap-5">
                        <div className="flex-box column start min-w-[450px] flex-1">
                            <div className="w-full">
                                <TextField
                                    className="mt-5"
                                    fullWidth
                                    id="outlined-textarea"
                                    label="Notes"
                                    placeholder="Notes"
                                    multiline
                                    value={notesDraft}
                                    helperText={notesDraft.length + '/10000'}
                                    onChange={event => {
                                        setNotesDraft(event.target.value.slice(0, 10_000));
                                    }}
                                />

                                {notesDraft !== model.notes && (
                                    <div className="mt-2 text-sm text-yellow-700">
                                        You have unsaved changes — they will be lost if you leave this page.
                                    </div>
                                )}

                                <div className="mt-3 w-full text-right">
                                    <Button
                                        size="small"
                                        aria-label="Sync with Tacticus"
                                        title="Sync with Tacticus"
                                        variant="contained"
                                        color="primary"
                                        onClick={() => updateNotes(notesDraft)}>
                                        Save
                                    </Button>
                                </div>
                            </div>

                            {model.syncedProgress === undefined &&
                                model.occurrenceProgress.map(occurrence => (
                                    <LeProgressOverviewMissions
                                        showP2P={leSettings.showP2POptions}
                                        key={occurrence.eventOccurrence}
                                        occurrence={occurrence}
                                        progressChange={updateOccurrenceProgress}
                                    />
                                ))}

                            <div className="flex-box wrap gap-x-[50px]">
                                <div className="flex-box column start min-w-[450px] flex-1">
                                    <h4>Free missions</h4>
                                    {model.regularMissions.map((mission, index) => (
                                        <span key={index}>
                                            {index + 1}. {mission}
                                        </span>
                                    ))}
                                </div>

                                {leSettings.showP2POptions && (
                                    <div className="flex-box column start min-w-[450px] flex-1">
                                        <h4>Premium missions</h4>
                                        {model.premiumMissions.map((mission, index) => (
                                            <span key={index}>
                                                {index + 1}. {mission}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </AccordionBody>
                </Accordion>

                <Accordion
                    expanded={accordionExpanded === 'roundForecast'}
                    onToggle={handleAccordionToggle('roundForecast')}>
                    <AccordionHeader>
                        <span>Round Forecast</span>
                    </AccordionHeader>

                    <AccordionBody>
                        <div className="mb-3 rounded border border-(--border) bg-(--soft) px-3 py-2 text-xs text-(--soft-fg)">
                            Brought to you by cpunerd (Kharnage) (DUG-38-VAT) and BennTheHuman (WOW-90-OFT).
                        </div>
                        <LeRoundOutcomeForecast
                            legendaryEvent={legendaryEvent}
                            model={model}
                            progress={progress}
                            tokenIncrements={tokenIncrements}
                            tokenObjectives={tokenObjectives}
                            initialObjectivesCleared={initialObjectivesCleared}
                            onConfigChange={updateForecastConfig}
                        />
                    </AccordionBody>
                </Accordion>

                <Accordion expanded={accordionExpanded === 'tracks'} onToggle={handleAccordionToggle('tracks')}>
                    <AccordionHeader>
                        <span>
                            Tracks Progress <span className="font-bold">({tracksTotalProgress})</span>
                        </span>
                    </AccordionHeader>

                    <AccordionBody className="flex flex-wrap items-start">
                        {model.tracksProgress.map(track => (
                            <LreTrackOverallProgress
                                key={track.trackId}
                                track={track}
                                legendaryEventId={legendaryEvent.id}
                                teams={teams}
                                createNewModel={createNewModel}
                                updateDto={updateDto}
                                model={model}
                            />
                        ))}
                    </AccordionBody>
                </Accordion>
            </div>
            <div className="h-[5px] w-full"></div>
        </div>
    );
};
