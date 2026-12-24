import { QRCode as QR } from 'react-qrcode-logo';
import Loading from '../Parts/Loading';
import ErrorMsg from '../Parts/ErrorMsg';
import { useParams } from 'react-router-dom';
import { PageProps } from '../Interfaces/props';
import { ResultsLoader } from '../loaders/results';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

function QRCode(props: PageProps) {
    const params = useParams();
    const { state } = ResultsLoader(params, props.page, false);
    const href = window.location.href.slice(0, window.location.href.length - 3);
    useDocumentTitle(
        state.error === true ? null
        : state.loading === true ? `Chronokeep - QRCode`
        : `Chronokeep - ${params.year !== undefined ? `${state.year!.year} ${state.event!.name}` : state.event!.name} QRCode`
    );
    if (state.error === true) {
        return (
            <ErrorMsg status={state.status} message={state.message} />
        );
    }
    if (state.loading) {
        return (
            <Loading message='Verifying event exists.' />
        );
    }
    const codeName = params.year !== undefined ? `${state.year!.year} ${state.event!.name}` : `${state.event!.name}`;
    let pageType = "Results"
    if (state.page === "status") {
        pageType = "Status"
    } else if (state.page === "awards") {
        pageType = "Awards"
    } else if (state.page === "registration") {
        pageType = "Registration"
    } else if (state.page === "pntf") {
        pageType = "PNTF Championship Rankings"
    } else if (state.page === "pntf-awards") {
        pageType = "PNTF Championship Awards"
    } else if (state.page === "ytp-awards") {
        pageType = "YTP Awards"
    } else if (state.page === "ytp-series") {
        pageType = "YTP Series"
    } else if (state.page === "pntf-youth") {
        pageType = "PNTF Youth Championship Results"
    } else if (state.page === "team-results") {
        pageType = "Team Results"
    } else if (state.page === "series") {
        pageType = "Series Results"
    }
    return (
        <div className="qr-holder">
            <div className="qr-buffer" />
            <h1 className="qr-label display-4">{codeName}</h1>
            <h1 className="qr-label display-4">{pageType}</h1>
            <QR value={href} ecLevel='H' size={350} quietZone={10} bgColor='#FFFFFF' fgColor='#5c6c7d' qrStyle='dots' eyeRadius={20} />
            <h1 className="qr-label display-4">Chronokeep</h1>
        </div>
    )
}

export default QRCode;