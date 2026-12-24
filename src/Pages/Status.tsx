import { useState } from 'react';
import Loading from '../Parts/Loading';
import ErrorMsg from '../Parts/ErrorMsg';
import { useParams, useSearchParams } from 'react-router-dom';
import { ResultsLoader } from '../loaders/results';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

// how many bibs in a row have to be missing for the rest to be put in a new table, unless the page is told otherwise
const DEFAULT_BIB_GAP = 30;

// the last bib shown on the row that max is on, when each row holds 10 bibs starting at min
function lastRowEnd(min: number, max: number) {
    return min + (Math.floor((max - min)/10) * 10) + 9
}

// split the bibs into groups wherever there's a large gap between them
function bibGroups(bibs: number[], gap: number) {
    const output: { min: number, max: number }[] = []
    const sorted = [...bibs].sort((a, b) => a - b)
    for (const bib of sorted) {
        const last = output[output.length - 1]
        // rows are always 10 bibs, so one that's already on the last row can't start a new table
        if (last === undefined || (bib - last.max > gap && bib > lastRowEnd(last.min, last.max))) {
            output.push({ min: bib, max: bib })
        } else {
            last.max = bib
        }
    }
    return output
}

function Status() {
    const params = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const [gapText, setGapText] = useState<string>(searchParams.get('gap') ?? DEFAULT_BIB_GAP.toString());
    const { state } = ResultsLoader(params, 'status');
    useDocumentTitle(
        state.error === true ? null
        : state.loading === true ? `Chronokeep - Status`
        : `Chronokeep - ${state.year!.year} ${state.event!.name} Status`
    );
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
    const distances = Object.keys(state.results)
    // use the default while the box is empty or doesn't have a number we can use
    const bibGap = /^\d+$/.test(gapText) && Number(gapText) > 0 ? Number(gapText) : DEFAULT_BIB_GAP
    // keep the value in the address so the page can be refreshed or shared with it
    const handleGapChange = (value: string) => {
        setGapText(value)
        setSearchParams(prev => {
            if (value === '' || value === DEFAULT_BIB_GAP.toString()) {
                prev.delete('gap')
            } else {
                prev.set('gap', value)
            }
            return prev
        }, { replace: true })
    }
    return (
        <div>
            { distances.length > 0 &&
            <div className="row container-lg lg-max-width mx-auto d-flex align-items-stretch shadow-sm p-0 mb-3 border border-light">
                <div className="p-0">
                    <div className='status-key row justify-content-md-center'>
                        <div className='col col-lg-1 status-col row-last status-0'>DNS</div>
                        <div className='col col-lg-1 status-col row-last status-3'>DNF</div>
                        <div className='col col-lg-1 status-col row-last status-1'>Started</div>
                        <div className='col col-lg-1 status-col status-last row-last status-2'>Finished</div>
                    </div>
                    <div className="d-flex justify-content-center align-items-center mb-3">
                        <label className="me-2" htmlFor="bibGap">Missing bibs before a new table</label>
                        <input className="form-control status-gap" type="number" min="1" id="bibGap" value={gapText} onChange={(event) => handleGapChange(event.target.value)} />
                    </div>
                    <ul className="nav nav-tabs nav-fill">
                        { distances.length > 1 &&
                            distances.map((distance, index) => {
                                return (
                                    <li className="nav-item" key={`distance${index}`}>
                                        <a className="nav-link text-important h5 text-secondary" href={`#${distance}`} role="button">{distance}</a>
                                    </li>
                                );
                            })
                        }
                    </ul>
                    <div id="status-parent">
                        {
                            distances.map((distance, index) => {
                                const map: { [index: number]: number } = {}
                                let nonIntegerBib = false;
                                for (const res of state.results[distance]) {
                                    const num = parseInt(res.bib)
                                    if (Number.isNaN(num)) {
                                        nonIntegerBib = true;
                                        break;
                                    }
                                    if (res.type === 3 || res.type === 30) {
                                        map[num] = 3
                                    } else if (res.type === 31) {
                                        map[num] = 0
                                    } else if (res.finish === true) {
                                        map[num] = 2
                                    } else {
                                        map[num] = 1
                                    }
                                }
                                if (nonIntegerBib === true) {
                                    return(
                                        <div key={`distance${index}`}>
                                            <div className="table-distance-header text-important text-center">Non-number bib found. Unable to process.</div>
                                        </div>
                                    )
                                }
                                const groups = bibGroups(Object.keys(map).map(bib => parseInt(bib)), bibGap)
                                return (
                                    <div className="table-responsive-sm m-3" key={distance} id={distance}>
                                            { distances.length > 1 &&
                                                <div className="table-distance-header text-important text-center">{distance}</div>
                                            }
                                            { groups.map((group, groupIndex) => {
                                                // each row holds 10 bibs starting at min, so max needs to land in the last row
                                                const loops = Math.floor((group.max - group.min)/10) + 1
                                                return (
                                                    <div className={groupIndex > 0 ? "mt-4" : ""} data-testid="status-table" key={`group-${group.min}`}>
                                                        { [...Array<number>(loops)].map((_, i) => {
                                                            const start = group.min + (i*10)
                                                            const stat_map: { [index: number]: number } = {}
                                                            for (let x = 0; x < 10; x ++) {
                                                                if ((start+x) in map) {
                                                                    stat_map[x] = map[start+x]
                                                                } else {
                                                                    stat_map[x] = 0
                                                                }
                                                            }
                                                            let last_row = ''
                                                            let last_row_md = ''
                                                            if (loops - 1 === i) {
                                                                last_row = 'row-last'
                                                                last_row_md = 'row-last-md'
                                                            }
                                                            return (
                                                                <div className={`row status-row`} key={`status-${i}-0`}>
                                                                    <div className={`row col-md-6`} key={`status-${i}-1`}>
                                                                        <div className={`col ${last_row_md} status-col status-${stat_map[0]}`}>{start}</div>
                                                                        <div className={`col ${last_row_md} status-col status-${stat_map[1]}`}>{start+1}</div>
                                                                        <div className={`col ${last_row_md} status-col status-${stat_map[2]}`}>{start+2}</div>
                                                                        <div className={`col ${last_row_md} status-col status-${stat_map[3]}`}>{start+3}</div>
                                                                        <div className={`col ${last_row_md} status-col status-last-md status-${stat_map[4]}`}>{start+4}</div>
                                                                    </div>
                                                                    <div className={`row col-md-6 ${last_row}`} key={`status-${i}-2`}>
                                                                        <div className={`col ${last_row} status-col status-${stat_map[5]}`}>{start+5}</div>
                                                                        <div className={`col ${last_row} status-col status-${stat_map[6]}`}>{start+6}</div>
                                                                        <div className={`col ${last_row} status-col status-${stat_map[7]}`}>{start+7}</div>
                                                                        <div className={`col ${last_row} status-col status-${stat_map[8]}`}>{start+8}</div>
                                                                        <div className={`col ${last_row} status-col status-last status-${stat_map[9]}`}>{start+9}</div>
                                                                    </div>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                )
                                            })}
                                    </div>
                                )
                            })
                        }
                    </div>
                </div>
            </div>
            }
            { distances.length === 0 &&
            <div className="container-lg lg-max-width shadow-sm p-5 mb-3 border border-light">
                <div className="text-center">
                    <h2>No status information to display.</h2>
                </div>
            </div>
            }
        </div>
    )
}

export default Status;