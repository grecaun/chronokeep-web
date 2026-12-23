import { useParams } from "react-router-dom";
import { TimeResult } from "../Interfaces/types";
import { PersonLoader } from "../loaders/person";
import FormatTime from "../Parts/FormatTime";
import DateString from "../Parts/DateString";
import { distanceType } from "../Parts/DistanceType";
import { useDocumentTitle } from '../Parts/useDocumentTitle';
import ErrorMsg from "../Parts/ErrorMsg";
import Loading from "../Parts/Loading";
import { isDnfOrDns } from "../loaders/live";

function Certificate() {
    const params = useParams();
    const state = PersonLoader(params);
    useDocumentTitle(`Finisher Certificate`);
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

    const eventType = distanceType(state.event.type, state.results);
    let finish: TimeResult | null = null;
    for (const res of state.results) {
        if (res.finish && eventType !== "time" && !isDnfOrDns(res)) {
            finish = res;
        }
    }

    if (finish === null) {
        return (
            <ErrorMsg status={404} message="No finish found." />
        );
    }

    const name: string = `${state.person.first} ${state.person.last}`;
    let event: string = `${state.year.year} ${state.event.name}`;
    const certificate: string = state.cert_distance != null ? state.cert_distance.certification : '';
    if (state.single_distance === false) {
        event = `${state.year.year} ${state.event.name} ${state.person.distance}`;
    }
    if (state.event.cert_name.length > 0) {
        event = `${state.year.year} ${state.event.cert_name} ${state.person.distance}`;
    }
    const time: string = FormatTime(finish.chip_seconds, finish.chip_milliseconds, finish, true, true);
    const date: string = DateString(state.year.date_time);

    return (
        CertificateGenerator(name, event, time, date, certificate)
    )
}

export function CertificateGenerator(
    name: string,
    event: string,
    time: string,
    date: string,
    certification: string,
    displayCert: boolean = true
) {
    const downloadImage = () => {
        const certificate = document.getElementById("certificate");
        if (certificate !== null) {
            certificate.style.display = "block";
            // the image library is only fetched once someone asks for the picture
            import("@zumer/snapdom").then(({ snapdom }) => snapdom(certificate)).then((result) =>{
                result.download({ filename: 'finisher-certificate.png' }).catch(() => {});
            }).catch((err) => {
                console.error(`unable to download image ${err}`);
            }).finally(() =>{
                certificate.style.display = displayCert ? "block" : "none";
            })
        }
    }

    const displ: string = displayCert === true ? "" : "chronokeep-invisible";

    return (
        <div>
            { displayCert === false &&
                <div className="mx-auto fit-width mt-3">
                    <button className="btn btn-danger btn-chronokeep" onClick={downloadImage}>Generate Finisher Certificate</button>
                </div>
            }
            <div className="mx-auto fit-width">
                <div id="certificate" className={`certificate-container ${displ}`}>
                    <img className="certificate-image" src="/certificate-template2.png"/>
                    <div className="certificate-wrapper">
                        <div className="certificate-name">{name}</div>
                        <div className="certificate-event-distance">finished the {event} with a time of</div>
                        <div className="certificate-time">{time}</div>
                        <div className="certificate-date">on this day of {date}</div>
                        { certification.length > 0 &&
                            <div className="certificate-certification">Course Certification: {certification}</div>
                        }
                    </div>
                </div>
            </div>
        </div>
    )
}

export function CertificateNoAPI() {
    const params = useParams()
    if (params.name === undefined || params.event === undefined || params.time === undefined || params.date === undefined) {
        return;
    }
    let certificate = '';
    if (params.certificate !== undefined) {
        certificate = `${params.certificate}`;
    }
    return (
        CertificateGenerator(params.name, params.event, params.time, params.date, certificate, true)
    )
}

export default Certificate