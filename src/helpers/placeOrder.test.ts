import { describe, expect, it } from 'vitest'
import { makeTimeResult } from '../test/helpers'
import { RankingType, TimeResult } from '../Interfaces/types'
import { comparePlaceOrder, placeOrder, placesHidden, rankedBy } from './placeOrder'

const hidden = { ranking: 0, age_ranking: 0, gender_ranking: 0 }

function finish(bib: string, seconds: number, chip_seconds: number, overrides: Partial<TimeResult> = {}): TimeResult {
    return makeTimeResult({ bib, seconds, chip_seconds, ...hidden, ...overrides })
}

function lap(bib: string, occurence: number, seconds: number, overrides: Partial<TimeResult> = {}): TimeResult {
    return finish(bib, seconds, seconds, { occurence, ...overrides })
}

/** The bibs in order, checking that the order doesn't depend on how the results came. */
function bibs(results: TimeResult[], type: string, ranking: RankingType): string[] {
    const order = (list: TimeResult[]) => [...placeOrder(list, type, ranking)].sort((a, b) => a[1] - b[1]).map(([bib]) => bib)
    const output = order(results)
    expect(order([...results].reverse())).toEqual(output)
    return output
}

describe('placesHidden', () => {
    it('is when nobody who finished has a place', () => {
        expect(placesHidden([finish('1', 100, 100), finish('2', 110, 110)])).toBe(true)
        expect(placesHidden([finish('1', 100, 100, { ranking: 1 }), finish('2', 110, 110)])).toBe(false)
    })

    it("isn't when nobody would have a place", () => {
        expect(placesHidden([])).toBe(false)
        expect(placesHidden([
            finish('1', 100, 100, { finish: false }), finish('2', 0, 0, { type: 30 }), finish('3', 0, 0, { type: 31 }), finish('4', 100, 100, { type: 15 }),
        ])).toBe(false)
    })
})

describe('rankedBy', () => {
    it.each([
        [RankingType.Gun, false, RankingType.Gun],
        [RankingType.Gun, true, RankingType.Chip],
        [RankingType.Chip, false, RankingType.Chip],
        [RankingType.Chip, true, RankingType.Gun],
        [RankingType.Mixed, false, RankingType.Mixed],
        [RankingType.Mixed, true, RankingType.Chip],
    ])('ranking %s with the box checked %s is %s', (ranking, switched, expected) => {
        expect(rankedBy(ranking, switched)).toBe(expected)
    })
})

describe('placeOrder', () => {
    const finishers = [
        finish('1', 100, 99), finish('2', 101, 98), finish('3', 102, 97), finish('4', 103, 60), finish('5', 104, 50),
    ]

    it('goes by the time the event is ranked by', () => {
        expect(bibs(finishers, 'distance', RankingType.Gun)).toEqual(['1', '2', '3', '4', '5'])
        expect(bibs(finishers, 'distance', RankingType.Chip)).toEqual(['5', '4', '3', '2', '1'])
    })

    it('puts the top three by clock time ahead of everyone else by chip time', () => {
        expect(bibs(finishers, 'distance', RankingType.Mixed)).toEqual(['1', '2', '3', '5', '4'])
        expect(bibs(finishers.slice(0, 2), 'distance', RankingType.Mixed)).toEqual(['1', '2'])
    })

    it('keeps everyone tied for third at the top', () => {
        const tied = [...finishers.slice(0, 3), finish('4', 102, 98), finish('5', 104, 50)]
        const order = placeOrder(tied, 'distance', RankingType.Mixed)
        expect(order.get('5')).toBe(4)
    })

    it('goes by milliseconds when the seconds are the same', () => {
        const close = [finish('1', 100, 90, { milliseconds: 500, chip_milliseconds: 100 }), finish('2', 100, 90, { milliseconds: 400, chip_milliseconds: 200 })]
        expect(bibs(close, 'distance', RankingType.Gun)).toEqual(['2', '1'])
        expect(bibs(close, 'distance', RankingType.Chip)).toEqual(['1', '2'])
    })

    it("leaves out people who didn't finish or aren't ranked", () => {
        const others = [finish('6', 0, 0, { type: 3 }), finish('7', 0, 0, { type: 31 }), finish('8', 10, 10, { type: 15 }), finish('9', 10, 10, { finish: false })]
        expect(bibs([...others, ...finishers], 'distance', RankingType.Gun)).toEqual(['1', '2', '3', '4', '5'])
    })

    it('goes by laps, then the time of the last one', () => {
        const laps = [lap('1', 1, 600), lap('1', 2, 1300), lap('2', 1, 500), lap('3', 1, 700), lap('3', 2, 1200)]
        expect(bibs(laps, 'time', RankingType.Gun)).toEqual(['3', '1', '2'])
    })

    it('goes by when an hour was finished, not when the next one was started', () => {
        const hours = [
            lap('1', 0, 0), lap('1', 1, 3000), lap('1', 2, 3600), lap('2', 0, 0), lap('2', 1, 2900), lap('3', 0, 0), lap('3', 1, 3100), lap('3', 2, 3600), lap('3', 3, 6500),
        ]
        expect(bibs(hours, 'backyardultra', RankingType.Gun)).toEqual(['3', '2', '1'])
    })
})

describe('comparePlaceOrder', () => {
    const order = new Map([['1', 0], ['2', 1]])
    const [first, second, third, fourth] = ['1', '2', '3', '4'].map(bib => finish(bib, 100, 100))

    it('puts people in order, with anyone who has no spot after them', () => {
        expect(comparePlaceOrder(order, first, second)).toBeLessThan(0)
        expect(comparePlaceOrder(order, second, first)).toBeGreaterThan(0)
        expect(comparePlaceOrder(order, third, second)).toBeGreaterThan(0)
        expect(comparePlaceOrder(order, second, third)).toBeLessThan(0)
    })

    it("doesn't decide anything without an order", () => {
        expect(comparePlaceOrder(order, third, fourth)).toBe(0)
        expect(comparePlaceOrder(undefined, first, second)).toBe(0)
    })
})
