import { TimeResult } from '../Interfaces/types'

/** Where an age group goes in a list: "Under" groups, then by starting age, then "Over" groups, then groups with their own names. */
function order(group: string): number {
    if (group.startsWith('Under')) {
        return -1
    }
    if (group.startsWith('Over')) {
        return 1000
    }
    const start = parseInt(group, 10)
    return Number.isNaN(start) ? 2000 : start
}

/** Puts age groups youngest first. */
export function compareAgeGroups(a: string, b: string): number {
    return order(a) - order(b) || a.localeCompare(b)
}

/** Awards groups in the order they're shown: the ones that aren't age groups as they are, then the age groups, youngest first. */
export function sortedAwardGroups(groups: string[]): string[] {
    const others = ["Overall", "Masters", "Grand Masters"]
    return [
        ...groups.filter(group => others.includes(group)),
        ...groups.filter(group => !others.includes(group)).sort(compareAgeGroups),
    ]
}

/** The age groups in the results, youngest first. People without an age group aren't a group of their own. */
export function sortedAgeGroups(results: TimeResult[]): string[] {
    const groups = new Set(results.map(result => result.age_group).filter(group => group.trim().length > 0))
    return Array.from(groups).sort(compareAgeGroups)
}
