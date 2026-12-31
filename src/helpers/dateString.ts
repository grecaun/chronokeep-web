const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
]

const pad = (n: number) => `${n}`.padStart(2, '0');

/** A date as YYYY-MM-DD in the viewer's time zone. */
function localDay(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today's date as YYYY-MM-DD in the viewer's time zone. */
export function todayString(): string {
    return localDay(new Date());
}

const HOUR = 60 * 60 * 1000;
/** Every event before this was sent by the desktop program, some without a time zone. */
const ALWAYS_HAS_ZONE = Date.UTC(2025, 0, 1);

/**
 * Whether a time is only there for its date. Chronokeep's desktop program sends the day of a race as midnight where
 * the race is, which in the US is on the hour from 04:00 to 10:00 UTC. A race that starts on the hour late in the
 * evening looks the same, and there's no telling them apart. Versions before 1.4.0 didn't send a time zone, so theirs
 * are midnight UTC.
 */
function isOnlyADate(date: Date): boolean {
    const time = date.getTime();
    const hour = date.getUTCHours();
    if (time % HOUR !== 0) {
        return false;
    }
    return (hour >= 4 && hour <= 10) || (hour === 0 && time < ALWAYS_HAS_ZONE);
}

/**
 * The day an event is on as YYYY-MM-DD, or an empty string if it isn't a date. Times are in the viewer's time zone,
 * but one that's only a date stays on that date, or it'd be the day before for anyone west of the race.
 */
export function eventDay(dateTime: string): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTime)) {
        return dateTime;
    }
    const date = new Date(dateTime);
    if (!/^\d{4}-\d{2}-\d{2}T/.test(dateTime) || isNaN(date.getTime())) {
        return '';
    }
    return isOnlyADate(date) ? date.toISOString().substring(0, 10) : localDay(date);
}

/** The day an event is on, such as June 5, 2021. */
const DateString = (dateTime: string) => {
    const day = eventDay(dateTime);
    if (day === '') {
        return '';
    }
    const [year, month, date] = day.split('-');
    return `${MONTHS[Number(month) - 1]} ${Number(date)}, ${year}`;
}

export default DateString
