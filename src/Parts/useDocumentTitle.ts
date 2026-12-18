import { useEffect } from 'react';

// useDocumentTitle sets the browser tab's title once the page has drawn, rather than while it's being
// drawn. A page showing ErrorMsg passes null so the error's own title (its status, or off course for a
// 404) stays.
export function useDocumentTitle(title: string | null) {
    useEffect(() => {
        if (title !== null) {
            document.title = title;
        }
    }, [title]);
}
