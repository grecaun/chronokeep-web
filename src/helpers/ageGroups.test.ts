import { describe, expect, it } from 'vitest'
import { makeTimeResult } from '../test/helpers'
import { sortedAgeGroups, sortedAwardGroups } from './ageGroups'

describe('sortedAgeGroups', () => {
    const groups = (...names: string[]) => sortedAgeGroups(names.map(age_group => makeTimeResult({ age_group })))

    it('leaves out people without an age group', () => {
        expect(groups('', '30-39', ' ', '30-39')).toEqual(['30-39'])
        expect(groups('')).toEqual([])
    })

    it('goes from youngest to oldest, then groups with their own names', () => {
        const sorted = ['Under 20', '20-29', '30-39', '100-109', 'Over 110', 'Clydesdale', 'Kids']
        expect(groups(...sorted)).toEqual(sorted)
        expect(groups(...[...sorted].reverse())).toEqual(sorted)
    })
})

describe('sortedAwardGroups', () => {
    it('keeps the overall awards first, then goes from youngest to oldest', () => {
        expect(sortedAwardGroups(['Overall', 'Masters', '50-59', 'Over 70', '20-29', 'Under 20', '30-39']))
            .toEqual(['Overall', 'Masters', 'Under 20', '20-29', '30-39', '50-59', 'Over 70'])
    })
})
