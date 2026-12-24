import { QRCode as QR } from 'react-qrcode-logo';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

function NoCheckQRCode() {
    const href = window.location.href.slice(0, window.location.href.length - 3);
    useDocumentTitle(`Chronokeep - QRCode`);

    return (
        <div className="qr-holder">
            <div className="qr-buffer" />
            <QR value={href} ecLevel='H' size={350} quietZone={10} bgColor='#FFFFFF' fgColor='#5c6c7d' qrStyle='dots' eyeRadius={20} />
        </div>
    )
}

export default NoCheckQRCode;