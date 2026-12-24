import { useEffect, useState } from 'react'
import { CERTIFICATE_HEIGHT, CERTIFICATE_WIDTH, CertificateDetails, certificateText, drawCertificate } from '../helpers/certificateImage'

/** A finisher certificate, drawn as an image so it can be saved or shared. */
function FinisherCertificate({ name, event, time, date, certification }: CertificateDetails) {
    const [url, setUrl] = useState<string>()
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let current = true
        let made: string | undefined
        drawCertificate({ name, event, time, date, certification }).then(image => {
            if (current) {
                made = URL.createObjectURL(image)
                setUrl(made)
                setFailed(false)
            }
        }).catch(err => {
            if (current) {
                console.error('unable to draw the certificate', err)
                setFailed(true)
            }
        })
        return () => {
            current = false
            if (made !== undefined) {
                URL.revokeObjectURL(made)
            }
            setUrl(undefined)
        }
    }, [name, event, time, date, certification])

    const text = certificateText({ name, event, time, date, certification })
    if (failed) {
        return <p className="text-center m-4">{text}</p>
    }
    return (
        <div className="certificate mx-auto">
            {/* shown small, and opens at its full size */}
            <a href={url} target="_blank" rel="noreferrer">
                <img
                    className="certificate-image"
                    src={url}
                    alt={text}
                    width={CERTIFICATE_WIDTH}
                    height={CERTIFICATE_HEIGHT}
                />
            </a>
            { url !== undefined &&
                <div className="mx-auto fit-width my-3">
                    <a className="btn btn-danger btn-chronokeep" href={url} download="finisher-certificate.png">Download Certificate</a>
                </div>
            }
        </div>
    )
}

export default FinisherCertificate
