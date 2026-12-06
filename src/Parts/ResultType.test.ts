import { describe, expect, it } from 'vitest'
import { compareRankedFirst, isNotRanked, RESULT_TYPE_NOT_RANKED } from './ResultType'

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
