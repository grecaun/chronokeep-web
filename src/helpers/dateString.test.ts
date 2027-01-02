import { afterEach, describe, expect, it, vi } from 'vitest'
import DateString, { eventDay, raceDays, todayString } from './dateString'

describe('DateString', () => {
    afterEach(() => { vi.unstubAllEnvs() })

    it('formats an ISO date time', () => {
        expect(DateString('2024-07-04T08:30:00Z')).toBe('July 4, 2024')
    })

    it('formats a plain date', () => {
        expect(DateString('2023-01-09')).toBe('January 9, 2023')
        expect(DateString('2023-12-31')).toBe('December 31, 2023')
    })

    it('returns an empty string when the date is malformed', () => {
        expect(DateString('')).toBe('')
        expect(DateString('2024-07')).toBe('')
        expect(DateString('not a date')).toBe('')
    })

    it('shows a start time on the day it is for the viewer', () => {
        vi.stubEnv('TZ', 'America/Los_Angeles')
        expect(DateString('2024-07-05T00:30:00Z')).toBe('July 4, 2024')
        expect(DateString('2025-01-01T01:00:00Z')).toBe('December 31, 2024')
        expect(DateString('2024-07-04T17:30:00-07:00')).toBe('July 4, 2024')
        vi.stubEnv('TZ', 'America/New_York')
        expect(DateString('2024-07-05T00:30:00Z')).toBe('July 4, 2024')
    })

    it('keeps a day without a start time the same for everyone', () => {
        for (const zone of ['Pacific/Honolulu', 'America/Los_Angeles', 'America/New_York', 'Europe/London']) {
            vi.stubEnv('TZ', zone)
            // midnight in New York, Los Angeles in winter, and Los Angeles as the API could also write it
            expect(DateString('2024-07-04T04:00:00Z'), zone).toBe('July 4, 2024')
            expect(DateString('2024-12-04T08:00:00Z'), zone).toBe('December 4, 2024')
            expect(DateString('2024-07-04T00:00:00-07:00'), zone).toBe('July 4, 2024')
            expect(eventDay('2024-07-04'), zone).toBe('2024-07-04')
        }
    })

    it('keeps the day of an old event that was saved without a time zone', () => {
        for (const zone of ['Pacific/Honolulu', 'America/Los_Angeles', 'America/New_York', 'Europe/London']) {
            vi.stubEnv('TZ', zone)
            expect(DateString('2022-06-04T00:00:00Z'), zone).toBe('June 4, 2022')
        }
        // newer ones have one, so this is 5 PM the day before
        vi.stubEnv('TZ', 'America/Los_Angeles')
        expect(DateString('2026-06-05T00:00:00Z')).toBe('June 4, 2026')
    })

    it('shows the day where the race is when its time zone is known', () => {
        for (const zone of ['Pacific/Honolulu', 'America/Los_Angeles', 'Europe/London', 'Asia/Tokyo']) {
            vi.stubEnv('TZ', zone)
            // 7 PM and midnight in New York, and midnight in Tokyo, which is the day before in UTC
            expect(DateString('2024-07-04T23:00:00Z', 'America/New_York'), zone).toBe('July 4, 2024')
            expect(DateString('2024-07-04T04:00:00Z', 'America/New_York'), zone).toBe('July 4, 2024')
            expect(DateString('2024-07-03T15:00:00Z', 'Asia/Tokyo'), zone).toBe('July 4, 2024')
            expect(raceDays('2024-07-03T15:00:00Z', 2, 'Asia/Tokyo'), zone).toEqual({ first: '2024-07-04', last: '2024-07-05' })
        }
    })

    it('does without a time zone that is missing or unknown', () => {
        vi.stubEnv('TZ', 'America/Los_Angeles')
        for (const unknown of [undefined, '', 'Nowhere/Town']) {
            expect(DateString('2024-07-05T00:30:00Z', unknown)).toBe('July 4, 2024')
        }
    })

    it("gives today's date where the race is", () => {
        vi.useFakeTimers({ now: Date.UTC(2026, 5, 15, 2) })
        vi.stubEnv('TZ', 'Europe/London')
        expect(todayString()).toBe('2026-06-15')
        expect(todayString('America/Los_Angeles')).toBe('2026-06-14')
        expect(todayString('Nowhere/Town')).toBe('2026-06-15')
        vi.useRealTimers()
    })
})
