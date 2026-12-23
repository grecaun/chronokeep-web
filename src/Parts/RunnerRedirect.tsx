import { generatePath, Navigate, useParams } from 'react-router-dom'

/** Sends an old certificate link to the runner's page. */
function RunnerRedirect() {
    const { slug = '', year = '', bib = '' } = useParams()
    return <Navigate to={generatePath('/results/:slug/:year/:bib', { slug, year, bib })} replace />
}

export default RunnerRedirect
