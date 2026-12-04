import { useCallback, useEffect, useRef, useState } from "react";
import { CheckinPageState } from "../Interfaces/states";
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus, GetCheckinParticipantsResponse } from "../Interfaces/responses";
import { Participant } from "../Interfaces/types";
import { Params } from "react-router-dom";

// how often to ask for changes made by anyone else checking people in
export const CHECKIN_POLL_INTERVAL = 5000;

export function sortParticipants(parts: Participant[]): Participant[] {
    return parts.sort((a: Participant, b: Participant) => {
        if (a.last !== b.last) {
            return ('' + a.last).localeCompare(b.last)
        }
        return ('' + a.first).localeCompare(b.first)
    })
}

/**
 * Replaces any participants with the same id with the changed versions and adds the new ones.
 * @param existing the participants we already have
 * @param changed the participants that were added or updated
 * @returns a new sorted list, existing is left alone
 */
export function mergeParticipants(existing: Participant[], changed: Participant[]): Participant[] {
    const byId = new Map<string, Participant>();
    for (const part of existing) {
        byId.set(part.id, part);
    }
    for (const part of changed) {
        const old = byId.get(part.id);
        // don't let an older copy replace a newer one
        if (old === undefined || (old.updated_at ?? 0) <= (part.updated_at ?? 0)) {
            byId.set(part.id, part);
        }
    }
    return sortParticipants(Array.from(byId.values()));
}

/**
 * Finds the newest updated_at value so we only have to ask for what changed after it.
 */
function newestUpdate(parts: Participant[], current: number): number {
    let output = current;
    for (const part of parts) {
        if (part.updated_at !== undefined && part.updated_at > output) {
            output = part.updated_at;
        }
    }
    return output;
}

export function CheckinLoader(params: Params<string>, page: string): {
        state: CheckinPageState,
        setState: React.Dispatch<React.SetStateAction<CheckinPageState>>,
        applyUpdates: (parts: Participant[]) => void,
        lastUpdate: () => number
    } {
    const [state, setState] = useState<CheckinPageState>({
        page: page,
        participants: [],
        status: 0,
        loading: true,
        error: false,
        message: null,
        event: null,
        year: null,
        search: "",
    });
    // newest updated_at value we've seen, uses server time so the local clock doesn't matter
    const latest = useRef(0);

    const applyUpdates = useCallback((parts: Participant[]) => {
        if (parts.length < 1) {
            return;
        }
        latest.current = newestUpdate(parts, latest.current);
        setState(prev => ({ ...prev, participants: mergeParticipants(prev.participants, parts) }));
    }, []);
    const lastUpdate = useCallback(() => latest.current, []);

    useEffect(() => {
        let cancelled = false;
        let poll: ReturnType<typeof setInterval> | null = null;
        let polling = false;
        latest.current = 0;
        setState(prev => ({ ...prev, loading: true, error: false, message: null }));
        const fetchCheckin = async () => {
            const update: Partial<CheckinPageState> = {};
            await userService.getParticipants(params.slug!, params.year!).then(
                data => {
                    if (Object.prototype.hasOwnProperty.call(data.data, 'participants')) {
                        const dta = data.data as GetCheckinParticipantsResponse
                        update.participants = sortParticipants(dta.participants);
                        update.event = dta.event
                        update.year = dta.year
                        latest.current = newestUpdate(dta.participants, 0);
                    } else {
                        const err = data.data as ErrorResponse
                        update.error = true;
                        update.message = err.message;
                    }
                    update.status = data.status;
                    update.loading = false;
                },
                error => {
                    if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                        const err = error as ErrorWithStatus
                        update.message = err.message;
                        update.status = err.status;
                    }
                    update.error = true;
                }
            );
            if (!cancelled) {
                setState(prev => ({ ...prev, ...update }));
            }
            return update.error !== true;
        };
        // ask for anything someone else changed since the last time we looked
        const fetchChanges = async () => {
            if (polling === true || document.visibilityState === 'hidden') {
                return;
            }
            polling = true;
            await userService.getParticipants(params.slug!, params.year!, latest.current).then(
                data => {
                    if (!cancelled && Object.prototype.hasOwnProperty.call(data.data, 'participants')) {
                        const dta = data.data as GetCheckinParticipantsResponse
                        applyUpdates(dta.participants);
                    }
                },
                error => {
                    // a failed check just waits for the next one, unless we're no longer logged in
                    if (!cancelled && Object.prototype.hasOwnProperty.call(error, 'status')) {
                        const err = error as ErrorWithStatus
                        if ([401, 403].indexOf(err.status) !== -1) {
                            setState(prev => ({ ...prev, error: true, status: err.status, message: err.message }));
                        }
                    }
                }
            );
            polling = false;
        };
        // catch up right away when someone comes back to the tab
        const visibilityChanged = () => {
            if (document.visibilityState === 'visible') {
                fetchChanges().catch(() => {});
            }
        };
        fetchCheckin().then(ok => {
            if (ok === true && !cancelled) {
                poll = setInterval(() => { fetchChanges().catch(() => {}); }, CHECKIN_POLL_INTERVAL);
                document.addEventListener('visibilitychange', visibilityChanged);
            }
        }).catch(() => {});
        return () => {
            cancelled = true;
            if (poll !== null) {
                clearInterval(poll);
            }
            document.removeEventListener('visibilitychange', visibilityChanged);
        };
    }, [params.slug, params.year, applyUpdates]);
    return { state, setState, applyUpdates, lastUpdate };
}
