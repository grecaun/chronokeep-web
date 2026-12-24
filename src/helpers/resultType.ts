// Result types the desktop app sends. 3 and 30 are a DNF, 31 a DNS.
export const RESULT_TYPE_NOT_RANKED = 15;

/**
 * Whether a result is from a distance that doesn't hand out places.
 */
export function isNotRanked(res: { type: number }): boolean {
    return res.type === RESULT_TYPE_NOT_RANKED;
}

/**
 * Whether a result is the DNF the desktop app sends for someone marked finished in a time based race. They keep their
 * laps and place, so it only says they aren't running anymore and is never shown.
 */
export function isFinishedEntry(res: { type: number, distance_type?: string }, eventType: string): boolean {
    return (res.type === 3 || res.type === 30) && "time" === (res.distance_type || eventType);
}

/**
 * Splits results by distance into the ones to show and the entries of people marked finished.
 */
export function splitFinishedEntries<T extends { type: number, distance_type?: string }>(
    results: { [index: string]: T[] }, eventType: string
): { shown: { [index: string]: T[] }, finished: T[] } {
    const shown: { [index: string]: T[] } = {};
    const finished: T[] = [];
    for (const distance of Object.keys(results)) {
        shown[distance] = results[distance].filter(res => isFinishedEntry(res, eventType) === false);
        finished.push(...results[distance].filter(res => isFinishedEntry(res, eventType)));
    }
    return { shown, finished };
}

/**
 * Puts results from ranked distances ahead of results from not ranked distances.
 * Returns 0 when both are ranked or both are not ranked, so the caller can sort them by time.
 */
export function compareRankedFirst(a: { type: number }, b: { type: number }): number {
    if (isNotRanked(a) === isNotRanked(b)) {
        return 0;
    }
    return isNotRanked(a) ? 1 : -1;
}
