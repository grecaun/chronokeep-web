import { useEffect, useSyncExternalStore } from 'react';
import { userService } from '../Auth/_services/user.service';
import { authenticationService } from '../Auth/_services/authentication.service';

// A Feature is a part of the site that needs something that might not be set up everywhere, such as
// remote on a test server. A feature whose check fails is hidden instead of showing errors or logging
// people out, and the browser remembers that so it isn't tried on every page.
export type Feature = 'remote';

// checks are what's tried to see if a feature works. They should only fail when the feature itself
// isn't working, not when the login has run out.
const checks: { [feature in Feature]: () => Promise<unknown> } = {
    // remote has to take the accounts API's login, so ask it for the account
    remote: () => userService.getAccountInfo('remote'),
};

// how long to wait before checking a feature again, a short time for a broken one so it comes back
// soon after it's fixed, and a long time for one that works
const RECHECK_BROKEN = 1000 * 60 * 60;
const RECHECK_WORKING = 1000 * 60 * 60 * 24;
const STORAGE_KEY = 'features';

interface FeatureStatus {
    working: boolean
    checked: number
}

const listeners = new Set<() => void>();
const pending = new Map<Feature, Promise<void>>();

function readStatus(): { [feature: string]: FeatureStatus } {
    let output: { [feature: string]: FeatureStatus } = {};
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored !== null) {
            output = JSON.parse(stored) as { [feature: string]: FeatureStatus };
        }
    } catch {
        // a bad value is the same as nothing being checked yet
    }
    return output;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    // other tabs can change it too
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

// featureWorking is false for a feature whose last check failed. One that hasn't been checked yet is
// taken to work, so pages don't wait on the check to show it.
export function featureWorking(feature: Feature): boolean {
    let output = true;
    const status = readStatus()[feature];
    if (status !== undefined && status.working === false) {
        output = false;
    }
    return output;
}

// markFeature remembers whether a feature works, such as when one of its pages fails to load.
export function markFeature(feature: Feature, working: boolean) {
    const status = readStatus();
    status[feature] = { working: working, checked: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(status));
    for (const listener of listeners) {
        listener();
    }
}

// checkFeature tries a feature again if it hasn't been checked lately.
export function checkFeature(feature: Feature): Promise<void> {
    const status = readStatus()[feature];
    if (status !== undefined) {
        const wait = status.working === true ? RECHECK_WORKING : RECHECK_BROKEN;
        if (Date.now() - status.checked < wait) {
            return Promise.resolve();
        }
    }
    let output = pending.get(feature);
    if (output === undefined) {
        output = checks[feature]().then(
            () => {
                markFeature(feature, true);
            },
            () => {
                // a failed check only counts while still logged in, otherwise it was the login that failed
                if (authenticationService.currentUserValue !== null) {
                    markFeature(feature, false);
                }
            }
        ).finally(() => {
            pending.delete(feature);
        });
        pending.set(feature, output);
    }
    return output;
}

// useFeature is whether a feature works, checking it in the background when it's due. check is false
// when the feature doesn't apply, such as for an account that can't use remote, so it isn't tried.
export function useFeature(feature: Feature, check: boolean): boolean {
    const working = useSyncExternalStore(subscribe, () => featureWorking(feature));
    useEffect(() => {
        if (check === true) {
            checkFeature(feature).catch(() => {});
        }
    }, [feature, check]);
    return working;
}
