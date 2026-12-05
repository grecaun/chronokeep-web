import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { userService } from "../Auth/_services/user.service";
import { ErrorWithStatus, GetEventsWithYearsResponse } from "../Interfaces/responses";
import EditEventModal from "./EditEventModal";
import ErrorMsg from "./ErrorMsg";
import EventList, { EventRow } from "./EventList";
import Loading from "./Loading";

// rowsOf makes a line for every year of every event, and one for each event without any years.
function rowsOf(response: GetEventsWithYearsResponse): EventRow[] {
    const output: EventRow[] = [];
    for (const found of response.events ?? []) {
        const years = found.years ?? [];
        if (years.length === 0) {
            output.push({ event: found.event, year: null });
        }
        for (const year of years) {
            output.push({ event: found.event, year: year });
        }
    }
    return output;
}

// AccountEvents is every year of the account's events on results, either to check people in to
// (registration) or to change (events), where picking one opens it in a modal.
function AccountEvents(props: { part: 'registration' | 'events' }) {
    const [rows, setRows] = useState<EventRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<{ status: number, message: string | null } | null>(null);
    // the year being changed, whose modal is open
    const [editing, setEditing] = useState<EventRow | null>(null);

    useEffect(() => {
        userService.getEventsWithYears().then(
            data => {
                setRows(rowsOf(data.data as GetEventsWithYearsResponse));
                setLoading(false);
            },
            (err: unknown) => {
                let found = { status: 0, message: null as string | null };
                if (err !== null && typeof err === 'object' && Object.prototype.hasOwnProperty.call(err, 'message')) {
                    const withStatus = err as ErrorWithStatus;
                    found = { status: withStatus.status, message: withStatus.message };
                }
                setError(found);
                setLoading(false);
            }
        );
    }, []);

    if (error !== null && [401, 403].indexOf(error.status) !== -1) {
        return <Navigate to={'/login'} />
    }
    if (error !== null) {
        return <ErrorMsg status={error.status} message={error.message} />
    }
    if (loading) {
        return <Loading />
    }
    return (
        <div className="account-container">
            { rows.length > 0 && props.part === 'registration' &&
                <EventList title="Registration" rows={rows} />
            }
            { rows.length > 0 && props.part === 'events' &&
                <EventList title="Events" rows={rows} onSelect={setEditing} />
            }
            { rows.length === 0 &&
                <div className="text-center">No events yet.</div>
            }
            { editing !== null &&
                <EditEventModal event={editing.event} year={editing.year} handleClose={() => { setEditing(null) }}
                    onSaved={(event, year) => {
                        // every year shows the event's new details, and the one changed its own
                        setRows(prev => prev.map(row => {
                            if (row.event.slug !== event.slug) {
                                return row;
                            }
                            if (year !== null && row.year !== null && row.year.year === year.year) {
                                return { event: event, year: year };
                            }
                            return { event: event, year: row.year };
                        }));
                    }} />
            }
        </div>
    );
}

export default AccountEvents;
