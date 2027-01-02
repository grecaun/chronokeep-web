export interface Event {
    name: string
    cert_name: string
    slug: string
    website: string
    image: string
    contact_email: string
    access_restricted: boolean
    type: string
    // null for an event that doesn't have any years
    recent_time: string | null
}

export interface EventYear {
    year: string
    date_time: string
    days_allowed: number
    ranking_type: string
    // where the race is, such as America/New_York; blank or missing when that isn't known
    time_zone?: string
}

export interface TimeResult {
    person_id: string
    bib: string
    first: string
    last: string
    seconds: number
    milliseconds: number
    chip_seconds: number
    chip_milliseconds: number
    gender: string
    occurence: number
    age_group: string
    age: number
    ranking: number
    age_ranking: number
    gender_ranking: number
    finish: boolean
    segment: string
    type: number
    anonymous: boolean
    distance: string
    location: string
    local_time: string
    division: string
    division_ranking: number
    // How the result's distance is scored: "distance", "time" or "backyardultra". Results uploaded before it was
    // sent don't have it.
    distance_type?: string
}

export interface DoubleResult {
    first: string
    last: string
    seconds_one: number
    milliseconds_one: number
    chip_seconds_one: number
    chip_milliseconds_one: number
    seconds_two: number
    milliseconds_two: number
    chip_seconds_two: number
    chip_milliseconds_two: number
    gender: string
    age_group: string
    age: number
    ranking: number
    age_ranking: number
    gender_ranking: number
    anonymous: boolean
    distance_one: string
    distance_two: string
}

export interface YTPTimeResult extends TimeResult {
    cougar_score: number
    combined_score: number
    highest_score: number
    tiger_score: number
    seward_score: number
}

export interface TeamResult {
    name: string
    ranking: number
    points: number
    firstWoman: TimeResult | undefined
    secondWoman: TimeResult | undefined
    thirdResult: TimeResult | undefined
    fourthResult: TimeResult | undefined
}

export interface Key {
    name: string
    value: string
    type: string
    allowed_hosts: string
    valid_until: string | null
}

export interface Account {
    email: string
    name: string
    type: string
}

// Service is an API that accounts can be given access to.
export type Service = 'results' | 'remote'

// UserAccount is an account as the accounts API has it: its name, email and password are shared
// by every API, and access says what type of account it is on each API it can use.
export interface UserAccount {
    id: number
    email: string
    name: string
    // admin is an admin on every API; user only gets what access gives it
    type: string
    locked: boolean
    access: { [service: string]: string } | null
}

export interface Person {
    bib: string
    first: string
    last: string
    gender: string
    anonymous: boolean
    distance: string
    age: number
}

export interface ResultsParticipant {
    bib: string
    first: string
    last: string
    gender: string
    distance: string
    age_group: string
}

export interface CertDistance {
    name: string
    certification: string
    // how long it is, when it was uploaded with the courses
    distance_value?: number
    distance_unit?: string
}

/** The route of a distance, as the GPX file it was drawn as. */
export interface CourseGpx {
    distance_name: string
    gpx: string
}

export interface Participant {
    id: string
    bib: string
    first: string
    last: string
    birthdate: string
    gender: string
    age_group: string
    distance: string
    anonymous: boolean
    sms_enabled: boolean
    mobile: string
    apparel: string
    updated_at?: number
    // checked_in is true once they've been checked in at the race
    checked_in?: boolean
}

export interface Distance {
    name: string
    unit: string
    dist: number
}

export interface AuthTokens {
    access_token: string
    refresh_token: string
}

export interface Segment {
    location: string
    distance_name: string
    name: string
    distance_value: number
    distance_unit: string
    gps: string
    map_link: string
}

export enum RankingType {
    Gun = 1,
    Chip,
    Mixed
}

export interface SeriesDistance {
    year: string
    name: string
    value: number
    type: string
}

export interface Series {
    name: string
    distances: SeriesDistance[]
    best: number
}

export interface SeriesYear {
    display_year: number
    series: Series[]
}

export interface SeriesResult {
    first: string
    last: string
    gender: string
    age: number
    age_group: string
    series_points: number
    average_pace: number
    pace_type: string
    results: Map<string, TimeResult>
    ranking: number
    gender_ranking: number
    age_ranking: number
}

export interface NorthBendDoubleResult {
    bib: string
    first: string
    last: string
    anonymous: boolean
    gender: string
    age: number
    age_group: string
    seconds: number
    milliseconds: number
    results: TimeResult[]
    ranking: number
    gender_ranking: number
    age_ranking: number
}

export interface Double {
    slug: string
    year: string
    distance: string
}

export interface DoubleYear {
    display_name: string
    display_year: number
    double: Double[]
}