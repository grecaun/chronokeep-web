import { Component } from 'react';
import FormatTime from '../helpers/formatTime';
import { sortedAwardGroups } from '../helpers/ageGroups';
import { TimeResult } from '../Interfaces/types';
import { AwardsProps } from '../Interfaces/props';
import { Link } from 'react-router-dom';

class AwardsTable extends Component<AwardsProps> {
    render() {
        const results = this.props.results;
        const distance = this.props.distance;
        const info = this.props.info;
        const showTitle = this.props.show_title;
        results.sort((a, b) => {
            // sort all DNF and DNS to the bottom
            if (a.type === 3 || a.type >= 30 || b.type === 3 || b.type >= 30) {
                return a.type - b.type;
            }
            // propogate finish times to the top of the list
            if (a.finish && !b.finish) {
                return -1;
            }
            if (!a.finish && b.finish) {
                return 1;
            }
            // no longer sort by occurence -- this was used to propogate finish times to the top
            // the occurrence being higher doesn't always indicate that the runner is ahead of another runner
            // for example: A course is set for the runner to go A -> A -> B -> Finish.  With our current algorithm
            // the runner at point A will display above the runner at point B even though the runner at A is behind
            // the runner at B -- with this in mind it is most likely better to not sort by occurence.
            /*if (a.occurence !== b.occurence) {
                return b.occurence - a.occurence
            }//*/
            // if both values are set to the same ranking (start times with -1 or 0 set essentially)
            // sort by gun time given
            if (a.ranking === b.ranking) {
                // the other case here is that one runner passed another
                if (a.occurence !== b.occurence) {
                    // sort hight to low (instead of low to high for times and ranks)
                    return b.occurence - a.occurence;
                }
                if (a.seconds === b.seconds) {
                    return a.milliseconds - b.milliseconds;
                }
                return a.seconds - b.seconds;
            }
            // finally sort by ranking
            return a.ranking - b.ranking
        })
        const genders: string[] = [];
        results.forEach(result => {
            if (!genders.includes(result.gender)) {
                genders.push(result.gender);
            }
        });
        const groups = ["Overall"]
        const groupings: {[index: string]: {[index: string]: TimeResult[]}} = {}
        groupings["Overall"] = {}
        genders.forEach(gender => {
            groupings["Overall"][gender] = [];
        })
        if (this.props.masters) {
            groups.push("Masters")
            groupings["Masters"] = {}
            genders.forEach(gender => {
                groupings["Masters"][gender] = [];
            })
        }
        if (this.props.grandMasters) {
            groups.push("Grand Masters")
            groupings["Grand Masters"] = {}
            genders.forEach(gender => {
                groupings["Grand Masters"][gender] = [];
            })
        }
        // Every hour of a backyard ultra is a finish, and the furthest one is first.
        const awarded = new Set<string>()
        results.forEach(result => {
            // DNF - DNF - DNS
            if (!awarded.has(result.person_id) && result.ranking > 0 && result.occurence > 0 && result.type !== 3 && result.type !== 30 && result.type !== 31 && result.finish === true) {
                awarded.add(result.person_id)
                // People without an age group can still get overall awards, but aren't a group of their own.
                const hasAgeGroup = result.age_group.trim().length > 0
                if (groupings["Overall"][result.gender].length < this.props.numberOV) {
                    groupings["Overall"][result.gender].push(result)
                    if (this.props.overallInc === true && hasAgeGroup) {
                        const exists = result.age_group in groupings
                        if (exists === false) {
                            groups.push(result.age_group)
                            groupings[result.age_group] = {}
                            genders.forEach(gender => {
                                groupings[result.age_group][gender] = [];
                            })
                        }
                        if (groupings[result.age_group][result.gender].length < this.props.numberAG) {
                            groupings[result.age_group][result.gender].push(result)
                        }
                    }
                } else if (hasAgeGroup) {
                    const exists = result.age_group in groupings
                    if (exists === false) {
                        groups.push(result.age_group)
                        groupings[result.age_group] = {}
                        genders.forEach(gender => {
                            groupings[result.age_group][gender] = [];
                        })
                    }
                    if (groupings[result.age_group][result.gender].length < this.props.numberAG) {
                        groupings[result.age_group][result.gender].push(result)
                    }
                }
                if (this.props.masters && result.age >= 40 && (result.age < 60 || !this.props.grandMasters) && groupings["Masters"][result.gender].length < this.props.numberOV) {
                    groupings["Masters"][result.gender].push(result)
                }
                if (this.props.grandMasters && result.age >= 60 && groupings["Grand Masters"][result.gender].length < this.props.numberOV) {
                    groupings["Grand Masters"][result.gender].push(result)
                }
            } 
        })
        return (
            <div>
                { showTitle &&
                    <div className="awards-header text-important text-center" key={distance} id={distance}>{distance}</div>
                }
                {
                    sortedAwardGroups(groups).map(group => {
                        return (                            
                            <div key={group}>
                            { 
                                genders.map(gender => {
                                    let displGender = gender.toUpperCase();
                                    if (displGender === "W" || displGender === "WOMAN") {
                                        displGender = "Women";
                                    }
                                    if (displGender === "F" || displGender === "FEMALE") {
                                        displGender = "Female";
                                    }
                                    if (displGender === "MAN") {
                                        displGender = "Men";
                                    }
                                    if (displGender === "M" || displGender === "MALE") {
                                        displGender = "Male";
                                    }
                                    if (displGender === gender.toUpperCase()) {
                                        displGender = gender;
                                    }
                                    return (
                                        <div key={group + gender}>
                                        { groupings[group][gender].length > 0 &&
                                            <div className="table-responsive-sm m-3" key={group + "_" + gender} id={group + "_" + gender}>
                                                <table className="table table-sm">
                                                    <thead>
                                                        <tr>
                                                            <th className="table-distance-header text-important text-center" colSpan={10}>{displGender} {group}</th>
                                                        </tr>
                                                        <tr>
                                                            <th className="overflow-hidden-sm col-md text-center">Bib</th>
                                                            <th className="col-sm text-center">Place</th>
                                                            <th className="col-xl">Name</th>
                                                            <th className="overflow-hidden-sm col-sm text-center">Age</th>
                                                            <th className="overflow-hidden-lg col-lg text-center">Chip Time</th>
                                                            <th className="col-lg text-center">Clock Time</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {
                                                            groupings[group][gender].map((result, index) => {
                                                                // Use variables for displaying rank strings so we can hide if not a finish time
                                                                let rankStr = (index + 1).toString()
                                                                // If ranking is set to -1, or it is a start time then ignore output
                                                                // otherwise display the current ranking for that value
                                                                if (result.ranking < 1 || result.occurence === 0) {
                                                                    rankStr = ''
                                                                }
                                                                // DNF - DNF - DNS
                                                                if (result.type === 3 || result.type === 30 || result.type === 31) {
                                                                    rankStr = ''
                                                                }
                                                                // Early start time
                                                                if (result.type === 1 || result.type === 11) {
                                                                    rankStr = `${rankStr}e`
                                                                }
                                                                // Unofficial time
                                                                if (result.type === 2 || result.type === 12) {
                                                                    rankStr = `${rankStr}u`
                                                                }
                                                                // Virtual
                                                                if (result.type === 13) {
                                                                    rankStr = `${rankStr}v`
                                                                }
                                                                // Late time
                                                                if (result.type === 14) {
                                                                    rankStr = `${rankStr}l`
                                                                }
                                                                return (
                                                                    <tr key={result.bib}>
                                                                        <td className="overflow-hidden-sm text-center">{result.bib}</td>
                                                                        <td className="text-center">{rankStr}</td>
                                                                        <td><Link to={`/awards/${info.slug}/${info.year}/${result.bib}`} className="nav-link m-0 p-0">{result.anonymous === true ? `Bib ${result.bib}` : `${result.first} ${result.last}`}</Link></td>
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
                                })
                            }
                            </div>
                        )
                    })
                }
            </div>
        )
    }
}

export default AwardsTable