// Reads the points of interest the desktop app puts in a course, which are places like aid stations that aren't timing points.
import { Spot } from './course';

/** What's at a point of interest, and how it's shown. */
export interface PlaceKind {
    key: string
    name: string
    color: string
    // its shape, which is 24 across and 24 down
    icon: string
}

export interface CoursePlace {
    name: string
    // what else is there, or "" when the name says it all
    also: string
    place: Spot
    // the one it's shown as
    kind: PlaceKind
}

// The ones that matter most are first. The desktop app has the same list, in PointOfInterest.cs.
export const KINDS: PlaceKind[] = [
    { key: "aid", name: "Aid Station", color: "#b45309", icon: "M12 3L22 9V12H2V9ZM4 13H6V21H4ZM18 13H20V21H18ZM7 15H17V17H7Z" },
    { key: "checkin", name: "Check-In", color: "#15803d", icon: "M5 4H8.5V2H15.5V4H19V22H5ZM7.2 13.2L11 17L17 11L15.3 9.3L11 13.6L8.9 11.5Z" },
    { key: "medical", name: "Medical", color: "#c01c28", icon: "M9 3H15V9H21V15H15V21H9V15H3V9H9Z" },
    { key: "water", name: "Water", color: "#0369a1", icon: "M12 2C12 2 5 10 5 15A7 7 0 0 0 19 15C19 10 12 2 12 2Z" },
    { key: "restroom", name: "Restroom", color: "#4338ca", icon: "M7 2A2 2 0 1 0 7 6A2 2 0 1 0 7 2ZM4 7.5H10V14H8.8V22H5.2V14H4ZM17 2A2 2 0 1 0 17 6A2 2 0 1 0 17 2ZM15.3 7.5H18.7L21 15H19V22H15V15H13Z" },
    { key: "parking", name: "Parking", color: "#334155", icon: "M7 3H13.5A5.5 5.5 0 0 1 13.5 14H10.5V21H7ZM10.5 6.3V10.7H13.3A2.2 2.2 0 0 0 13.3 6.3Z" },
    { key: "spectator", name: "Spectator Spot", color: "#0f766e", icon: "M12 5C6.5 5 2.7 9.3 1.5 12C2.7 14.7 6.5 19 12 19C17.5 19 21.3 14.7 22.5 12C21.3 9.3 17.5 5 12 5ZM12 8A4 4 0 1 1 12 16A4 4 0 1 1 12 8ZM12 10A2 2 0 1 0 12 14A2 2 0 1 0 12 10Z" },
    { key: "nospectators", name: "No Spectators", color: "#831843", icon: "M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM8.3 6.18A6.9 6.9 0 0 1 17.82 15.7ZM15.7 17.82A6.9 6.9 0 0 1 6.18 8.3Z" },
    { key: "other", name: "Other", color: "#475569", icon: "M12 2.5L14.9 8.7L21.7 9.5L16.7 14.1L18 20.8L12 17.5L6 20.8L7.3 14.1L2.3 9.5L9.1 8.7Z" },
];

const OTHER = KINDS[KINDS.length - 1];
const NAMESPACE = "urn:chronokeep:course:1";

/** Gets the points of interest from a course's GPX. Its segments aren't any. */
export function readPlaces(gpx: string): CoursePlace[] {
    const xml = new DOMParser().parseFromString(gpx, "application/xml");
    const output: CoursePlace[] = [];
    for (const point of Array.from(xml.getElementsByTagNameNS("*", "wpt"))) {
        const types = point.getElementsByTagNameNS(NAMESPACE, "types")[0]?.textContent;
        const place: Spot = [Number(point.getAttribute("lon") ?? NaN), Number(point.getAttribute("lat") ?? NaN)];
        if (!types || !Number.isFinite(place[0]) || !(Math.abs(place[1]) <= 90)) {
            continue;
        }
        const keys = types.split(" ");
        const there = KINDS.filter(kind => keys.includes(kind.key));
        const kind = there[0] ?? OTHER;
        const name = point.getElementsByTagNameNS("*", "name")[0]?.textContent?.trim() || kind.name;
        const also = there.map(x => x.name).filter(x => x.toLowerCase() !== name.toLowerCase()).join(", ");
        output.push({ name, also, place, kind });
    }
    return output;
}
