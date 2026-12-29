import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { GeoJSONSource, LngLatBounds, Map as MapLibre, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { Course, lineBetween, loopParts, placeAt, Spot } from '../helpers/course';
import { CoursePlace } from '../helpers/coursePlaces';
import { CourseMarker } from '../helpers/coursePosition';

setWorkerUrl(workerUrl);

const STYLE = import.meta.env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";
const COURSE_COLOR = "#dc2828";
const LOOP_COLOR = "#8a3cc4";

interface CourseMapProps {
    course: Course
    markers: CourseMarker[]
    // points of interest, such as aid stations
    places: CoursePlace[]
    // where the runner might be, or null if they aren't on the course
    runner: number | null
    // the spot on the elevation chart that's being pointed at
    pointed: number | null
    // says what's at a marker, a line for each thing there
    describe: (marker: CourseMarker) => string[]
}

const lineFeature = (coordinates: Spot[], loop: boolean) => ({
    type: "Feature" as const,
    properties: { loop },
    geometry: { type: "LineString" as const, coordinates },
});

const labelFeatures = (markers: CourseMarker[]) => ({
    type: "FeatureCollection" as const,
    features: markers.map(marker => ({
        type: "Feature" as const,
        properties: { label: marker.label },
        geometry: { type: "Point" as const, coordinates: marker.place },
    })),
});

function addCourse(map: MapLibre, course: Course, markers: CourseMarker[]) {
    map.addSource("course", {
        type: "geojson",
        data: {
            type: "FeatureCollection",
            features: [lineFeature(course.line, false), ...loopParts(course).map(part => lineFeature(lineBetween(course, part.from, part.to), true))],
        },
    });
    map.addSource("labels", { type: "geojson", data: labelFeatures(markers) });
    map.addLayer({
        id: "course-edge", type: "line", source: "course",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 8 },
    });
    map.addLayer({
        id: "course-line", type: "line", source: "course",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ["case", ["get", "loop"], LOOP_COLOR, COURSE_COLOR], "line-width": 4 },
    });
    // the map leaves out names that would run into each other, and shows them once there's room
    map.addLayer({
        id: "course-labels", type: "symbol", source: "labels",
        layout: {
            "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 13,
            "text-variable-anchor": ["bottom", "left", "right", "top"], "text-radial-offset": 1.1,
        },
        paint: { "text-color": "#1a1a1a", "text-halo-color": "#ffffff", "text-halo-width": 2 },
    });
}

// Makes a dot that's placed on the map, without anything in it.
function dot(className: string): HTMLDivElement {
    const output = document.createElement("div");
    output.className = className;
    return output;
}

// Puts a button on the map that opens a list of what's there.
function addButton(map: MapLibre, button: HTMLButtonElement, place: Spot, lines: string[]): Marker {
    button.type = "button";
    button.setAttribute("aria-label", lines.join(", "));
    const list = document.createElement("div");
    list.className = "course-popup";
    for (const line of lines) {
        const row = document.createElement("div");
        row.textContent = line;
        list.appendChild(row);
    }
    return new Marker({ element: button })
        .setLngLat(place)
        .setPopup(new Popup({ offset: 12 }).setDOMContent(list))
        .addTo(map);
}

/** Shows a course on a map with its segments, and where the runner might be. */
function CourseMap(props: CourseMapProps) {
    const { course, markers, places, runner, pointed, describe } = props;
    const box = useRef<HTMLDivElement>(null);
    const map = useRef<MapLibre | null>(null);
    const runnerMarker = useRef<Marker | null>(null);
    const pointedMarker = useRef<Marker | null>(null);
    const latest = useRef(markers);
    latest.current = markers;
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (null === box.current) {
            return;
        }
        let created: MapLibre;
        try {
            const bounds = new LngLatBounds();
            course.line.forEach(spot => bounds.extend(spot));
            created = new MapLibre({
                container: box.current,
                style: STYLE,
                bounds,
                // the map's credits are along the bottom
                fitBoundsOptions: { padding: { top: 45, left: 45, right: 45, bottom: 75 }, maxZoom: 16 },
                // scrolling the page past the map doesn't zoom it
                cooperativeGestures: true,
            });
        } catch {
            // the browser can't draw maps
            setFailed(true);
            return;
        }
        created.addControl(new NavigationControl({ showCompass: false }));
        // the course shows without waiting for the map under it
        created.on("style.load", () => addCourse(created, course, latest.current));
        map.current = created;
        return () => {
            map.current = null;
            runnerMarker.current = null;
            pointedMarker.current = null;
            created.remove();
        };
    }, [course]);

    // these go on first, so they're under the segments
    useEffect(() => {
        const current = map.current;
        if (null === current) {
            return;
        }
        const shown = places.map(place => {
            const button = document.createElement("button");
            button.className = "course-place";
            button.style.background = place.kind.color;
            button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${place.kind.icon}"/></svg>`;
            return addButton(current, button, place.place, [place.name, place.also].filter(x => x.length > 0));
        });
        return () => {
            shown.forEach(marker => marker.remove());
        };
    }, [course, places]);

    // the segments, which change when the runner gets to another one
    useEffect(() => {
        const current = map.current;
        if (null === current) {
            return;
        }
        const shown = markers.map(marker => {
            const button = document.createElement("button");
            button.className = `course-pin ${marker.items.some(item => null !== item.result) ? "course-pin-passed" : ""}`;
            return addButton(current, button, marker.place, describe(marker));
        });
        void current.getSource<GeoJSONSource>("labels")?.setData(labelFeatures(markers));
        return () => {
            shown.forEach(marker => marker.remove());
        };
    }, [course, markers, describe]);

    useEffect(() => {
        if (null === map.current || null === runner) {
            runnerMarker.current?.remove();
            runnerMarker.current = null;
            return;
        }
        if (null === runnerMarker.current) {
            const element = dot("course-runner");
            element.setAttribute("role", "img");
            element.setAttribute("aria-label", "Estimated position");
            element.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="15" cy="4" r="2.2"/><path d="M6.5 9.5 10 7l4 1.2-2.6 5 3.6 2.8v5M11.4 13.2 9.5 17H5.5M14 8.2l1.8 3 3 .6"/></svg>';
            runnerMarker.current = new Marker({ element }).setLngLat(placeAt(course, runner)).addTo(map.current);
        }
        runnerMarker.current.setLngLat(placeAt(course, runner));
    }, [course, runner]);

    useEffect(() => {
        if (null === map.current || null === pointed) {
            pointedMarker.current?.remove();
            pointedMarker.current = null;
            return;
        }
        if (null === pointedMarker.current) {
            pointedMarker.current = new Marker({ element: dot("course-pointed") }).setLngLat(placeAt(course, pointed)).addTo(map.current);
        }
        pointedMarker.current.setLngLat(placeAt(course, pointed));
    }, [course, pointed]);

    if (failed === true) {
        return (
            <div className="text-center text-secondary p-4">This browser can't show the map.</div>
        )
    }
    return (
        <div ref={box} className="course-map" role="region" aria-label="Course map" />
    )
}

export default CourseMap;
