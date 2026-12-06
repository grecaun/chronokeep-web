// Result types the desktop app sends. 3 and 30 are a DNF, 31 a DNS.
export const RESULT_TYPE_NOT_RANKED = 15;

/**
 * Whether a result is from a distance that doesn't hand out places.
 */
export function isNotRanked(res: { type: number }): boolean {
    return res.type === RESULT_TYPE_NOT_RANKED;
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
