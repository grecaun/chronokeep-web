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
