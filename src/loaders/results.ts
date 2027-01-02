import { Params } from "react-router-dom";
import { ResultsState } from "../Interfaces/states";
import { ErrorResponse, GetResultsResponse } from "../Interfaces/responses";
import { useEffect, useMemo, useRef, useState } from "react";
import { EventYear, RankingType } from "../Interfaces/types";
import { useLiveUpdates, useWatchResults } from "./live";
import { recentChanges } from "../helpers/recentChanges";
import { splitFinishedEntries } from "../helpers/resultType";
import { useFreshResults } from "./freshResults";
import { eventDay, todayString } from "../helpers/dateString";

/** Fetches an event year's results, returning the parts of the page state they fill in. */
async function fetchResults(slug: string | undefined, year: string | undefined): Promise<Partial<ResultsState>> {
    const update: Partial<ResultsState> = {};
    const BASE_URL = import.meta.env.VITE_CHRONOKEEP_API_URL;
    const requestOptions = {
        method: 'POST',
        body: JSON.stringify({ slug: slug, year: year }),
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + import.meta.env.VITE_CHRONOKEEP_ACCESS_TOKEN
        }
    }
    await fetch(BASE_URL + 'results', requestOptions)
        .then(response => {
            update.status = response.status;
            if (response.status !== 200) {
                update.error = true;
            }
            return response.json();
        })
        .then(data => {
            if (Object.prototype.hasOwnProperty.call(data, 'count')) {
                const dta = data as GetResultsResponse
                update.count = dta.count
                update.event = dta.event
                update.years = dta.years
                const { shown, finished } = splitFinishedEntries(dta.results, dta.event.type)
                update.results = shown
                update.finished = finished
                update.year = dta.event_year
                update.default_ranking_type = RankingType.Gun
                if (dta.event_year.ranking_type === "chip") {
                    update.default_ranking_type = RankingType.Chip
                } else if (dta.event_year.ranking_type === "mixed") {
                    update.default_ranking_type = RankingType.Mixed
                }
                update.distances = dta.distances
            } else {
                const err = data as ErrorResponse
                update.error = true
                update.message = err.message
            }
            update.loading = false
        })
        .catch(error => {
            update.error = true
            console.error("There was an error!", error)
        });
    return update;
}

/**
 * Fetches the results to show when a link doesn't say which year. That's the newest one, unless it hasn't happened yet
 * and doesn't have any entries. Then it's the newest that has happened, if there is one.
 */
async function fetchNewestResults(slug: string | undefined): Promise<Partial<ResultsState>> {
    const newest = await fetchResults(slug, undefined);
    const hasHappened = (year: EventYear) => eventDay(year.date_time, year.time_zone) <= todayString(year.time_zone);
    if (newest.error || !newest.year || newest.count !== 0 || hasHappened(newest.year)) {
        return newest;
    }
    const happened = (newest.years ?? [])
        .filter(hasHappened)
        .sort((a, b) => Date.parse(b.date_time) - Date.parse(a.date_time));
    if (happened.length < 1) {
        return newest;
    }
    const output = await fetchResults(slug, happened[0].year);
    return output.error ? newest : output;
}

/** Fetches the results a page shows, for the year in its link if there is one. */
function fetchPage(slug: string | undefined, year: string | undefined, skipEmptyYear: boolean): Promise<Partial<ResultsState>> {
    return skipEmptyYear && year === undefined ? fetchNewestResults(slug) : fetchResults(slug, year);
}

/**
 * Loads an event year's results. While the race might be live (see mightBeLive), the
 * results are fetched again whenever the API says they changed, unless `watchLive` is false.
 * With `skipEmptyYear`, a link without a year skips one that's still to come and empty (see fetchNewestResults).
 */
export function ResultsLoader(params: Params<string>, page: string, watchLive = true, skipEmptyYear = false): {
    state: ResultsState,
    setState: React.Dispatch<React.SetStateAction<ResultsState>>,
    /** Results that just changed in a live refresh, for the tables to tint (see useFreshResults). */
    fresh: ReadonlyMap<string, number>,
} {
    const [state, setState] = useState<ResultsState>({
        page: page,
        count: 0,
        event: null,
        years: [],
        year: null,
        results: {},
        finished: [],
        status: 0,
        loading: true,
        error: false,
        message: null,
        search: "",
        sort_by: 0,
        selected: { value: 0, label: "Sort by Ranking" },
        rank_by_selected: false,
        default_ranking_type: RankingType.Gun,
        distances: null,
    });
    // Counts fetches so only the newest one's results are used.
    const latestFetch = useRef(0);
    // The results on screen, to compare a live refresh with.
    const shownResults = useRef(state.results);
    shownResults.current = state.results;
    const { fresh, mark } = useFreshResults();
    useEffect(() => {
        let cancelled = false;
        // also makes any background refresh still running for the old slug or year stale
        const fetchId = ++latestFetch.current;
        setState(prev => ({ ...prev, loading: true, error: false, message: null }));
        fetchPage(params.slug, params.year, skipEmptyYear).then(update => {
            if (!cancelled && fetchId === latestFetch.current) {
                setState(prev => ({ ...prev, ...update }));
            }
        }).catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [params.slug, params.year, skipEmptyYear]);

    // Fetch again in the background when the results change. Only the results are
    // replaced, so the page keeps its search, sort, and other choices, and a failed
    // fetch leaves the results already on screen.
    const refresh = () => {
        const fetchId = ++latestFetch.current;
        fetchPage(params.slug, params.year, skipEmptyYear).then(update => {
            if (fetchId === latestFetch.current && !update.error) {
                if (update.results) {
                    mark(Object.values(shownResults.current).flat(), Object.values(update.results).flat());
                }
                setState(prev => ({ ...prev, ...update }));
            }
        }).catch(() => {});
    };
    const watching = useWatchResults([...Object.values(state.results).flat(), ...state.finished], state.year, `${params.slug ?? ''}/${state.year?.year ?? ''}`);
    const live = watchLive && !state.loading && !state.error && state.year !== null && watching;
    // the latest reads, listed under the live badge
    const slug = state.event?.slug ?? params.slug ?? '';
    const year = state.year?.year ?? params.year ?? '';
    const rankByChip = state.default_ranking_type === RankingType.Chip;
    const recent = useMemo(
        () => live ? recentChanges(Object.values(state.results).flat(), slug, year, rankByChip) : undefined,
        [live, state.results, slug, year, rankByChip],
    );
    useLiveUpdates(params.slug, state.year?.year, live, refresh, recent);
    return { state, setState, fresh };
}
