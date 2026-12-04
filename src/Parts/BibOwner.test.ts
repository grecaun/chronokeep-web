import { describe, expect, it } from 'vitest';
import { Participant } from '../Interfaces/types';
import { bibOwner, bibTakenMessage, buildBibMap } from './BibOwner';
import { mergeParticipants } from '../loaders/checkin';

function part(id: string, bib: string, first: string, last: string, updated_at?: number): Participant {
    return {
        id, bib, first, last, updated_at,
        birthdate: '1/1/1990', gender: '', age_group: '', distance: '5K',
        anonymous: false, sms_enabled: false, mobile: '', apparel: '',
    };
}

describe('bibOwner', () => {
    const parts = [part('a', '12', 'Ann', 'Lee'), part('b', '', 'Bo', 'Ray'), part('c', ' 7A ', 'Cy', 'Ng')];
    const bibs = buildBibMap(parts);

    it('finds who else has a bib', () => {
        expect(bibOwner(bibs, '12', 'b')?.id).toBe('a');
        expect(bibOwner(bibs, '12', '')?.id).toBe('a');
    });

    it('ignores spaces and case like the server does', () => {
        expect(bibOwner(bibs, '7a', '')?.id).toBe('c');
        expect(bibOwner(bibs, ' 12 ', '')?.id).toBe('a');
    });

    it('does not count a participant against their own bib', () => {
        expect(bibOwner(bibs, '12', 'a')).toBeNull();
    });

    it('never treats an empty bib as taken', () => {
        expect(bibOwner(bibs, '', 'a')).toBeNull();
        expect(bibOwner(bibs, '   ', '')).toBeNull();
    });

    it('says who has the bib', () => {
        expect(bibTakenMessage(' 12 ', parts[0])).toBe('Bib 12 is already assigned to Ann Lee.');
    });
});

describe('mergeParticipants', () => {
    it('replaces changed participants, adds new ones, and keeps the list sorted', () => {
        const existing = [part('a', '1', 'Ann', 'Lee', 10), part('b', '', 'Bo', 'Ray', 10)];
        const merged = mergeParticipants(existing, [part('b', '5', 'Bo', 'Ray', 20), part('c', '6', 'Al', 'Ash', 20)]);
        expect(merged.map(p => p.id)).toEqual(['c', 'a', 'b']);
        expect(merged.find(p => p.id === 'b')?.bib).toBe('5');
        expect(existing[1].bib).toBe('');
    });

    it('keeps a newer copy over an older one that arrives late', () => {
        const merged = mergeParticipants([part('a', '9', 'Ann', 'Lee', 30)], [part('a', '1', 'Ann', 'Lee', 20)]);
        expect(merged[0].bib).toBe('9');
    });
});
