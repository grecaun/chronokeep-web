import { describe, expect, it } from 'vitest'
import { certificateLines } from './certificateImage'

// every character is half as wide as it is tall
const measure = (text: string, size: number) => text.length * size / 2
const details = { name: 'Jane Doe', event: '2024 Race', time: '20:00', date: 'May 5, 2024', certification: '' }

describe('certificateLines', () => {
    it('uses the full sizes when everything fits', () => {
        expect(certificateLines(details, measure).map(({ text, size }) => [text, size])).toEqual([
            ['Jane Doe', 60],
            ['finished the 2024 Race with a time of', 30],
            ['20:00', 60],
            ['on this day of May 5, 2024', 30],
        ])
    })

    it('adds the course certification', () => {
        expect(certificateLines({ ...details, certification: 'WA-123' }, measure)[4].text).toBe('Course Certification: WA-123')
    })

    it('shrinks a long name to stay on one line', () => {
        const [name, next] = certificateLines({ ...details, name: 'Maximiliana Featherstonehaugh' }, measure)
        expect(name.text).toBe('Maximiliana Featherstonehaugh')
        expect(name.size).toBeLessThan(60)
        expect(measure(name.text, name.size)).toBeLessThanOrEqual(600)
        expect(next.text).toMatch(/^finished/)
    })

    it('wraps a long event without losing any of it', () => {
        const event = '2024 Annual Very Long Named Memorial Trail Run and Festival of the Mountains Half Marathon'
        const lines = certificateLines({ ...details, event }, measure).slice(1, -2)
        expect(lines).toHaveLength(2)
        expect(lines.map(line => line.text).join(' ')).toBe(`finished the ${event} with a time of`)
    })

    it('stops shrinking a word that never fits', () => {
        expect(certificateLines({ ...details, name: 'x'.repeat(200) }, measure)[0].size).toBe(32)
    })
})
