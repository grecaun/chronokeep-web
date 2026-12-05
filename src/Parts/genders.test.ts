import { describe, expect, it } from 'vitest'
import { genderChoices } from './genders'
import { Participant } from '../Interfaces/types'

function withGenders(...genders: string[]): Participant[] {
    return genders.map((gender, i) => ({ id: `${i}`, bib: '', first: 'A', last: 'B', birthdate: '', gender: gender, age_group: '', distance: '5K', anonymous: false, sms_enabled: false, mobile: '', apparel: '' }))
}

describe('genderChoices', () => {
    it('offers Man and Woman when everyone is a man or a woman', () => {
        expect(genderChoices(withGenders('Man', 'woman', ' WOMAN '))).toEqual(['Man', 'Woman', 'Non-Binary'])
    })

    it('ignores blanks and non-binary entrants when deciding', () => {
        expect(genderChoices(withGenders('Man', '', 'Non-Binary', 'X'))).toEqual(['Man', 'Woman', 'Non-Binary'])
    })

    it('offers Male and Female otherwise', () => {
        expect(genderChoices(withGenders('Man', 'F'))).toEqual(['Male', 'Female', 'Non-Binary'])
        expect(genderChoices(withGenders('Male', 'Female'))).toEqual(['Male', 'Female', 'Non-Binary'])
        expect(genderChoices(withGenders('', 'Non-Binary'))).toEqual(['Male', 'Female', 'Non-Binary'])
        expect(genderChoices([])).toEqual(['Male', 'Female', 'Non-Binary'])
    })
})
