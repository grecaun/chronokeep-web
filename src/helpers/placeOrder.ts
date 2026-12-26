import { RankingType, TimeResult } from '../Interfaces/types';
import { isDnfOrDns } from '../loaders/live';
import { isNotRanked } from './resultType';

const byClock = (a: TimeResult, b: TimeResult) => a.seconds - b.seconds || a.milliseconds - b.milliseconds;
const byChip = (a: TimeResult, b: TimeResult) => a.chip_seconds - b.chip_seconds || a.chip_milliseconds - b.chip_milliseconds;

/** The finishes and laps that would normally have a place. */
function rankedFinishes(results: TimeResult[]): TimeResult[] {
    return results.filter(result => result.finish === true && isDnfOrDns(result) === false && isNotRanked(result) === false);
}

/**
 * Whether a distance's places are hidden. Chronokeep sends every place as 0 when the event doesn't display them, so
 * they're hidden when people have finished and none of them has a place.
 */
export function placesHidden(results: TimeResult[]): boolean {
    const finishes = rankedFinishes(results);
    return finishes.length > 0 && finishes.every(result => result.ranking < 1);
}

/** Gets what the results are ranked by, which is the other way when the ranking box is checked. */
export function rankedBy(eventRanking: RankingType, switched: boolean): RankingType {
    if (switched === false) {
        return eventRanking;
    }
    return eventRanking === RankingType.Chip ? RankingType.Gun : RankingType.Chip;
}

/** Sorts finishers by the time they're ranked by. Mixed is the top three by clock time, then everyone else by chip time. */
function sortFinishers(finishes: TimeResult[], ranking: RankingType): TimeResult[] {
    if (ranking === RankingType.Chip) {
        return [...finishes].sort(byChip);
    }
    const sorted = [...finishes].sort(byClock);
    if (ranking !== RankingType.Mixed || sorted.length <= 3) {
        return sorted;
    }
    // A tie for third can put more than three people at the top.
    const top = sorted.filter(result => byClock(result, sorted[2]) <= 0);
    return [...top, ...sorted.slice(top.length).sort(byChip)];
}

/** Sorts people in a race of laps by how many they've done, then by the time of their last one. */
function sortLaps(finishes: TimeResult[], ranking: RankingType, backyard: boolean): TimeResult[] {
    // In a backyard ultra finishing an hour is odd, and starting the next one is the even one after it.
    const laps = (result: TimeResult) => backyard === true ? Math.ceil(result.occurence / 2) : result.occurence;
    const last = new Map<string, TimeResult>();
    for (const result of finishes) {
        const current = last.get(result.bib);
        // The first of two for the same lap is when they finished it.
        if (current === undefined || laps(result) > laps(current)
            || (laps(result) === laps(current) && result.occurence < current.occurence)) {
            last.set(result.bib, result);
        }
    }
    const byTime = ranking === RankingType.Gun ? byClock : byChip;
    return Array.from(last.values()).sort((a, b) => laps(b) - laps(a) || byTime(a, b));
}

/**
 * Works out what order people go in from their times, for a distance whose places are hidden.
 * @param type How the distance is scored: "distance", "time" or "backyardultra".
 * @returns Where each person goes, by bib. People who haven't finished anything aren't in it.
 */
export function placeOrder(results: TimeResult[], type: string, ranking: RankingType): Map<string, number> {
    const finishes = rankedFinishes(results);
    const sorted = type === "time" || type === "backyardultra"
        ? sortLaps(finishes, ranking, type === "backyardultra")
        : sortFinishers(finishes, ranking);
    return new Map(sorted.map((result, index) => [result.bib, index]));
}

/** Compares two people by the order from placeOrder, with anyone in it first. Returns 0 when neither is, or there isn't one. */
export function comparePlaceOrder(order: ReadonlyMap<string, number> | undefined, a: TimeResult, b: TimeResult): number {
    const first = order?.get(a.bib) ?? Infinity;
    const second = order?.get(b.bib) ?? Infinity;
    return first === second ? 0 : first - second;
}
