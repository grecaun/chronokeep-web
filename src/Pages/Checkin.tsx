import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { CheckinLoader } from "../loaders/checkin";
import ErrorMsg from "../Parts/ErrorMsg";
import Loading from "../Parts/Loading";
import DateString from "../helpers/dateString";
import CheckinRow from "../Parts/CheckinRow";
import AddCheckin from "../Parts/AddCheckin";
import { buildBibMap } from "../helpers/bibOwner";
import { genderChoices } from "../helpers/genders";
import LoadMore from "../Parts/LoadMore";
import { useDocumentTitle } from '../helpers/useDocumentTitle';

// how many participants are shown at first, and how many more each time the bottom is reached
const PARTICIPANTS_SHOWN = 50;

function Checkin() {
    const params = useParams();
    const {state, setState, applyUpdates, lastUpdate} = CheckinLoader(params, 'checkin');
    const [shownCount, setShownCount] = useState(PARTICIPANTS_SHOWN);

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
        const search = e.target.value.trim().toLocaleLowerCase()
        setState(prev => ({
            ...prev,
            search: search
        }))
        // a new search starts back at the top of the list
        setShownCount(PARTICIPANTS_SHOWN);
    }

    useDocumentTitle(
        state.error === true ? null
        : state.loading === true ? `Chronokeep - Check-in`
        : `Chronokeep - ${state.year!.year} ${state.event!.name} Check-in`
    );
    if (state.error === true && [401, 403].indexOf(state.status) !== -1) {
        return <Navigate to={'/login'} />
    }
    if (state.error === true) {
        return (
            <ErrorMsg status={state.status} message={state.message} />
        );
    }
    if (state.loading === true) {
        return (
            <Loading />
        );
    }
    const distances = new Set<string>();
    const participants = state.participants.filter(part => state.search.length < 1
        || part.first.toLocaleLowerCase().indexOf(state.search) >=0
        || part.last.toLocaleLowerCase().indexOf(state.search) >=0
        || `${part.first} ${part.last}`.toLocaleLowerCase().indexOf(state.search) >=0
        || (part.bib ?? "").toLocaleLowerCase() === state.search);
    const bibs = buildBibMap(state.participants);
    const genders = genderChoices(state.participants);
    for (let i=0; i<state.participants.length; i++) {
        distances.add(state.participants[i].distance)
    }
    return (
        <div>
            <div className="row container-lg lg-max-width mx-auto d-flex mt-4 mb-3 align-items-stretch">
                <div className="col-md-10 flex-fill text-center mx-auto m-1">
                    <p className="text-important mb-2 mt-1 h1">{`${state.year!.year} ${state.event!.name} Check-in`}</p>
                    <p className="text-important h4">{DateString(state.year!.date_time, state.year!.time_zone)}</p>
                </div>
            </div>
            { state.participants.length > 0 &&
            <div>
                <div className="ck-checkin-search mx-auto mb-3">
                    <input type="search" className="form-control" id="searchBox" placeholder="Search by name or bib" aria-label="Search by name or bib" onChange={handleChange} />
                </div>
                {/* mb-2 so with the button's own 4px and the first card's 4px, it's 16px from the list,
                    the same as it is from the search box */}
                <div className="row container-lg md-max-width mx-auto d-flex align-items-stretch p-0 mb-2">
                    <AddCheckin genders={genders} applyUpdates={applyUpdates} lastUpdate={lastUpdate} bibs={bibs} distances={distances} event={state.event!} year={state.year!} />
                </div>
                <div className="row container-lg md-max-width mx-auto d-flex align-items-stretch p-0 mb-3">
                    <div className="p-0">
                        { participants.slice(0, shownCount).map(part => {
                            return (
                                <CheckinRow participant={part} genders={genders} applyUpdates={applyUpdates} lastUpdate={lastUpdate} bibs={bibs} distances={distances} event={state.event!} year={state.year!} key={part.id}/>
                            );
                        })}
                    </div>
                    { shownCount < participants.length &&
                        <LoadMore label={`Show More (${participants.length - shownCount} left)`} onMore={() => setShownCount(count => count + PARTICIPANTS_SHOWN)} />
                    }
                </div>
            </div>
            }
            { state.participants.length === 0 &&
            <div className="container-sm sm-max-width shadow-sm p-5 mb-3 border border-light">
                <div className="text-center">
                    <h2>No participants to check-in.</h2>
                </div>
            </div>
            }
        </div>
    );
}

export default Checkin;