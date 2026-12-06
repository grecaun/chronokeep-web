/**
 * Gets how a distance is shown: "distance", "time" or "backyardultra". A mixed event scores each distance its own way,
 * which its results say, and a distance whose results don't say is shown as distance based. Every other event shows
 * all of its distances its own way.
 */
export function distanceType(eventType: string, results: { distance_type?: string }[] | undefined): string {
    if (eventType !== "mixed") {
        return eventType;
    }
    return results?.find(res => res.distance_type)?.distance_type || "distance";
}
