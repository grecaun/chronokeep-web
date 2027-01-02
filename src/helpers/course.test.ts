import { describe, expect, it } from 'vitest'
import { climb, heightAt, lineBetween, placeAt, readCourse, runCourse, spotAt } from './course'
import { doneAlong, estimatePosition, isPassed, markersOf, readsOf, shortNames } from './coursePosition'
import { makeCourse, makeSegment, METERS_EAST, wpt } from '../test/course'
import { makeTimeResult } from '../test/helpers'

const NOW = Date.parse('2026-06-01T10:00:00Z')
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString()

describe('readCourse', () => {
    it('reads the line, segments and heights', () => {
        const course = readCourse(makeCourse(1000, wpt('Aid', { along: 400, distance: 410, location: 3 }), '10 20 40'))!
        expect(course.length).toBeCloseTo(1000, 0)
        expect(course.pins).toEqual([{ name: 'Aid', location: 3, along: 400, meters: 410, loop: 0, inLoop: 0, start: 0, times: 0 }])
        expect(heightAt(course, course.length * 0.75)).toBeCloseTo(30, 5)
        expect(placeAt(course, 500)[0]).toBeCloseTo(500 / METERS_EAST, 6)
        expect(lineBetween(course, 100, 900).length).toBeGreaterThanOrEqual(2)
    })

    it('gives nothing when there is no line', () => {
        expect(readCourse('')).toBeNull()
        expect(readCourse('not xml')).toBeNull()
        expect(readCourse('<gpx xmlns="http://www.topografix.com/GPX/1/1"/>')).toBeNull()
    })

    it('ignores heights that are not numbers and waypoints that are not ours', () => {
        const course = readCourse(makeCourse(1000, '<wpt lat="0" lon="0"><name>Parking</name></wpt>', '10 x'))!
        expect(course.heights).toBeNull()
        expect(course.pins).toEqual([])
    })
})

describe('runCourse', () => {
    // 1000 m in, a 500 m loop run 3 times, and 500 m to the finish
    const looped = wpt('Intro', { along: 1000, distance: 1000 })
        + wpt('Loop', { along: 1500, distance: 500, loop: 1, start: 1000, times: 3 })
        + wpt('Bridge', { along: 1200, distance: 250, inLoop: 1 })

    it('fits the line to the official distance and to segments', () => {
        const course = readCourse(makeCourse(1000, wpt('Aid', { along: 500, distance: 600 })))!
        const run = runCourse(course, 1050, false)
        expect(run.meters).toBeCloseTo(1050, 0)
        expect(spotAt(run, 600)!.along).toBeCloseTo(500, 0)
        expect(spotAt(run, 300)!.along).toBeCloseTo(250, 0)
    })

    it('measures a line that is far from the official distance as drawn', () => {
        expect(runCourse(readCourse(makeCourse(1000))!, 5000, false).meters).toBeCloseTo(1000, 0)
        expect(runCourse(readCourse(makeCourse(1000))!, 0, false).meters).toBeCloseTo(1000, 0)
    })

    it('counts every time through a loop', () => {
        const run = runCourse(readCourse(makeCourse(2000, looped))!, 3000, false)
        expect(run.meters).toBeCloseTo(3000, 0)
        expect(spotAt(run, 900)).toMatchObject({ lap: 0 })
        // 100 m into the second time through; the bridge is 200 m along the line but 250 m into the loop
        const second = spotAt(run, 1600)!
        expect(second).toMatchObject({ lap: 2, laps: 3 })
        expect(second.along).toBeCloseTo(1080, 0)
        expect(spotAt(run, 1750)!.along).toBeCloseTo(1200, 0)
        expect(spotAt(run, 2000)).toMatchObject({ lap: 2 })
        expect(spotAt(run, 2000)!.along).toBeCloseTo(1500, 0)
        expect(spotAt(run, 2750)!.along).toBeCloseTo(1750, 0)
        expect(spotAt(run, 9999)!.along).toBeCloseTo(2000, 0)
    })

    it('runs a loop that is not marked as many times as the distance needs', () => {
        const course = readCourse(makeCourse(2000, wpt('Turnaround', { along: 1000, distance: 1100 }), '', true))!
        const loop = (meters: number) => runCourse(course, meters, false)
        const run = loop(4040)
        expect(run.meters).toBe(4040)
        expect(spotAt(run, 1100)).toMatchObject({ lap: 1, laps: 2 })
        expect(spotAt(run, 1100)!.along).toBeCloseTo(1000, 0)
        expect(spotAt(run, 2020)!.along).toBeCloseTo(2000, 0)
        expect(spotAt(run, 3120)).toMatchObject({ lap: 2, laps: 2 })
        expect(spotAt(run, 3120)!.along).toBeCloseTo(1000, 0)
        expect(loop(6000).meters).toBe(6000)
        // one and a half times isn't a loop, so it's as drawn, and neither is a line that ends somewhere else
        expect(loop(3000).meters).toBeCloseTo(2100, 0)
        expect(runCourse(readCourse(makeCourse(2000))!, 4000, false).meters).toBeCloseTo(2000, 0)
    })

    it('uses the loop at the finish as the lap of a time based race', () => {
        const course = readCourse(makeCourse(2000, wpt('Lap', { along: 2000, distance: 1000, loop: 1, start: 1000, times: 1, location: -2 })))!
        const run = runCourse(course, 1100, true)
        expect(run.meters).toBe(1100)
        expect(spotAt(run, 0)!.along).toBeCloseTo(1000, 0)
        expect(spotAt(run, 550)!.along).toBeCloseTo(1500, 0)
    })

    it('adds up the climb with every loop', () => {
        const heights = Array.from({ length: 201 }, (_, i) => i >= 100 && i <= 150 ? 50 - Math.abs(125 - i) * 2 : 0)
        const course = readCourse(makeCourse(2000, looped, heights.join(' ')))!
        const once = climb(course, runCourse(readCourse(makeCourse(2000))!, 2000, false))
        const all = climb(course, runCourse(course, 3000, false))
        expect(once.up).toBeGreaterThan(45)
        expect(all.up).toBeGreaterThan(once.up * 2.9)
        expect(all.down).toBeCloseTo(all.up, 0)
    })
})

describe('estimatePosition', () => {
    const course = readCourse(makeCourse(5000))!
    const run = runCourse(course, 5000, false)
    const segments = [makeSegment('Aid 1', 1000), makeSegment('Aid 2', 3000), makeSegment('Finish', 5000)]
    const start = makeTimeResult({ segment: 'Start', finish: false, seconds: 10, local_time: ago(700) })
    const aid1 = makeTimeResult({ segment: 'Aid 1', finish: false, seconds: 310, chip_seconds: 300, local_time: ago(300) })
    const position = (results: ReturnType<typeof makeTimeResult>[], now = NOW, type = 'distance') =>
        estimatePosition(results, readsOf(results, segments, run, type), segments, run, type, now)

    it('moves someone along at their pace', () => {
        // 1000 m in 300 s, last seen 300 s ago
        const found = position([start, aid1])!
        expect(found.meters).toBeCloseTo(2000, 0)
        expect(found.along).toBeCloseTo(2000, -1)
        expect(found.due).toBe(false)
    })

    it('expects someone who is slowing down to keep slowing down', () => {
        const aid2 = makeTimeResult({ segment: 'Aid 2', finish: false, seconds: 1110, chip_seconds: 1100, local_time: ago(100) })
        // 0.4 s/m since the last segment, 0.3667 overall
        expect(position([start, aid1, aid2])!.meters).toBeCloseTo(3000 + 100 / 0.43333, 0)
    })

    it('waits at the next reader, and stops guessing when they are far too late', () => {
        expect(position([start, aid1], NOW + 400_000)).toMatchObject({ meters: 3000, due: true })
        expect(position([start, aid1], NOW + 2000_000)).toBeNull()
    })

    it('has nothing to go on before the first segment, after finishing, or without a real time', () => {
        expect(position([])).toBeNull()
        expect(position([start])).toBeNull()
        expect(position([start, aid1, makeTimeResult({ segment: 'Finish', seconds: 1500, local_time: ago(1) })])).toBeNull()
        expect(position([start, aid1, makeTimeResult({ type: 3, finish: false, segment: '' })])).toBeNull()
        expect(position([start, { ...aid1, local_time: '2026-06-01T09:55:00' }])).toBeNull()
        expect(position([start, { ...aid1, local_time: ago(7 * 3600) }])).toBeNull()
    })

    it('starts the next lap of a time based race', () => {
        const lap = (n: number, seconds: number, since: number) =>
            makeTimeResult({ segment: `3.1 mi - Lap ${n}`, occurence: n, seconds, chip_seconds: seconds, local_time: ago(since) })
        const found = position([lap(1, 1500, 1800), lap(2, 3000, 300)], NOW, 'time')!
        expect(found.lap).toBe(3)
        expect(found.meters).toBeCloseTo(1000, 0)
    })

    it('waits for the next hour of a backyard ultra', () => {
        const at = (segment: string, seconds: number, finish: boolean) =>
            makeTimeResult({ segment, finish, seconds, chip_seconds: seconds, local_time: new Date(NOW - 4000_000 + seconds * 1000).toISOString() })
        const hour = [at('Start 1', 0, false), at('4.2 mi - Hour 1', 3000, true)]
        expect(position(hour, NOW, 'backyardultra')).toBeNull()
        // 400 s into the second hour at 0.6 s/m
        const found = position([...hour, at('Start 2', 3600, false)], NOW, 'backyardultra')!
        expect(found.lap).toBe(2)
        expect(found.meters).toBeCloseTo(400 / 0.6, 0)
    })
})

describe('the second time through a loop that is not marked', () => {
    // the half marathon's course, which the marathon runs twice
    const course = readCourse(makeCourse(2000, wpt('Turn', { along: 1000, distance: 1000 }), '', true))!
    const run = runCourse(course, 4000, false)
    const segments = [makeSegment('Turn 1', 1000), makeSegment('Half', 2000), makeSegment('Turn 2', 3000), makeSegment('Finish', 4000)]
    const read = (segment: string, seconds: number, finish = false) =>
        makeTimeResult({ segment, finish, seconds, chip_seconds: seconds, local_time: new Date(NOW - 700_000 + seconds * 1000).toISOString() })
    const look = (results: ReturnType<typeof read>[]) => {
        const reads = readsOf(results, segments, run, 'distance')
        const estimate = estimatePosition(results, reads, segments, run, 'distance', NOW)
        return { reads, estimate, done: doneAlong(run, reads, estimate) }
    }
    const firstLoop = [read('Start', 0), read('Turn 1', 300), read('Half', 600)]

    it('keeps moving them, and starts over on what they have done', () => {
        const { estimate, done } = look(firstLoop)
        expect(estimate).toMatchObject({ lap: 2, laps: 2, due: false })
        expect(estimate!.meters).toBeCloseTo(2000 + 100 / 0.3, 0)
        expect(done).toBeCloseTo(100 / 0.3, 0)
    })

    it('has everything done at the finish, and nothing before the start', () => {
        expect(look([...firstLoop, read('Turn 2', 900), read('Finish', 1200, true)])).toMatchObject({ estimate: null, done: course.length })
        expect(look([]).done).toBe(0)
        expect(look([read('Start', 0)]).done).toBe(0)
    })

    it('shares pins between the times through', () => {
        const markers = markersOf(course, run, segments, look(firstLoop).reads, 'distance')
        expect(markers.map(x => x.label)).toEqual(['Start, Half, Finish', 'Turn 1-2'])
        // they've been to the turn, but not this time through
        expect(markers.map(x => isPassed(x, 300))).toEqual([false, false])
        expect(markers.map(x => isPassed(x, 1200))).toEqual([false, true])
    })
})

describe('markersOf', () => {
    it('shares a pin for each time through a loop, with the times so far', () => {
        const course = readCourse(makeCourse(2000, wpt('Loop', { along: 1500, distance: 500, loop: 1, start: 1000, times: 3 })))!
        const run = runCourse(course, 3000, false)
        const segments = [makeSegment('Loop 1', 1500), makeSegment('Loop 2', 2000), makeSegment('Loop 3', 2500), makeSegment('Finish', 3000)]
        const loop1 = makeTimeResult({ segment: 'Loop 1', finish: false, seconds: 400 })
        const markers = markersOf(course, run, segments, readsOf([loop1], segments, run, 'distance'), 'distance')
        expect(markers.map(x => x.label)).toEqual(['Start', 'Loop 1-3', 'Finish'])
        expect(markers[1].items.map(x => x.result)).toEqual([loop1, null, null])
    })

    it('shows every lap at the finish of a time based race', () => {
        const course = readCourse(makeCourse(1000))!
        const run = runCourse(course, 1000, true)
        const laps = [1, 2].map(n => makeTimeResult({ segment: `Lap ${n}`, seconds: n * 300 }))
        const markers = markersOf(course, run, [makeSegment('Finish', 1000)], readsOf(laps, [], run, 'time'), 'time')
        expect(markers.map(x => x.label)).toEqual(['Start', 'Finish'])
        expect(markers[1].items.map(x => x.name)).toEqual(['Lap 1', 'Lap 2'])
    })

    it('shortens numbered names', () => {
        expect(shortNames(['Intro', 'Loop 1', 'Loop 2', 'Loop 3'])).toBe('Intro, Loop 1-3')
        expect(shortNames(['Aid 1', 'Aid 3'])).toBe('Aid 1, Aid 3')
        expect(shortNames(['Mile 5'])).toBe('Mile 5')
    })
})
