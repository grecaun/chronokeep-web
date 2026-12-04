import { useState } from "react";
import { Link } from "react-router-dom";
import { Event } from "../Interfaces/types";
import DateString from "./DateString";
import Pagination from "./Pagination";

const EVENTS_PER_PAGE = 15;

// EventList is the account's events, most recent first, each a link to its registration and
// check-in page. It can be searched by name, and shows 15 events at a time.
function EventList(props: { events: Event[] }) {
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const term = search.trim().toLocaleLowerCase();
    const listed = props.events
        .filter(ev => term === '' || ev.name.toLocaleLowerCase().includes(term))
        .sort((a, b) => Date.parse(b.recent_time) - Date.parse(a.recent_time));
    const pageCount = Math.max(1, Math.ceil(listed.length / EVENTS_PER_PAGE));
    const shown = Math.min(page, pageCount);

    return (
        <div className="card chronokeep-card ck-table-card event-list">
            <h3 className="card-header chronokeep-card-header text-center text-important">Registration</h3>
            <div className="event-list-search">
                <input type="search" className="form-control form-control-sm" placeholder="Search events" aria-label="Search events"
                    value={search} onChange={e => {
                        setSearch(e.target.value);
                        // a new search starts back on the first page
                        setPage(1);
                    }} />
            </div>
            { listed.length > 0 &&
                <div className="list-group list-group-flush">
                    { listed.slice((shown - 1) * EVENTS_PER_PAGE, shown * EVENTS_PER_PAGE).map(ev => (
                        <Link to={`/checkin/${ev.slug}`} className="list-group-item list-group-item-action event-list-item" key={ev.slug}>
                            <span>{ev.name}</span>
                            <small className="text-secondary text-nowrap">{DateString(ev.recent_time)}</small>
                        </Link>
                    ))}
                </div>
            }
            { listed.length === 0 &&
                <div className="ck-note">No events match your search.</div>
            }
            <div className="event-list-pages">
                <Pagination label="Event pages" page={shown} pageCount={pageCount} onPage={setPage} />
            </div>
        </div>
    )
}

export default EventList;
