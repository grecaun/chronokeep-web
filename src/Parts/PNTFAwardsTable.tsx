import { Component } from 'react';
import FormatTime from '../helpers/formatTime';
import { TimeResult } from '../Interfaces/types';
import { PNTFTableProps } from '../Interfaces/props';
import { Link } from 'react-router-dom';

class PNTFAwardsTable extends Component<PNTFTableProps> {
    render() {
        const results = this.props.results;
        const distance = this.props.distance;
        const info = this.props.info;
        const showTitle = this.props.show_title;
        const divisionResults: { [index: string]: TimeResult[] } = {}
        results.map(result => {
            let gender: string
            if (result.gender === 'Woman' || result.gender === 'F' || result.gender === 'W' || result.gender === 'Female') {
                gender = "Women's"
            } else if (result.gender === 'Man' || result.gender === 'M' || result.gender === 'Male') {
                gender = "Men's"
            } else {
                gender = "Non-Binary"
            }
            const division = result.age >= 40 ? 'Masters' : 'Open'
            result.division = `${gender} ${division}`
            if (divisionResults[result.division] === undefined) {
                divisionResults[result.division] = []
            }
            if (result.age >= 40 && (divisionResults[`${gender} Open`] === undefined || (divisionResults[`${gender} Open`].length < 5 && (divisionResults[`${gender} Open`].length <= divisionResults[result.division].length)))) {
                if (divisionResults[`${gender} Open`] === undefined) {
                    divisionResults[`${gender} Open`] = []
                }
                divisionResults[`${gender} Open`].push(result)
            } else {
                divisionResults[result.division].push(result)
            }
        })
        const divisions = [
            "Women's Open",
            "Women's Masters",
            "Men's Open",
            "Men's Masters",
            "Non-Binary Open",
            "Non-Binary Masters",
        ]
        for (let i=0; i<=5; i+=2) {
            if (divisionResults[divisions[i]] !== undefined && divisionResults[divisions[i+1]] !== undefined) {
                let divOneSize = divisionResults[divisions[i]].length
                let divTwoSize = divisionResults[divisions[i+1]].length
                while (divOneSize < 5 && divTwoSize > 5) {
                    const change_result = divisionResults[divisions[i+1]].splice(divTwoSize-1, 1)
                    divisionResults[divisions[i]].push(change_result[0])
                    divOneSize = divisionResults[divisions[i]].length
                }
                divOneSize = divisionResults[divisions[i]].length
                divTwoSize = divisionResults[divisions[i+1]].length
                if (divOneSize > divTwoSize && divisionResults[divisions[i]][divOneSize-1].age >= 40) {
                    const change_result = divisionResults[divisions[i]].splice(divOneSize-1, 1)
                    divisionResults[divisions[i+1]].push(change_result[0])
                }
            }
        }
        divisions.map(division => {
            if (divisionResults[division] !== undefined) {
                while (divisionResults[division].length > 5) {
                    divisionResults[division].pop()
                }
            }
        })
        return (
            <div>
                { showTitle &&
                    <div className="awards-header text-important text-center" key={distance} id={distance}>{distance}</div>
                }
                { divisions.map(division => {
                    return(
                        <div key={division}>
                            {
                            divisionResults[division] !== undefined && divisionResults[division].length > 0 &&
                            <div className="table-responsive-sm m-3" key={division} id={division}>
                                <table className="table table-sm">
                                    <thead>
                                        <tr>
                                            <th className="table-distance-header text-important text-center" colSpan={10}>{division}</th>
                                        </tr>
                                        <tr>
                                            <th className="overflow-hidden-sm col-md text-center">Bib</th>
                                            <th className="col-sm text-center">Place</th>
                                            <th className="col-xl">Name</th>
                                            <th className="overflow-hidden-sm col-sm text-center">Age</th>
                                            <th className="overflow-hidden-lg col-lg text-center">Chip Time*</th>
                                            <th className="col-lg text-center">Clock Time</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                    {
                                        divisionResults[division].map((result, index) => {
                                            return (
                                                <tr key={result.bib}>
                                                    <td className="overflow-hidden-sm text-center">{result.bib}</td>
                                                    <td className="text-center">{index+1}</td>
                                                    <td><Link to={`/pntf-awards/${info.slug}/${info.year}/${result.bib}`} className="nav-link m-0 p-0">{result.anonymous === true ? `Bib ${result.bib}` : `${result.first} ${result.last}`}</Link></td>
                                                    <td className="overflow-hidden-sm text-center">{result.age}</td>
                                                    <td className="overflow-hidden-lg text-center">{FormatTime(result.chip_seconds, result.chip_milliseconds, result)}</td>
                                                    <td className="text-center">{FormatTime(result.seconds, result.milliseconds, result, true)}</td>
                                                </tr>
                                            );
                                        })
                                    }
                                    </tbody>
                                </table>
                            </div>
                        }
                        </div>
                    )
                })}
            </div>
        )
    }
}

export default PNTFAwardsTable