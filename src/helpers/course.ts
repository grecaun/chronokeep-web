// Reads the course the desktop app draws, and finds where on it any distance is. Everything is in meters.
//
// The line has each loop on it once, however many times it's run. "along" is how far along that drawn line a spot is,
// and "meters" is how far into the race it is, counting every time through each loop.

/** A place on the map, as [longitude, latitude]. */
export type Spot = [number, number];

/** A segment that was put on the course. */
export interface CoursePin {
    name: string
    // the start is -1 and the finish is -2
    location: number
    // where on the line it is, which is where it finishes for a loop
    along: number
    // how far into the race it is, how long it is for a loop, or how far into the loop it is for one that's in a loop
    meters: number
    // which loop it is, from 1, or 0 if it isn't one
    loop: number
    // which loop it's in, or 0 if it isn't in one
    inLoop: number
    // where on the line a loop starts, and how many times it's run
    start: number
    times: number
}

export interface Course {
    line: Spot[]
    // how far along the line each of its points is
    alongs: number[]
    length: number
    pins: CoursePin[]
    // evenly spaced heights along the line, or null if they aren't known
    heights: number[] | null
}

/** A part of the race where the line is followed from one spot to another. Every time through a loop is its own. */
export interface Leg {
    from: number
    to: number
    start: number
    end: number
    lap: number
    laps: number
}

export interface CourseRun {
    legs: Leg[]
    // how long the race is, or one lap of it when it's laps of the same course
    meters: number
}

const LOCATION_FINISH = -2;
const EARTH_RADIUS = 6371008.8;
// A line further than this from the official distance, as a part of it, is measured as drawn.
const FIT_LIMIT = 0.1;
// Closer than this is the same spot on the line.
const SAME_SPOT = 1;
// A line whose ends are closer than this is a loop.
const CLOSED = 100;
const NAMESPACE = "urn:chronokeep:course:1";

/** Gets how many meters are in a unit of distance, or 0 if it isn't a known one. */
export function unitMeters(unit: string): number {
    switch (unit) {
        case "mi":
            return 1609.344;
        case "km":
            return 1000;
        case "m":
            return 1;
        case "yd":
            return 0.9144;
        case "ft":
            return 0.3048;
        default:
            return 0;
    }
}

/** Finds how many meters apart two places are. */
export function metersBetween(a: Spot, b: Spot): number {
    const radians = Math.PI / 180;
    const lat = (b[1] - a[1]) * radians;
    const lon = (b[0] - a[0]) * radians;
    const h = Math.sin(lat / 2) ** 2 + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin(lon / 2) ** 2;
    return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}

/**
 * Reads a course from its GPX.
 * @returns The course, or null if there isn't a line in it.
 */
export function readCourse(gpx: string): Course | null {
    const xml = new DOMParser().parseFromString(gpx, "application/xml");
    const line: Spot[] = [];
    for (const point of Array.from(xml.getElementsByTagNameNS("*", "trkpt"))) {
        const spot: Spot = [Number(point.getAttribute("lon") ?? NaN), Number(point.getAttribute("lat") ?? NaN)];
        if (Number.isFinite(spot[0]) && Number.isFinite(spot[1])) {
            line.push(spot);
        }
    }
    const alongs: number[] = [];
    let length = 0;
    line.forEach((spot, index) => {
        length += index > 0 ? metersBetween(line[index - 1], spot) : 0;
        alongs.push(length);
    });
    // this is also what happens when it isn't a GPX at all
    if (length < SAME_SPOT) {
        return null;
    }
    const pins: CoursePin[] = [];
    for (const point of Array.from(xml.getElementsByTagNameNS("*", "wpt"))) {
        const value = (name: string) => Number(point.getElementsByTagNameNS(NAMESPACE, name)[0]?.textContent ?? 0);
        const pin: CoursePin = {
            name: point.getElementsByTagNameNS("*", "name")[0]?.textContent ?? "",
            location: value("location"),
            along: value("along"),
            meters: value("distance"),
            loop: value("loop"),
            inLoop: value("inLoop"),
            start: value("start"),
            times: value("times"),
        };
        // waypoints from other programs don't have a distance
        if (pin.meters > 0 && pin.along >= 0 && pin.along <= length + SAME_SPOT) {
            pins.push(pin);
        }
    }
    const saved = xml.getElementsByTagNameNS(NAMESPACE, "heights")[0]?.textContent?.trim() ?? "";
    const heights = saved.split(/\s+/).map(Number);
    const known = saved.length > 0 && heights.length > 1 && heights.every(Number.isFinite);
    return { line, alongs, length, pins, heights: known ? heights : null };
}

/** Finds the place on the map that's some way along the line. */
export function placeAt(course: Course, along: number): Spot {
    const { line, alongs } = course;
    let index = alongs.findIndex(x => x >= along);
    if (index < 0) {
        index = line.length - 1;
    }
    if (0 === index) {
        return line[0];
    }
    const part = alongs[index] - alongs[index - 1];
    const fraction = part > 0 ? (along - alongs[index - 1]) / part : 0;
    const [a, b] = [line[index - 1], line[index]];
    return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
}

/** Gets the part of the line between two spots along it. */
export function lineBetween(course: Course, from: number, to: number): Spot[] {
    const inside = course.line.filter((_, index) => course.alongs[index] > from && course.alongs[index] < to);
    return [placeAt(course, from), ...inside, placeAt(course, to)];
}

/** Gets the loop that's one lap of a time based race: the only one at the finish. */
function lapLoop(course: Course): CoursePin | null {
    const loops = course.pins.filter(pin => pin.loop > 0 && LOCATION_FINISH === pin.location);
    return 1 === loops.length ? loops[0] : null;
}

// Splits one time through a part of the line up at the spots whose distances are known. Everything between two of them
// is spread out evenly.
function pass(from: number, to: number, start: number, length: number, points: CoursePin[], lap: number, laps: number): Leg[] {
    const output: Leg[] = [];
    let last = { along: from, meters: 0 };
    const ends = points.map(pin => ({ along: pin.along, meters: pin.meters })).sort((a, b) => a.along - b.along);
    for (const next of [...ends, { along: to, meters: length }]) {
        const inside = next.along === to || (next.along < to && next.meters < length);
        if (inside === true && next.along > last.along && next.meters > last.meters) {
            output.push({ from: last.along, to: next.along, start: start + last.meters, end: start + next.meters, lap, laps });
            last = next;
        }
    }
    return output;
}

/**
 * Finds how many times a course without any loops marked on it is run. It's more than once when it ends where it starts and
 * the official distance is that many times as long.
 */
function repeats(course: Course, official: number): number {
    const { line, length, pins } = course;
    const times = Math.round(official / length);
    const loops = pins.some(pin => pin.loop > 0) || metersBetween(line[0], line[line.length - 1]) > CLOSED;
    return loops === false && times > 1 && Math.abs(times * length - official) <= length * FIT_LIMIT ? times : 1;
}

/**
 * Works out the race from its course: which part of the line is run when, with every time through each loop.
 * @param official How long the distance is, or 0 if that isn't known.
 * @param laps Whether the race is laps of the course. Then this is one lap of it.
 */
export function runCourse(course: Course, official: number, laps: boolean): CourseRun {
    const lap = laps === true ? lapLoop(course) : null;
    if (null !== lap) {
        const meters = official > 0 ? official : lap.meters;
        return { legs: pass(lap.start, lap.along, 0, meters, course.pins.filter(pin => pin.inLoop === lap.loop), 0, 0), meters };
    }
    const times = repeats(course, official);
    if (times > 1) {
        const meters = official / times;
        const legs = Array.from({ length: times }, (_, i) => pass(0, course.length, i * meters, meters, course.pins, i + 1, times));
        return { legs: legs.flat(), meters: official };
    }
    const loops = course.pins.filter(pin => pin.loop > 0 && pin.along > pin.start).sort((a, b) => a.start - b.start);
    const inLoop = (along: number) => loops.some(loop => along > loop.start + SAME_SPOT && along < loop.along - SAME_SPOT);
    const drawn = loops.reduce((sum, loop) => sum + (loop.times - 1) * (loop.along - loop.start), course.length);
    const fits = official > 0 && Math.abs(drawn - official) <= official * FIT_LIMIT;
    // Places whose distances are known. The end only is when the line is as long as it's supposed to be.
    const known: { along: number, meters: number | null }[] = course.pins
        .filter(pin => 0 === pin.loop && 0 === pin.inLoop && !inLoop(pin.along) && pin.along < course.length - SAME_SPOT)
        .sort((a, b) => a.along - b.along);
    known.push({ along: course.length, meters: fits === true ? official : null });

    const legs: Leg[] = [];
    let along = 0;
    let meters = 0;
    for (const next of known) {
        if (next.along <= along || (null !== next.meters && next.meters <= meters)) {
            continue;
        }
        const between = loops.filter(loop => loop.start >= along - SAME_SPOT && loop.along <= next.along + SAME_SPOT);
        const looped = between.reduce((sum, loop) => sum + loop.times * loop.meters, 0);
        const free = between.reduce((sum, loop) => sum - (loop.along - loop.start), next.along - along);
        const left = null === next.meters ? free : next.meters - meters - looped;
        const scale = free > SAME_SPOT && left > 0 ? left / free : 1;
        const follow = (to: number) => {
            if (to > along) {
                legs.push({ from: along, to, start: meters, end: meters + (to - along) * scale, lap: 0, laps: 0 });
                meters += (to - along) * scale;
                along = to;
            }
        };
        for (const loop of between) {
            follow(loop.start);
            for (let time = 1; time <= loop.times; time++) {
                legs.push(...pass(loop.start, loop.along, meters, loop.meters, course.pins.filter(pin => pin.inLoop === loop.loop), time, loop.times));
                meters += loop.meters;
            }
            along = Math.max(along, loop.along);
        }
        follow(next.along);
    }
    return { legs, meters };
}

/** Finds the spot along the line that's some way into the race. Where a loop ends it's the end of that time through it. */
export function spotAt(run: CourseRun, meters: number): { along: number, lap: number, laps: number } | null {
    if (0 === run.legs.length) {
        return null;
    }
    const leg = run.legs.find(x => meters <= x.end + SAME_SPOT) ?? run.legs[run.legs.length - 1];
    const fraction = Math.min(1, Math.max(0, (meters - leg.start) / (leg.end - leg.start)));
    return { along: leg.from + (leg.to - leg.from) * fraction, lap: leg.lap, laps: leg.laps };
}

/** Gets the parts of the line that are loops. */
export function loopParts(course: Course): { from: number, to: number }[] {
    return course.pins.filter(pin => pin.loop > 0 && pin.along > pin.start).map(pin => ({ from: pin.start, to: pin.along }));
}

/** Finds how high a spot along the line is. */
export function heightAt(course: Course, along: number): number {
    const heights = course.heights ?? [0, 0];
    const place = Math.min(heights.length - 1, Math.max(0, along / course.length * (heights.length - 1)));
    const before = Math.min(Math.floor(place), heights.length - 2);
    return heights[before] + (heights[before + 1] - heights[before]) * (place - before);
}

/**
 * Adds up how far the race goes up and down, counting every time through each loop. Heights are averaged with the ones
 * around them first, since they wobble a little and every wobble would count as climbing.
 */
export function climb(course: Course, run: CourseRun): { up: number, down: number } {
    const heights = course.heights ?? [];
    const smooth = heights.map((_, index) => {
        const near = heights.slice(Math.max(0, index - 2), index + 3);
        return near.reduce((sum, x) => sum + x, 0) / near.length;
    });
    let up = 0;
    let down = 0;
    for (let i = 1; i < smooth.length; i++) {
        const middle = (i - 0.5) / (smooth.length - 1) * course.length;
        const times = run.legs.filter(leg => middle > leg.from && middle <= leg.to).length;
        up += Math.max(0, smooth[i] - smooth[i - 1]) * times;
        down += Math.max(0, smooth[i - 1] - smooth[i]) * times;
    }
    return { up, down };
}
