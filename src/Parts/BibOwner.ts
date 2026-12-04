import { Participant } from "../Interfaces/types";

// bibs are compared without surrounding spaces or case, the same way the server compares them
export function normalizeBib(bib: string): string {
    return bib.trim().toLocaleLowerCase();
}

/**
 * Builds a lookup of bib to the participant using it. Participants without a bib are skipped.
 */
export function buildBibMap(parts: Participant[]): Map<string, Participant> {
    const output = new Map<string, Participant>();
    for (const part of parts) {
        const bib = normalizeBib(part.bib ?? "");
        if (bib.length > 0 && output.has(bib) === false) {
            output.set(bib, part);
        }
    }
    return output;
}

/**
 * Finds whoever else already has a bib.
 * @param bibs lookup from buildBibMap
 * @param bib the bib being assigned
 * @param id the participant getting the bib, so they don't conflict with themselves ("" for someone new)
 * @returns the other participant, or null if the bib is free
 */
export function bibOwner(bibs: Map<string, Participant>, bib: string, id: string): Participant | null {
    let output: Participant | null = null;
    const key = normalizeBib(bib ?? "");
    if (key.length > 0) {
        const other = bibs.get(key);
        if (other !== undefined && other.id !== id) {
            output = other;
        }
    }
    return output;
}

export function bibTakenMessage(bib: string, other: Participant): string {
    return `Bib ${bib.trim()} is already assigned to ${other.first} ${other.last}.`;
}
