import Loading from '../Parts/Loading';
import ErrorMsg from '../Parts/ErrorMsg';
import { useParams } from 'react-router-dom';
import YearSelect from '../Parts/YearSelect';
import { isNotRanked } from '../helpers/resultType';
import { TimeResult } from '../Interfaces/types';
import { DoubleResultsLoader } from '../loaders/double_results';
import TwoEventResultsTable from '../Parts/TwoEventResultsTable';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

function DoublePage() {
    const params = useParams();
    const { state } = DoubleResultsLoader(params, 'results');
    const pageSubTitle = 'Results'
    useDocumentTitle(
        state.error === true ? null
        : state.loading === true ? `Chronokeep - Results`
        : `Chronokeep - ${state.selected_year!.display_name} - ${pageSubTitle}`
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
    const results = state.results;
    // Map used for keeping track of all participants and their results in the series
    const participants: Map<string, { [index: string]: TimeResult }> = new Map<string, { [index: string]: TimeResult }>()
    // Go through the results for each year
    Object.keys(results).map(distance => {
        // Go through the list and record their result in a SeriesResult
        results[distance].map(result => {
            // people who are anonymous aren't shown
            if (result.finish && result.type !== 3 && result.type < 30 && !isNotRanked(result) && result.anonymous === false) {
                const name = `${result.first} ${result.last} ${result.age}`
                if (!participants.has(name)) {
                    participants.set(name, { })
                }
                participants.get(name)![distance] = result;
            }
        })
    })
    const dist1 = state.selected_year?.double[0].distance ?? "";
    const dist2 = state.selected_year?.double[1].distance ?? "";
    const partRank: Map<string, [number, number]> = new Map<string, [number, number]>();
    participants.forEach((_, name) => {
        const results = participants.get(name);
        if (results && results[dist1] && results[dist2]) {
            partRank.set(name, [results[dist1].ranking + results[dist2].ranking, results[dist1].seconds + results[dist2].seconds]);
        }
    });
    let unsorted: [string, [number, number]][] = [];
    partRank.forEach(([rank, seconds], name) => {
        unsorted.push([name, [rank, seconds]])
    })
    unsorted = unsorted.sort((a,b) => {
        if (a[1][0] == b[1][0]) {
            return a[1][1] - b[1][1];
        }
        return a[1][0] - b[1][0];
    })
    const sorted: string[] = [];
    unsorted.forEach(([name]) => {
        sorted.push(name);
    })
    return (
        <div>
            <div className="row container-lg lg-max-width mx-auto d-flex mt-4 mb-3 align-items-stretch">
                <div className="col-md-10 flex-fill text-center mx-auto m-1">
                    <p className="text-important mb-0 mt-1 h1">{`${state.selected_year!.display_name}`}</p>
                    <p className="text-important mb-2 mt-0 h2">{pageSubTitle}</p>
                    { state.years !== null && state.years.length > 1
                        ? <YearSelect years={[...state.years].sort((a, b) => b.display_year - a.display_year).map(year => year.display_year.toString())} selected={state.selected_year?.display_year.toString()} linkTo={year => `/double/${params.slug}/${year}`} />
                        : <p className="text-important h5">{state.selected_year?.display_year === undefined? '' : state.selected_year?.display_year}</p>
                    }
                </div>
            </div>
            { sorted.length > 0 &&
            <div id="results-parent">
                <TwoEventResultsTable
                    results={participants}
                    sorted={sorted}
                    distance1={state.selected_year?.double[0].distance ?? ""}
                    distance2={state.selected_year?.double[1].distance ?? ""}
                    />
            </div>
            }
            { sorted.length === 0 &&
            <div className="container-lg lg-max-width shadow-sm p-5 mb-3 border border-light">
                <div className="text-center">
                    <h2>No results to display.</h2>
                </div>
            </div>
            }
        </div>
    )
}

export default DoublePage;