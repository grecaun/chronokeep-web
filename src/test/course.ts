import { Segment } from '../Interfaces/types'

/** How many meters a degree of longitude is at the equator, where the test courses are. */
export const METERS_EAST = 6371008.8 * Math.PI / 180

/** A segment on a course, the way the desktop app saves it. */
export function wpt(name: string, values: Record<string, number>): string {
    const saved = Object.entries({ location: 1, ...values }).map(([key, value]) => `<ck:${key}>${value}</ck:${key}>`).join('')
    return `<wpt lat="0" lon="0"><name>${name}</name><type>segment</type><extensions>${saved}</extensions></wpt>`
}

/** A point of interest, the way the desktop app saves it. */
export function place(name: string, types: string, lat = 0, lon = 0): string {
    return `<wpt lat="${lat}" lon="${lon}"><name>${name}</name><extensions><ck:types>${types}</ck:types></extensions></wpt>`
}

/** A GPX of a course going east from 0, 0, in a straight line unless it's an out and back. */
export function makeCourse(meters: number, pins = '', heights = '', outAndBack = false): string {
    const points = (outAndBack ? [0, 0.25, 0.5, 0.25, 0] : [0, 0.25, 0.5, 1]).map(part => `<trkpt lat="0" lon="${part * meters / METERS_EAST}"/>`).join('')
    const saved = heights === '' ? '' : `<extensions><ck:heights spacing="1">${heights}</ck:heights></extensions>`
    return `<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:ck="urn:chronokeep:course:1">${pins}<trk><name>Test</name>${saved}<trkseg>${points}</trkseg></trk></gpx>`
}

export function makeSegment(name: string, meters: number): Segment {
    return { location: name, distance_name: '5K', name, distance_value: meters, distance_unit: 'm', gps: '', map_link: '' }
}
