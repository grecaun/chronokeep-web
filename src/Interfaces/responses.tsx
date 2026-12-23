import { Account, CertDistance, CourseGpx, Event, EventYear, Key, Participant, Person, ResultsParticipant, Segment, TimeResult, UserAccount } from "./types";

export interface ModifyKeyResponse {
    key: Key
}

export interface GetKeysResponse {
    keys: Key[]
}

export interface GetAccountResponse {
    account: Account
    keys: Key[]
    events: Event[] | null
    linked: Account[] | null
}

export interface GetAllAccountsResponse {
    accounts: Account[]
}

export interface ModifyAccountResponse {
    account: Account
}

export interface GetUserAccountResponse {
    account: UserAccount
}

export interface GetAllUserAccountsResponse {
    accounts: UserAccount[]
}

export interface GetAccountLinksResponse {
    links: { main: string, sub: string }[]
}

export interface ErrorResponse {
    message: string
}

export interface ErrorWithStatus {
    message: string
    status: number
}

export class StatusError extends Error implements ErrorWithStatus {
    status: number

    constructor(message: string, status: number) {
        super(message)
        this.name = 'StatusError'
        this.status = status
    }
}

export interface EventYearResponse {
    event: Event
    event_year: EventYear
}

export interface GetEventsWithYearsResponse {
    events: { event: Event, years: EventYear[] | null }[] | null
}

export interface EventYearsResponse {
    years: EventYear[]
}

export interface GetEventsResponse {
    events: Event[]
}

export interface GetEventResponse {
    event: Event
    event_years: EventYear[]
    year: EventYear | null
    results: { [index: string]: TimeResult[] }
    participants: ResultsParticipant[]
    distances: CertDistance[] | null
}

export interface ModifyEventResponse {
    event: Event
}

export interface GetParticipantsResponse {
    participants: Person[]
}

export interface GetResultsResponse extends GetEventResponse {
    count: number
    years: EventYear[]
    event_year: EventYear
}

export interface GetMultiResultsResponse {
    event: Event
    results: { [index: string]: { [index: string]: TimeResult[] } }
}

export interface AddResultsResponse {
    count: number
}

export interface GetBibResultsResponse {
    event: Event
    year: EventYear
    results: TimeResult[] | null
    person: Person
    single_distance: boolean
    segments: Segment[] | null
    distance: CertDistance | null
    // only there when it's asked for and the distance has one
    course?: CourseGpx
}

export interface GetCheckinParticipantsResponse {
    event: Event
    year: EventYear
    participants: Participant[]
}

export interface AddCheckinParticipantResponse {
    participant: Participant
    updated_participants: Participant[] | null
}