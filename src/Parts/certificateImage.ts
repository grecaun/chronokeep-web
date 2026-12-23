export interface CertificateDetails {
    name: string
    event: string
    time: string
    date: string
    certification: string
}

const TEMPLATE = '/certificate-template2.png'
// The size of the template, and what everything below is measured in.
export const CERTIFICATE_WIDTH = 800
export const CERTIFICATE_HEIGHT = 565
// Drawn at twice the size so the text is sharp on phones and in print.
const SCALE = 2
const TEXT_COLOR = '#212529'
// The text is centered a little below the middle, to stay clear of the ribbon.
const TEXT_CENTER = CERTIFICATE_HEIGHT * 0.55
const TEXT_WIDTH = 600
const LINE_HEIGHT = 1.5

interface Line {
    text: string
    size: number
    bold: boolean
    /** Space above the line. */
    gap: number
}

type Measure = (text: string, size: number, bold: boolean) => number

export function eventText(event: string): string {
    return `finished the ${event} with a time of`
}

export function certificateText({ name, event, time, date, certification }: CertificateDetails): string {
    return `${name} ${eventText(event)} ${time} on this day of ${date}`
        + (certification.length > 0 ? `. Course Certification: ${certification}` : '')
}

function wrap(text: string, fits: (text: string) => boolean): string[] {
    const lines: string[] = []
    let line = ''
    for (const word of text.split(/\s+/)) {
        const longer = line === '' ? word : `${line} ${word}`
        if (line !== '' && !fits(longer)) {
            lines.push(line)
            line = word
        } else {
            line = longer
        }
    }
    return [...lines, line]
}

/** Wraps the text, using the largest size that fits it in maxLines. */
function fit(text: string, measure: Measure, bold: boolean, largest: number, smallest: number, maxLines: number): Line[] {
    for (let size = largest; ; size -= 2) {
        const width = (part: string) => measure(part, size, bold)
        const lines = wrap(text, part => width(part) <= TEXT_WIDTH)
        if (size <= smallest || (lines.length <= maxLines && lines.every(line => width(line) <= TEXT_WIDTH))) {
            return lines.map(line => ({ text: line, size, bold, gap: 0 }))
        }
    }
}

export function certificateLines(details: CertificateDetails, measure: Measure): Line[] {
    const lines = [
        ...fit(details.name, measure, true, 60, 32, 1),
        ...fit(eventText(details.event), measure, false, 30, 18, 2),
        ...fit(details.time, measure, true, 60, 32, 1),
        ...fit(`on this day of ${details.date}`, measure, false, 30, 18, 1),
    ]
    if (details.certification.length > 0) {
        lines.push({ text: `Course Certification: ${details.certification}`, size: 12, bold: false, gap: 30 })
    }
    return lines
}

/** Draws a finisher certificate as a PNG. */
export async function drawCertificate(details: CertificateDetails): Promise<Blob> {
    const template = new Image()
    template.src = TEMPLATE
    await template.decode()

    const canvas = document.createElement('canvas')
    canvas.width = CERTIFICATE_WIDTH * SCALE
    canvas.height = CERTIFICATE_HEIGHT * SCALE
    const context = canvas.getContext('2d')
    if (context === null) {
        throw new Error('no canvas to draw on')
    }
    context.scale(SCALE, SCALE)
    context.imageSmoothingQuality = 'high'
    context.drawImage(template, 0, 0, CERTIFICATE_WIDTH, CERTIFICATE_HEIGHT)
    context.fillStyle = TEXT_COLOR
    context.textAlign = 'center'

    const family = getComputedStyle(document.body).fontFamily
    const setFont = (size: number, bold: boolean) => {
        context.font = `${bold ? 'bold ' : ''}${size}px ${family}`
    }
    const lines = certificateLines(details, (text, size, bold) => {
        setFont(size, bold)
        return context.measureText(text).width
    })

    const height = lines.reduce((total, line) => total + line.gap + line.size * LINE_HEIGHT, 0)
    let top = TEXT_CENTER - height / 2
    for (const line of lines) {
        setFont(line.size, line.bold)
        const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = context.measureText(line.text)
        const lineHeight = line.size * LINE_HEIGHT
        top += line.gap
        // the max width squeezes a single word that's still too long at the smallest size
        context.fillText(line.text, CERTIFICATE_WIDTH / 2, top + (lineHeight + ascent - descent) / 2, TEXT_WIDTH)
        top += lineHeight
    }

    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob !== null ? resolve(blob) : reject(new Error('the image could not be made')), 'image/png')
    })
}
