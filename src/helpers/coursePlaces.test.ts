import { describe, expect, it } from 'vitest'
import { KINDS, readPlaces } from './coursePlaces'
import { readCourse } from './course'
import { makeCourse, place, wpt } from '../test/course'

describe('readPlaces', () => {
    it('goes by the type that matters most and lists the rest', () => {
        const [aid, lot] = readPlaces(makeCourse(5000, place('Aid Station', 'restroom aid spectator', 1, 2) + place(' Lot B ', 'parking')))
        expect(aid).toEqual({ name: 'Aid Station', also: 'Restroom, Spectator Spot', place: [2, 1], kind: KINDS[0] })
        expect([lot.name, lot.also, lot.kind.key]).toEqual(['Lot B', 'Parking', 'parking'])
    })

    it('is other when the type is new and named for what is there without a name', () => {
        const places = readPlaces(makeCourse(5000, place('Slide', 'fun') + place('', 'water medical') + place('Narrow Bridge', 'nospectators') + place('', 'parking checkin')))
        expect(places.map(x => [x.name, x.also, x.kind.key])).toEqual([['Slide', '', 'other'], ['Medical', 'Water', 'medical'], ['Narrow Bridge', 'No Spectators', 'nospectators'], ['Check-In', 'Parking', 'checkin']])
    })

    it('leaves out segments and places that are not anywhere', () => {
        const gpx = makeCourse(5000, wpt('Aid 1', { along: 1000, distance: 1000 }) + place('Lost', 'aid', NaN, 0) + place('Tent', 'aid'))
        expect(readPlaces(gpx).map(x => x.name)).toEqual(['Tent'])
        // they aren't timing points either
        expect(readCourse(gpx)!.pins.map(x => x.name)).toEqual(['Aid 1'])
        expect(readPlaces('not a course')).toEqual([])
    })
})
