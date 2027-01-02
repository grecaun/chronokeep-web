import { useEffect, useState } from "react";
import { Segment, TimeResult } from "../Interfaces/types";
import { unfinishedSegments } from "../helpers/segmentOrder";

/** Fetches an event year's segments. */
async function fetchSegments(slug: string, year: string): Promise<Segment[]> {
    const response = await fetch(import.meta.env.VITE_CHRONOKEEP_API_URL + 'segments', {
        method: 'POST',
        body: JSON.stringify({ slug: slug, year: year }),
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + import.meta.env.VITE_CHRONOKEEP_ACCESS_TOKEN
        }
    });
    if (response.status !== 200) {
        throw new Error(`The segments couldn't be fetched (${response.status}).`);
    }
    // null when there aren't any
    return (await response.json() as { segments: Segment[] | null }).segments ?? [];
}

/**
 * Gets an event year's segments, which say how far along people who are still out are. They're only fetched when someone
 * is, and again when someone's read at one that hasn't been seen before. There aren't any until then.
 */
export function useSegments(slug: string | undefined, year: string | undefined, results: TimeResult[]): Segment[] {
    const [found, setFound] = useState<{ race: string, segments: Segment[] }>({ race: '', segments: [] });
    const race = `${slug ?? ''}/${year ?? ''}`;
    const names = unfinishedSegments(results).join('|');
    useEffect(() => {
        if (!slug || !year || names === '') {
            return;
        }
        let cancelled = false;
        fetchSegments(slug, year).then(segments => {
            if (cancelled === false) {
                setFound({ race: `${slug}/${year}`, segments });
            }
        }).catch(error => {
            // people are still listed without them, by their places
            console.error("There was an error getting the segments!", error);
        });
        return () => {
            cancelled = true;
        };
    }, [slug, year, names]);
    return found.race === race ? found.segments : [];
}
