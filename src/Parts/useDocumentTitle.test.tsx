import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { useDocumentTitle } from './useDocumentTitle'

function Titled(props: { title: string | null }) {
    useDocumentTitle(props.title)
    return null
}

describe('useDocumentTitle', () => {
    it('sets the title', () => {
        document.title = 'before'
        render(<Titled title="Chronokeep - Events" />)
        expect(document.title).toBe('Chronokeep - Events')
    })

    it('follows a title that changes', () => {
        const { rerender } = render(<Titled title="Chronokeep - Results" />)
        rerender(<Titled title="Chronokeep - Test Race Results" />)
        expect(document.title).toBe('Chronokeep - Test Race Results')
    })

    it('leaves the title alone for null', () => {
        document.title = 'Chronokeep - 404 - Off Course'
        render(<Titled title={null} />)
        expect(document.title).toBe('Chronokeep - 404 - Off Course')
    })
})
