import { Participant } from "../Interfaces/types";

// genderChoices are the genders offered on the check-in page: Man and Woman if everyone given one so far
// is a man or a woman, otherwise Male and Female, and Non-Binary either way. Others can still be typed in.
export function genderChoices(participants: Participant[]): string[] {
    const given = participants
        .map(part => (part.gender ?? '').trim().toLocaleLowerCase())
        .filter(gender => gender.length > 0 && gender !== 'non-binary' && gender !== 'nonbinary' && gender !== 'x');
    let output = ['Male', 'Female', 'Non-Binary'];
    if (given.length > 0 && given.every(gender => gender === 'man' || gender === 'woman')) {
        output = ['Man', 'Woman', 'Non-Binary'];
    }
    return output;
}

// shortGender is a gender the way the results tables show it: W, F, M or X, or the first two letters of
// any other. It's blank for someone who didn't give one, who doesn't have a gender or age group place.
export function shortGender(gender: string): string {
    let output = gender.trim().toLocaleUpperCase();
    if (output === 'NON-BINARY' || output === 'NON BINARY' || output === 'NONBINARY') {
        output = 'X';
    }
    if (output === 'NOT SPECIFIED') {
        output = '';
    }
    output = output.substring(0, 2);
    if (output === 'U' || output === 'O' || output === 'UN' || output === 'OT' || output === 'NS') {
        output = '';
    }
    if (output === 'WO') {
        output = 'W';
    }
    if (output === 'FE') {
        output = 'F';
    }
    if (output === 'MA') {
        output = 'M';
    }
    return output;
}
