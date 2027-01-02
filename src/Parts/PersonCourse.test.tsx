import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import Person from '../Pages/Person'
import { TimeResult } from '../Interfaces/types'
import { installMockEventSource, MockEventSource } from '../test/eventSource'
import { makeCourse, makeSegment, place, wpt } from '../test/course'
import { fetchBody, makeTimeResult } from '../test/helpers'
import { makeEvent, makeYear, renderAt, routeFetch } from '../test/pages'

// jsdom can't draw maps, so this keeps track of what's put on one.
const maps = vi.hoisted(() => ({ broken: false, made: 0, removed: 0, layers: [] as string[], lines: [] as { properties: { color: string }, geometry: { coordinates: [number, number][] } }[], markers: [] as { element: HTMLElement, at: [number, number], popup: string }[] }))
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: 'worker.js' }))
vi.mock('maplibre-gl', () => {
    class Map {
        constructor() {
            if (maps.broken) {
                throw new Error('no WebGL')
            }
            maps.made++
        }
        on(_: string, loaded: () => void) { loaded() }
        addControl() { }
        addSource(id: string, source: { data: { features: typeof maps.lines } }) { this.show(id, source.data) }
        show(id: string, data: { features: typeof maps.lines }) { if (id === 'course') maps.lines = data.features }
        addLayer(layer: { id: string }) { maps.layers.push(layer.id) }
        getSource(id: string) { return { setData: (data: { features: typeof maps.lines }) => { this.show(id, data); return Promise.resolve() } } }
        remove() { maps.removed++ }
    }
    class Marker {
        info: { element: HTMLElement, at: [number, number], popup: string }
        constructor(options: { element: HTMLElement }) { this.info = { element: options.element, at: [0, 0], popup: '' } }
        setLngLat(at: [number, number]) { this.info.at = at; return this }
        setPopup(popup: { text: string }) { this.info.popup = popup.text; return this }
        addTo() { maps.markers.push(this.info); return this }
        remove() { maps.markers = maps.markers.filter(x => x !== this.info) }
    }
    class Popup {
        text = ''
        setDOMContent(content: HTMLElement) { this.text = Array.from(content.children).map(x => x.textContent).join('\n'); return this }
    }
    return { Map, Marker, Popup, NavigationControl: class { }, LngLatBounds: class { extend() { } }, setWorkerUrl: () => { } }
})

const gpx = makeCourse(5000, wpt('Aid 1', { along: 1000, distance: 1000 }), '0 100 50 0')
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString()
const start = makeTimeResult({ segment: 'Start', finish: false, occurence: 0, seconds: 0, local_time: ago(600) })
const aid = makeTimeResult({ segment: 'Aid 1', finish: false, seconds: 300, chip_seconds: 300, local_time: ago(300) })
const finish = makeTimeResult({ segment: 'Finish', seconds: 1500, chip_seconds: 1500, local_time: ago(1) })

function response(results: TimeResult[] | null, overrides: Record<string, unknown> = {}) {
    return {
        event: makeEvent(), year: makeYear(), results,
        person: { bib: '100', first: 'Jane', last: 'Doe', gender: 'F', anonymous: false, distance: '5K', age: 33 },
        single_distance: true,
        segments: [makeSegment('Aid 1', 1000), makeSegment('Finish', 5000)],
        distance: { name: '5K', certification: '', distance_value: 5, distance_unit: 'km' },
        course: { distance_name: '5K', gpx },
        ...overrides,
    }
}

function show(body: unknown) {
    maps.broken = false
    maps.markers = []
    maps.layers = []
    const fetch = routeFetch({ '/results/bib': body })
    renderAt('/results/test-race/2020/100', '/:page/:slug/:year/:bib', <Person />)
    return fetch
}

const pins = () => maps.markers.filter(x => x.element.classList.contains('course-pin'))
const runner = () => maps.markers.find(x => x.element.classList.contains('course-runner'))

// how much is hidden of the chart that's ahead of them, from the left, and of what they've done, from the right
const chartParts = () => Array.from(document.querySelectorAll<SVGElement>('.course-chart svg')).map(x =>
    Math.max(...x.style.clipPath.match(/[\d.]+/g)!.map(Number)))

describe("a person's course", () => {
    it('shows where they might be while they are on it', async () => {
        installMockEventSource()
        show(response([start, aid]))
        const tip = await screen.findByText(/^Estimate based on Aid 1 at \d/)
        expect(tip.parentElement!.parentElement).toHaveTextContent(/^Jane is about 2.0\d km\*Estimate based on Aid 1 at .* in$/)
        expect(tip.parentElement).toHaveAccessibleDescription(/^Estimate based on Aid 1/)
        expect(screen.queryByText(/any time now/)).not.toBeInTheDocument()
        await waitFor(() => expect(runner()).toBeDefined())
        expect(maps.layers).toEqual(['course-edge', 'course-line', 'course-labels'])
        expect(pins().map(x => x.popup)).toEqual(['Start', 'Aid 1 - 1.00 km - 05:00.0', 'Finish - 5.00 km'])
        expect(pins().map(x => x.element.classList.contains('course-pin-passed'))).toEqual([false, true, false])
        // the part they've been on is drawn over the course, up to where they are
        expect(maps.lines.map(x => x.properties.color)).toEqual(['#dc2828', '#1f5fbf'])
        expect(maps.lines[1].geometry.coordinates.pop()).toEqual(runner()!.at)
        // and so is the elevation
        const [ahead, done] = chartParts()
        const at = parseFloat(document.querySelector<HTMLElement>('.course-chart-runner')!.style.left)
        expect(at).toBeCloseTo(40, 0)
        expect(ahead).toBeCloseTo(at)
        expect(done).toBeCloseTo(100 - at)
    })

    it('has only the times once they finish, and gets the course once', async () => {
        installMockEventSource()
        let calls = 0
        const fetch = show(() => {
            calls++
            const { course, ...rest } = response(calls > 1 ? [start, aid, finish] : [start, aid])
            return new Response(JSON.stringify(calls > 1 ? rest : { ...rest, course }), { status: 200 })
        })
        await waitFor(() => expect(runner()).toBeDefined())
        MockEventSource.open()[0].emit('results')
        await waitFor(() => expect(pins()[2].popup).toBe('Finish - 5.00 km - 25:00.0'))
        expect(runner()).toBeUndefined()
        expect(screen.queryByText(/^Estimate/)).not.toBeInTheDocument()
        expect([0, 1].map(call => (fetchBody(fetch, call) as { course: boolean }).course)).toEqual([true, false])
    })

    it('leaves out points of interest', async () => {
        show(response(null, { course: { distance_name: '5K', gpx: makeCourse(5000, wpt('Aid 1', { along: 1000, distance: 1000 }) + place('Big Tent', 'water aid', 1, 2)) } }))
        await waitFor(() => expect(pins()).toHaveLength(3))
        expect(maps.markers).toHaveLength(3)
    })

    it('shows the course before the race', async () => {
        show(response(null))
        expect(await screen.findByText('Course')).toBeInTheDocument()
        await waitFor(() => expect(pins()).toHaveLength(3))
        expect(runner()).toBeUndefined()
        expect(maps.lines).toHaveLength(1)
        expect(chartParts()).toEqual([0, 100])
        expect(screen.queryByText(/^Estimate/)).not.toBeInTheDocument()
    })

    it('says how high the spot being pointed at is, and shows it on the map', async () => {
        show(response([start, aid, finish]))
        const chart = await screen.findByRole('slider', { name: 'Elevation along the course' })
        expect(screen.getByText(/m up, .* m down/)).toBeInTheDocument()
        await waitFor(() => expect(pins()).toHaveLength(3))
        fireEvent.keyDown(chart, { key: 'ArrowRight' })
        expect(screen.getByText('0.10 km, 6 m')).toBeInTheDocument()
        expect(maps.markers.some(x => x.element.classList.contains('course-pointed'))).toBe(true)
        fireEvent.blur(chart)
        expect(screen.queryByText('0.10 km, 6 m')).not.toBeInTheDocument()
        expect(maps.markers.some(x => x.element.classList.contains('course-pointed'))).toBe(false)
    })

    it('leaves out the elevation when the heights are not known', async () => {
        show(response([start, aid, finish], { course: { distance_name: '5K', gpx: makeCourse(5000) } }))
        expect(await screen.findByText('Course')).toBeInTheDocument()
        expect(screen.queryByText('Elevation')).not.toBeInTheDocument()
    })

    it('shows nothing without a course, or when it cannot be read', async () => {
        for (const course of [undefined, { distance_name: '5K', gpx: 'broken' }]) {
            show(response([start, aid, finish], { course }))
            expect((await screen.findAllByText('Partial Times')).length).toBeGreaterThan(0)
            expect(screen.queryByText('Course')).not.toBeInTheDocument()
        }
    })

    it('keeps the rest of the page when the browser cannot draw maps', async () => {
        show(response([start, aid, finish]))
        maps.broken = true
        expect(await screen.findByText("This browser can't show the map.")).toBeInTheDocument()
        expect(screen.getByText('Elevation')).toBeInTheDocument()
        expect(screen.getByText('Partial Times')).toBeInTheDocument()
    })

    it('says when they should be at the next timing point', async () => {
        installMockEventSource()
        // 4 km at 300 s a km is 1200 s, so they're a little late
        show(response([start, { ...aid, local_time: ago(1300) }]))
        expect(await screen.findByText('They should be at the next timing point any time now.')).toBeInTheDocument()
        expect(screen.getByText(/^Estimate based on Aid 1 at/)).toBeInTheDocument()
    })

    it('draws the elevation for every time through a loop', async () => {
        const loop = makeCourse(5000, wpt('Loop', { along: 3000, distance: 1000, loop: 1, start: 2000, times: 3 }), '0 100 50 50 20 10')
        show(response([start, aid, finish], { course: { distance_name: '5K', gpx: loop }, distance: { name: '5K', certification: '', distance_value: 7, distance_unit: 'km' }, segments: [makeSegment('Aid 1', 1000), makeSegment('Finish', 7000)] }))
        const chart = await screen.findByRole('slider', { name: 'Elevation along the course' })
        expect(chart).toHaveAttribute('aria-valuemax', '7000')
        // they've finished
        expect(chartParts()).toEqual([100, 0])
        expect(chart.querySelectorAll('.course-chart-done .course-chart-loop')).toHaveLength(3)
        expect(chart.querySelectorAll('.course-chart-done .course-chart-course')).toHaveLength(2)
        const paths = Array.from(chart.querySelectorAll('.course-chart-done .course-chart-line')).map(x => x.getAttribute('d')!)
        // they follow each other all the way across
        for (let i = 1; i < paths.length; i++) {
            expect(paths[i].slice(1).split(' L')[0]).toBe(paths[i - 1].split(' L').pop())
        }
        expect(paths[4].split(' L').pop()).toMatch(/^1000.0,/)
    })

    it('does not name anonymous runners', async () => {
        installMockEventSource()
        show(response([start, aid], { person: { bib: '100', first: 'Jane', last: 'Doe', gender: 'F', anonymous: true, distance: '5K', age: 33 } }))
        expect((await screen.findByText(/^Estimate based on/)).parentElement!.parentElement).toHaveTextContent(/^Runner is about/)
        expect(screen.getByText(/Runner is about/)).toBeInTheDocument()
        expect(screen.queryByText(/Jane/)).not.toBeInTheDocument()
    })

    it.each([
        ['someone who dropped out', [makeTimeResult({ finish: true, type: 30 })]],
        ['someone still running', [aid]],
        ['someone without results', null],
    ])('has no certificate for %s', async (_, results) => {
        routeFetch({ '/results/bib': response(results) })
        renderAt('/results/test-race/2020/100', '/:page/:slug/:year/:bib', <Person />)
        expect(await screen.findByText('Jane Doe')).toBeInTheDocument()
        expect(screen.queryByAltText(/Jane Doe/)).not.toBeInTheDocument()
    })
})
