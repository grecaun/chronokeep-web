import { Component } from 'react';
import { SimpleFormatTime } from '../helpers/formatTime';
import { NorthBendDoubleResultsTableProps} from '../Interfaces/props';
import { shortGender } from '../helpers/genders';

class NorthBendDoubleResultsTable extends Component<NorthBendDoubleResultsTableProps> {
    render() {
        const sorted = this.props.results;
        //const search = this.props.search;
        return (
            <div className="table-responsive-sm m-3">
                <table className="table table-sm">
                    <thead>
                        <tr>
                            <th className="overflow-hidden-sm col-sm text-center">Bib</th>
                            <th className="col-sm text-center">Pl</th>
                            <th className="col-lg">Name</th>
                            <th className="col-sm text-center">Gender</th>
                            <th className="overflow-hidden-sm col-md text-center">Age Grp</th>
                            <th className="col-lg text-center">Time</th>
                        </tr>
                    </thead>
                    <tbody>
                        {
                            sorted.map(result => {
                                // Use variables for displaying rank strings so we can hide if not a finish time
                                let rankStr = result.ranking.toString()
                                let arankStr = result.age_ranking.toString()
                                if (result.age_ranking < 1) {
                                    arankStr = "";
                                }
                                let grankStr = result.gender_ranking.toString()
                                if (result.gender_ranking < 1) {
                                    grankStr = "";
                                }
                                // If ranking is set to -1, or it is a start time then ignore output
                                // otherwise display the current ranking for that value
                                if (result.ranking < 1) {
                                    rankStr = arankStr = grankStr = ""
                                }
                                // The results are kept as they came, since the table is drawn again whenever anything changes.
                                const gender = shortGender(result.gender);
                                if (gender.length < 1) {
                                    arankStr = grankStr = "";
                                }
                                return (
                                    <tr key={result.bib}>
                                        <td className="overflow-hidden-sm text-center">{result.bib}</td>
                                        <td className="text-center">{rankStr}</td>
                                        <td>{result.anonymous === true ? `Bib ${result.bib}` : `${result.first} ${result.last}`}</td>
                                        <td className="text-center">{grankStr.length > 0 ? `${grankStr} ${gender}` : grankStr}</td>
                                        <td className="overflow-hidden-sm text-center">{arankStr.length > 0 ? `${arankStr} ${gender} ${result.age_group}` : arankStr}</td>
                                        <td className="text-center">{SimpleFormatTime(result.seconds, result.milliseconds)}</td>
                                    </tr>
                                );
                            })
                        }
                    </tbody>
                </table>
            </div>
        )
    }
}

export default NorthBendDoubleResultsTable