import { FormikErrors } from "formik"
import { Account, CertDistance, Distance, DoubleYear, Event, EventYear, Key, Participant, Person, RankingType, ResultsParticipant, Segment, SeriesYear, SmsSubscription, TimeResult, UserAccount } from "./types"

export interface AccountInfoState {
    nameDisabled: boolean
    emailDisabled: boolean
    passwordHidden: boolean
    show: boolean
    changePassword: boolean
    oldPassword: string | null
    password: string | null
    changeEmail: boolean
    email: string | null
    account: Account
    email_actions: { setValues: (values: React.SetStateAction<{
                        username: string;
                    }>, shouldValidate?: boolean) => Promise<void | FormikErrors<{
                        username: string;
                    }>>,
                setStatus: (status?: string) => void,
                setSubmitting: (isSubmitting: boolean) => void } | null
    password_actions: { setValues: (values: React.SetStateAction<{
                        oldPassword: string;
                        password: string;
                        repeatPassword: string;
                    }>, shouldValidate?: boolean) => Promise<void | FormikErrors<{
                        oldPassword: string;
                        password: string;
                        repeatPassword: string;
                    }>>,
        setStatus: (status?: string) => void,
        setSubmitting: (isSubmitting: boolean) => void } | null
}

export interface CheckinPageState extends BaseState {
    event: Event | null
    year: EventYear | null
    participants: Participant[]
    search: string
}

export interface PageState {
    page: string
}

export interface BaseState extends PageState {
    status: number
    loading: boolean
    error: boolean
    message: string | null
}

export interface MyAccountState extends BaseState {
    account: UserAccount | null
}

export interface AccountsListState extends BaseState {
    accounts: UserAccount[]
    // links has the emails of the accounts each linked account is linked to, by the linked
    // account's email
    links: { [email: string]: string[] }
    // linksFailed is true when results couldn't say which accounts are linked
    linksFailed: boolean
}

export interface AccountPageState extends BaseState {
    keys: Key[]
    account: Account
    events: Event[]
    linked: Account[]
    show: boolean
    deleteKey: Key | null
}

export interface KeyState {
    isDisabled: boolean
    key: Key
}

export interface EventsState extends BaseState {
    events: Event[]
}

export interface SubscriptionState extends BaseState {
    email: string
    success: boolean
    // token lets an email that was just unsubscribed be subscribed again.
    token: string | null
}

export interface LoginState extends PageState {
    success: boolean
}

export interface PersonState extends BaseState {
    distance: Distance | null
    event: Event
    year: EventYear
    results: TimeResult[]
    person: Person
    single_distance: boolean
    segments: Segment[]
    cert_distance: CertDistance | null
}

export interface QRState extends ResultsState {
    value: string
}

export interface SortByItem {
    value: number
    label: string
}

export interface ResultsState extends BaseState {
    count: number
    event: Event | null
    years: EventYear[]
    year: EventYear | null
    results: { [index: string]: TimeResult[] }
    search: string
    sort_by: number
    selected: SortByItem
    show_sms_modal: boolean
    participants: ResultsParticipant[]
    subscription: SmsSubscription | null
    show_sms_error_modal: boolean
    subscription_success: boolean
    unsubscribe_success: boolean
    unsubscribe_error: boolean
    rank_by_selected: boolean
    default_ranking_type: RankingType
    distances: CertDistance[] | null
}

export interface SeriesResultsState extends BaseState {
    event: Event | null
    results: { [index: string]:{ [index: string]: TimeResult[] } }
    years: SeriesYear[] | null
    selected_year: SeriesYear | null
}

export interface DoubleResultsState extends BaseState {
    results: { [index: string]: TimeResult[] }
    years: DoubleYear[] | null
    selected_year: DoubleYear | null
}

export interface YTPScore {
    highest_score: number
    tiger_score: number
    seward_score: number
    age: number
    gender: string
    age_group: string
}

export interface YTPState {
    prev_standings: { [index:string]: YTPScore }
    csv_loaded: boolean
    limit_display: boolean
    display_gender: boolean
}

export interface AwardsState {
    numAG: number
    numOV: number
    overallInc: boolean
    grandMasters: boolean
    masters: boolean
}

