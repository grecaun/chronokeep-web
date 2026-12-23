import { describe, expect, it } from 'vitest'
import { compareRankedFirst, isNotRanked, RESULT_TYPE_NOT_RANKED, splitFinishedEntries } from './ResultType'

describe('isNotRanked', () => {
    it('is only true for the not ranked type', () => {
        expect(isNotRanked({ type: RESULT_TYPE_NOT_RANKED })).toBe(true)
        expect(isNotRanked({ type: 0 })).toBe(false)
        expect(isNotRanked({ type: 12 })).toBe(false)
    })
})

describe('compareRankedFirst', () => {
    const ranked = { type: 0 }
    const early = { type: 11 }
    const notRanked = { type: RESULT_TYPE_NOT_RANKED }

    it('puts ranked results first', () => {
        expect(compareRankedFirst(ranked, notRanked)).toBeLessThan(0)
        expect(compareRankedFirst(notRanked, early)).toBeGreaterThan(0)
    })

    it('leaves results of the same kind for the time to sort', () => {
        expect(compareRankedFirst(ranked, early)).toBe(0)
        expect(compareRankedFirst(notRanked, notRanked)).toBe(0)
    })
})

describe('splitFinishedEntries', () => {
    const lap = { type: 0, distance_type: 'time' }
    const dnf = { type: 30, distance_type: 'time' }
    it('takes out the DNFs of time based races only', () => {
        const other = { type: 30, distance_type: 'distance' }
        expect(splitFinishedEntries({ '12 Hour': [lap, dnf], '5K': [other] }, 'mixed'))
            .toEqual({ shown: { '12 Hour': [lap], '5K': [other] }, finished: [dnf] })
    })
    it("goes by the event when results don't say", () => {
        expect(splitFinishedEntries({ a: [{ type: 30 }] }, 'time').finished).toHaveLength(1)
        expect(splitFinishedEntries({ a: [{ type: 30 }] }, 'distance').finished).toHaveLength(0)
        // a DNS is shown
        expect(splitFinishedEntries({ a: [{ type: 31 }] }, 'time').finished).toHaveLength(0)
    })
})
