import { describe, expect, it } from 'vitest'
import { distanceType } from './DistanceType'

describe('distanceType', () => {
    it('uses the event type for every distance of an event that is not mixed', () => {
        expect(distanceType('time', [{ distance_type: 'distance' }])).toBe('time')
        expect(distanceType('backyardultra', undefined)).toBe('backyardultra')
    })

    it('uses the type the results of a mixed distance have', () => {
        expect(distanceType('mixed', [{ distance_type: 'time' }, { distance_type: 'time' }])).toBe('time')
        expect(distanceType('mixed', [{ distance_type: 'distance' }])).toBe('distance')
    })

    it('shows a mixed distance whose results do not say as distance based', () => {
        expect(distanceType('mixed', [{}, { distance_type: '' }])).toBe('distance')
        expect(distanceType('mixed', [])).toBe('distance')
        expect(distanceType('mixed', undefined)).toBe('distance')
    })

    it('skips results that do not say to find one that does', () => {
        expect(distanceType('mixed', [{}, { distance_type: 'time' }])).toBe('time')
    })
})
