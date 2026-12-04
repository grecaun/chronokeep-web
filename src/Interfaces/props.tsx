import KeyInfo from "../Parts/KeyInfo";
import { Account, Event, EventYear, Key, Participant, SeriesResult, Segment, TimeResult, YTPTimeResult, TeamResult, NorthBendDoubleResult } from "./types";
import { SetURLSearchParams } from "react-router-dom";

export interface PersonResultsProps {
    results: TimeResult[],
    gender: string
}

export interface AccountInfoProps extends PageProps {
    account: Account
    setLoading: () => void
}

export interface ParamProps {
    params: SlugParams
}

export interface SlugParams  {
    slug?: string,
    year?: string,
    bib?: string
}

export interface SearchParamProps extends ParamProps {
    search_params: [URLSearchParams, SetURLSearchParams]
}

export interface ModalProps {
    handleClose: () => void
    show: boolean
    save: () => void
    title: string
    saveText: string
    text: string
    id: string
}

export interface ErrorProps {
    status: number,
    message: string | null
}

export interface PageProps {
    page: string;
}

export interface PNTFTableProps {
    info: { slug: string | undefined, year: string | undefined }
    distance: string
    results: TimeResult[]
    key: number
    show_title: boolean
}

export interface YTPTableProps {
    info: { slug: string | undefined, year: string | undefined }
    distance: string
    results: YTPTimeResult[]
    key: number
    show_title: boolean
}

export interface TeamResultTableProps {
    info: { slug: string | undefined, year: string | undefined }
    distance: string
    results: TeamResult[]
    key: number
    show_title: boolean
}

export interface ResultsTableProps {
    distance: string
    results: TimeResult[]
    key: string | number
    info: { slug: string | undefined, year: string | undefined }
    show_title: boolean
    search: string
    sort_by: number
    rank_by_selected: boolean
    age_group_map: Map<number, string>
    certification: string | undefined
    segment_map: Map<string, Segment>
    /** Results that just changed while live, by freshKey, to tint as they fade in. */
    fresh?: ReadonlyMap<string, number>
}

export interface DoubleResultsTableProps {
    results: TimeResult[]
    key: number
    search: string
    sort_by: number
    distances: string[]
    rank_by_selected: boolean
    age_group_map: Map<number, string>
}

export interface SeriesResultsTableProps {
    name: string
    results: SeriesResult[]
    distances: string[]
    show_title: boolean
    search: string
}

export interface NorthBendDoubleResultsTableProps {
    results: NorthBendDoubleResult[]
    search: string
}

export interface TwoEventResultsTableProps {
    sorted: string[]
    results: Map<string, { [index: string]: TimeResult }>
    distance1: string
    distance2: string
}

export interface CheckinRowProps {
    participant: Participant
    distances: Set<string>
    event: Event
    year: EventYear
    bibs: Map<string, Participant>
    applyUpdates: (parts: Participant[]) => void
    lastUpdate: () => number
}

export interface AddCheckinProps {
    distances: Set<string>
    event: Event
    year: EventYear
    bibs: Map<string, Participant>
    applyUpdates: (parts: Participant[]) => void
    lastUpdate: () => number
}

export interface AwardsProps extends ResultsTableProps {
    numberAG: number
    numberOV: number
    overallInc: boolean
    grandMasters: boolean
    masters: boolean
}

export interface NewKeyProps extends PageProps {
    addKey: (key: Key) => void
}

export interface KeyInfoProps extends NewKeyProps {
    remove: (key: Key, childKey: KeyInfo) => void
    keyItem: Key
}

export interface EventListProps {
    events: Event[]
}

export interface LinkedAccountsProps {
    accounts: Account[]
}