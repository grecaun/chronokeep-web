import { useEffect, useRef } from "react";

// LoadMore sits at the bottom of a list and calls onMore when it scrolls into view, so more of the list
// is shown as someone reaches its end. The button does the same for anyone who can't scroll to it.
function LoadMore(props: { label: string, onMore: () => void }) {
    const marker = useRef<HTMLDivElement>(null);
    const onMore = useRef(props.onMore);
    onMore.current = props.onMore;
    useEffect(() => {
        const element = marker.current;
        if (element === null || typeof IntersectionObserver === "undefined") {
            return;
        }
        // start loading a little before the bottom is reached
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting) === true) {
                onMore.current();
            }
        }, { rootMargin: "200px" });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return (
        <div className="ck-load-more text-center" ref={marker}>
            <button type="button" className="btn btn-ck-outline" onClick={props.onMore}>{props.label}</button>
        </div>
    );
}

export default LoadMore;
