import { Segment, TimeResult } from "../Interfaces/types";
import { isDnfOrDns } from "../loaders/live";
import { unitMeters } from "./course";

/** The segments people who haven't finished have been read at, in order by name. The start isn't one. */
export function unfinishedSegments(results: TimeResult[]): string[] {
    const person = (result: TimeResult) => `${result.distance}|${result.person_id}`;
    const done = new Set(results.filter(result => result.finish === true || isDnfOrDns(result)).map(person));
    const names = results.filter(result => done.has(person(result)) === false).map(result => result.segment.trim());
    return Array.from(new Set(names)).filter(name => name !== "" && name !== "Start" && name !== "Finish").sort();
}

/** A distance's segments by name. Distances can have different segments with the same name. */
export function segmentsOf(segments: Segment[], distance: string): Map<string, Segment> {
    return new Map(segments.filter(segment => segment.distance_name.trim() === distance.trim()).map(segment => [segment.name.trim(), segment]));
}

/** How far in a segment is in meters, or 0 when it isn't known. */
function metersTo(segment: Segment | undefined): number {
    return segment === undefined ? 0 : Math.max(0, segment.distance_value * unitMeters(segment.distance_unit));
}

/**
 * Compares two people who haven't finished by how far they've gotten, the farthest first. People at the same segment are in
 * order of their places there, or by who got there first when they don't have any.
 * @returns 0 when it isn't known how far along one of them is.
 */
export function compareProgress(segments: ReadonlyMap<string, Segment>, a: TimeResult, b: TimeResult): number {
    const first = metersTo(segments.get(a.segment.trim()));
    const second = metersTo(segments.get(b.segment.trim()));
    if (first === 0 || second === 0) {
        return 0;
    }
    if (first !== second) {
        return second - first;
    }
    if (a.ranking > 0 && b.ranking > 0 && a.ranking !== b.ranking) {
        return a.ranking - b.ranking;
    }
    return a.seconds - b.seconds || a.milliseconds - b.milliseconds;
}
