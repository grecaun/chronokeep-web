import { useState } from "react";
import { Link } from "react-router-dom";
import { Event, EventYear } from "../Interfaces/types";
import DateString from "../helpers/dateString";
import Pagination from "./Pagination";

const EVENTS_PER_PAGE = 15;

// EventRow is a line in an EventList: a year of an event, or an event that doesn't have any years yet.
export interface EventRow {
    event: Event
    year: EventYear | null
}

// rowName is what a line is called: its year and the event's name, like "2028 Test", or just the
// name for an event without any years.
function rowName(row: EventRow): string {
    return row.year !== null ? `${row.year.year} ${row.event.name}` : row.event.name;
}

// EventList is every year of the account's events, most recent first, under a title. Each is a link
// to that year's registration and check-in page, or with onSelect, a button that hands it to
// onSelect. It can be searched by name, and shows 15 at a time.
function EventList(props: { title: string, rows: EventRow[], onSelect?: (row: EventRow) => void }) {
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const term = search.trim().toLocaleLowerCase();
    // events without a year go last
    const time = (row: EventRow) => row.year !== null ? Date.parse(row.year.date_time) : -Infinity;
    const listed = props.rows
        .filter(row => term === '' || rowName(row).toLocaleLowerCase().includes(term))
        .sort((a, b) => time(b) - time(a));
    const pageCount = Math.max(1, Math.ceil(listed.length / EVENTS_PER_PAGE));
    const shown = Math.min(page, pageCount);

    return (
        <div className="card chronokeep-card ck-table-card event-list">
            <h3 className="card-header chronokeep-card-header text-center text-important">{props.title}</h3>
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
                    { listed.slice((shown - 1) * EVENTS_PER_PAGE, shown * EVENTS_PER_PAGE).map(row => {
                        const key = row.year !== null ? `${row.event.slug}/${row.year.year}` : row.event.slug;
                        const contents = (
                            <>
                                <span>{rowName(row)}</span>
                                { row.year !== null &&
                                    <small className="text-secondary text-nowrap">{DateString(row.year.date_time, row.year.time_zone)}</small>
                                }
                            </>
                        );
                        if (props.onSelect !== undefined) {
                            const onSelect = props.onSelect;
                            return (
                                <button type="button" className="list-group-item list-group-item-action event-list-item" key={key} onClick={() => { onSelect(row) }}>
                                    {contents}
                                </button>
                            );
                        }
                        return (
                            <Link to={`/checkin/${key}`} className="list-group-item list-group-item-action event-list-item" key={key}>
                                {contents}
                            </Link>
                        );
                    })}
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
