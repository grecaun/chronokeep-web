import { Segment, TimeResult } from "../Interfaces/types";
import { isDnfOrDns, LIVE_WINDOW, readTime } from "../loaders/live";
import { Course, CourseRun, metersBetween, placeAt, Spot, spotAt, unitMeters } from "./course";

// Someone this many times later than expected has most likely stopped, so where they are isn't guessed anymore.
const OVERDUE = 3;
// Readers closer than this share a pin.
const SAME_PLACE = 15;

/** A time someone was read, and where on the course that was. */
export interface Read {
    result: TimeResult
    // which lap it's in, from 1, and how far into it. Other races are one lap.
    lap: number
    meters: number
    // whether they're waiting for the next hour of a backyard ultra
    resting: boolean
}

export interface Estimate {
    along: number
    // how far into the race, or the lap, they are
    meters: number
    // which lap they're on, or time through a loop, and out of how many. 0 when there aren't any.
    lap: number
    laps: number
    // whether they should have made it to the next reader by now
    due: boolean
}

export interface CourseMarker {
    place: Spot
    label: string
    // what's there, in order, with the time if there is one yet
    items: { name: string, along: number, meters: number, result: TimeResult | null }[]
}

const isLaps = (eventType: string) => "time" === eventType || "backyardultra" === eventType;

// Results of time based races start with how far that is, such as "3.1 mi - Lap 2".
const lapName = (name: string) => name.trim().replace(/^[\d.,]+ \w+ - /, "");

// Takes the number of the lap, or of the time through a loop, off the end of a name.
function splitName(name: string): { base: string, number: number } {
    const match = /^(.*\S)\s+(\d+)$/.exec(name.trim());
    return null === match ? { base: name.trim(), number: 0 } : { base: match[1], number: Number(match[2]) };
}

const segmentMeters = (segment: Segment) => segment.distance_value * unitMeters(segment.distance_unit);

// How far into a lap each of its segments is.
function lapSegments(segments: Segment[], run: CourseRun): Map<string, number> {
    const output = new Map<string, number>();
    for (const segment of segments) {
        const meters = segmentMeters(segment);
        const { base } = splitName(segment.name);
        const names = [segment.name.trim(), base];
        for (const name of names) {
            if ("Finish" !== name && meters > 0 && meters < run.meters - 1 && meters < (output.get(name) ?? Infinity)) {
                output.set(name, meters);
            }
        }
    }
    return output;
}

/** Finds where on the course each time someone was read was, in order. Ones that aren't at a known distance are left out. */
export function readsOf(results: TimeResult[], segments: Segment[], run: CourseRun, eventType: string): Read[] {
    const output: Read[] = [];
    const inLap = isLaps(eventType) ? lapSegments(segments, run) : new Map<string, number>();
    const sorted = results.filter(res => !isDnfOrDns(res)).sort((a, b) => a.seconds - b.seconds || a.milliseconds - b.milliseconds);
    let finishes = 0;
    for (const result of sorted) {
        const name = lapName(result.segment);
        const { base, number } = splitName(name);
        if ("Start" === name || (isLaps(eventType) && "Start" === base)) {
            output.push({ result, lap: Math.max(1, number), meters: 0, resting: false });
        } else if (isLaps(eventType)) {
            if (inLap.has(name) || inLap.has(base)) {
                output.push({ result, lap: Math.max(1, number), meters: inLap.get(name) ?? inLap.get(base) ?? 0, resting: false });
            } else if (result.finish === true || "Hour" === base || "Lap" === base) {
                finishes++;
                output.push({ result, lap: number > 0 ? number : finishes, meters: run.meters, resting: "backyardultra" === eventType });
            }
        } else {
            const segment = segments.find(seg => seg.name.trim() === result.segment.trim());
            const meters = undefined !== segment ? segmentMeters(segment) : result.finish === true ? run.meters : 0;
            if (meters > 0) {
                output.push({ result, lap: 1, meters: Math.min(meters, run.meters), resting: false });
            }
        }
    }
    return output;
}

/**
 * Estimates where someone who's out on the course is, from their pace. It never goes past the next reader, since they
 * haven't been read there.
 * @param now The time, in milliseconds since the epoch.
 * @returns Where they are, or null when they aren't out on the course or it can't be known.
 */
export function estimatePosition(results: TimeResult[], reads: Read[], segments: Segment[], run: CourseRun, eventType: string, now: number): Estimate | null {
    const finished = isLaps(eventType) === false && results.some(res => res.finish === true);
    if (finished === true || results.some(isDnfOrDns) || 0 === reads.length) {
        return null;
    }
    const last = reads[reads.length - 1];
    const seen = readTime(last.result.local_time);
    if (last.resting === true || null === seen || now - seen > LIVE_WINDOW) {
        return null;
    }
    const total = (read: Read) => (read.lap - 1) * run.meters + read.meters;
    const time = (result: TimeResult) => result.seconds + result.milliseconds / 1000;
    // Everyone's chip time starts when they do, even if their start wasn't read.
    const chip = reads[0].result.chip_seconds + reads[0].result.chip_milliseconds / 1000;
    const parts: { seconds: number, meters: number }[] = [];
    if (total(reads[0]) > 0) {
        parts.push({ seconds: chip, meters: total(reads[0]) });
    }
    for (let i = 1; i < reads.length; i++) {
        const part = { seconds: time(reads[i].result) - time(reads[i - 1].result), meters: total(reads[i]) - total(reads[i - 1]) };
        // waiting for the next hour isn't running
        if (part.meters > 0 && part.seconds > 0 && reads[i - 1].resting === false) {
            parts.push(part);
        }
    }
    if (0 === parts.length) {
        return null;
    }
    // The same way the page estimates when they'll be at the next segment: people who are slowing down keep slowing down.
    const latest = parts[parts.length - 1].seconds / parts[parts.length - 1].meters;
    const overall = parts.reduce((sum, part) => sum + part.seconds, 0) / parts.reduce((sum, part) => sum + part.meters, 0);
    const pace = latest < overall ? latest : latest + (latest - overall);

    const lapDone = isLaps(eventType) && last.meters >= run.meters;
    const lap = lapDone === true ? last.lap + 1 : last.lap;
    const from = lapDone === true ? 0 : last.meters;
    const stops = isLaps(eventType) ? Array.from(lapSegments(segments, run).values()) : segments.map(segmentMeters);
    const next = stops.reduce((least, stop) => stop > from + 1 && stop < least ? stop : least, run.meters);
    const run_for = Math.max(0, now - seen) / 1000 / pace;
    if (next <= from || run_for > (next - from) * OVERDUE) {
        return null;
    }
    const meters = Math.min(next, from + run_for);
    const spot = spotAt(run, meters);
    if (null === spot) {
        return null;
    }
    return {
        along: spot.along,
        meters,
        lap: isLaps(eventType) ? lap : spot.lap,
        laps: isLaps(eventType) ? 0 : spot.laps,
        due: from + run_for >= next,
    };
}

/**
 * Finds how far into the race, or the lap, someone's been. It's where they might be, or where they were last read when that
 * isn't known.
 */
export function doneMeters(reads: Read[], estimate: Estimate | null): number {
    return estimate?.meters ?? (0 === reads.length ? 0 : reads[reads.length - 1].meters);
}

/** Finds how far along the line that is, this time through when they're in a loop. */
export function doneAlong(run: CourseRun, reads: Read[], estimate: Estimate | null): number {
    return estimate?.along ?? spotAt(run, doneMeters(reads, estimate))?.along ?? 0;
}

/** Whether someone's been to a marker, this time through when they're in a loop. */
export function isPassed(marker: CourseMarker, done: number): boolean {
    return marker.items.some(item => null !== item.result && item.along <= done + SAME_PLACE);
}

/** Shortens names that only have different numbers, such as "Loop 1", "Loop 2" and "Loop 3" to "Loop 1-3". */
export function shortNames(names: string[]): string {
    const groups: { base: string, first: number, last: number }[] = [];
    for (const name of names) {
        const { base, number } = splitName(name);
        const group = groups.find(x => x.base === base && x.last > 0 && x.last + 1 === number);
        if (undefined !== group) {
            group.last = number;
        } else {
            groups.push({ base, first: number, last: number });
        }
    }
    return groups.map(x => 0 === x.last ? x.base : x.first === x.last ? `${x.base} ${x.first}` : `${x.base} ${x.first}-${x.last}`).join(", ");
}

/** Finds the places to mark on the course. Ones that are in the same place, such as every time through a loop, share one. */
export function markersOf(course: Course, run: CourseRun, segments: Segment[], reads: Read[], eventType: string): CourseMarker[] {
    const items: { name: string, along: number, meters: number, result: TimeResult | null }[] = [];
    const add = (name: string, meters: number, found: Read[]) => {
        const spot = spotAt(run, meters);
        if (null === spot) {
            return;
        }
        if (0 === found.length) {
            items.push({ name, along: spot.along, meters, result: null });
        }
        for (const read of found) {
            items.push({ name: isLaps(eventType) ? lapName(read.result.segment) : name, along: spot.along, meters, result: read.result });
        }
    };
    add("Start", 0, []);
    if (isLaps(eventType)) {
        const added = new Set<number>();
        for (const [name, meters] of lapSegments(segments, run)) {
            if (!added.has(meters)) {
                added.add(meters);
                add(name, meters, reads.filter(read => read.meters === meters));
            }
        }
    } else {
        const sorted = segments.filter(seg => "Finish" !== seg.name.trim()).sort((a, b) => segmentMeters(a) - segmentMeters(b));
        for (const segment of sorted) {
            const meters = segmentMeters(segment);
            if (meters > 0 && meters <= run.meters + 1) {
                add(segment.name.trim(), meters, reads.filter(read => read.result.segment.trim() === segment.name.trim()));
            }
        }
    }
    add("Finish", run.meters, reads.filter(read => read.meters > 0 && (isLaps(eventType) ? read.meters >= run.meters : read.result.finish === true)));

    const output: CourseMarker[] = [];
    for (const item of items) {
        const place = placeAt(course, item.along);
        const shared = output.find(marker => metersBetween(marker.place, place) < SAME_PLACE);
        if (undefined !== shared) {
            shared.items.push(item);
        } else {
            output.push({ place, label: "", items: [item] });
        }
    }
    for (const marker of output) {
        // the finish of a race of laps is there however many laps have been run
        marker.label = shortNames(marker.items.map(item => isLaps(eventType) && item.meters >= run.meters ? "Finish" : item.name)
            .filter((name, index, all) => all.indexOf(name) === index)).replace("Start, Finish", "Start/Finish");
    }
    return output;
}
