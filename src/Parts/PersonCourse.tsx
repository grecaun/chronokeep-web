import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Segment, TimeResult } from '../Interfaces/types';
import { climb, Course, heightAt, metersAt, readCourse, runCourse, unitMeters } from './course';
import { CourseMarker, estimatePosition, markersOf, readsOf } from './coursePosition';
import ElevationChart from './ElevationChart';
import FormatTime from './FormatTime';
import { readTime } from '../loaders/live';

// The map is big, so it's only downloaded for people whose distance has a course.
const CourseMap = lazy(() => import('./CourseMap').catch(() => ({ default: MapMissing })));

// how often the runner is moved
const MOVE_INTERVAL = 5000;

function MapMissing() {
    return (
        <div className="text-center text-secondary p-4">The map couldn't be loaded.</div>
    )
}

interface PersonCourseProps {
    gpx: string
    results: TimeResult[]
    segments: Segment[]
    // how long the distance is, and in what unit, when it's known
    length: number
    unit: string
    eventType: string
    // what to call them, or null if they're anonymous
    name: string | null
}

function PersonCourse(props: PersonCourseProps) {
    const course = useMemo(() => readCourse(props.gpx), [props.gpx]);
    if (null === course) {
        return null;
    }
    return (
        <CourseCard {...props} course={course} />
    )
}

function CourseCard(props: PersonCourseProps & { course: Course }) {
    const { course, results, segments, eventType, name } = props;
    const [now, setNow] = useState(() => Date.now());
    const [pointed, setPointed] = useState<number | null>(null);
    // distances from before their lengths were sent only have the finish's
    const finish = segments.find(seg => "Finish" === seg.name.trim());
    const known = props.length > 0 && unitMeters(props.unit) > 0;
    const unit = known === true ? props.unit : unitMeters(finish?.distance_unit ?? "") > 0 ? finish!.distance_unit : "mi";
    const official = (known === true ? props.length : finish?.distance_value ?? 0) * unitMeters(unit);
    const laps = "time" === eventType || "backyardultra" === eventType;

    const run = useMemo(() => runCourse(course, official, laps), [course, official, laps]);
    const reads = useMemo(() => readsOf(results, segments, run, eventType), [results, segments, run, eventType]);
    const markers = useMemo(() => markersOf(course, run, segments, reads, eventType), [course, run, segments, reads, eventType]);
    const estimate = estimatePosition(results, reads, segments, run, eventType, now);
    const moving = null !== estimate && estimate.due === false;

    useEffect(() => {
        // new results can come in between moves
        setNow(Date.now());
    }, [results]);
    useEffect(() => {
        if (null === estimate) {
            return;
        }
        const timer = setInterval(() => setNow(Date.now()), MOVE_INTERVAL);
        return () => clearInterval(timer);
    }, [null === estimate]); // eslint-disable-line react-hooks/exhaustive-deps -- it only matters whether there is one

    const distance = useCallback((meters: number) => {
        const value = meters / unitMeters(unit);
        return `${value.toFixed("mi" === unit || "km" === unit ? 2 : 0)} ${unit}`;
    }, [unit]);
    const height = (meters: number) => "km" === unit || "m" === unit
        ? `${Math.round(meters).toLocaleString()} m`
        : `${Math.round(meters / 0.3048).toLocaleString()} ft`;
    const describeSpot = (along: number) => {
        const meters = metersAt(run, along);
        return `${null === meters ? "" : `${distance(meters)}, `}${height(heightAt(course, along))}`;
    };
    const describeMarker = useCallback((marker: CourseMarker) => marker.items.map(item => {
        const time = null === item.result ? "" : FormatTime(item.result.chip_seconds, item.result.chip_milliseconds, item.result);
        return [item.name, item.meters > 0 ? distance(item.meters) : "", time].filter(x => x.length > 0).join(" - ");
    }), [distance]);

    const climbed = null !== course.heights ? climb(course, run) : null;
    const last = reads.length > 0 ? reads[reads.length - 1] : null;
    const seen = readTime(last?.result.local_time);
    return (
        <div className="container-lg lg-max-width m-4 mx-auto shadow p-4">
            <div className="h2 text-center text-important">Course</div>
            <Suspense fallback={<div className="course-map" />}>
                <CourseMap course={course} markers={markers} runner={estimate?.along ?? null} pointed={pointed} describe={describeMarker} />
            </Suspense>
            { null !== estimate && null !== last &&
                <div className="text-center mt-3">
                    <div className="h5 mb-1">
                        <span className="badge course-estimate me-2">Estimate</span>
                        {`${name ?? "Runner"} is about ${distance(estimate.meters)} in`}
                        {laps === true ? `, on ${"time" === eventType ? "lap" : "hour"} ${estimate.lap}` : estimate.laps > 1 ? `, on loop ${estimate.lap} of ${estimate.laps}` : ""}
                    </div>
                    <div className="text-secondary">
                        {`Guessed from their pace${null === seen ? "" : ` since ${last.result.segment} at ${new Date(seen).toLocaleTimeString()}`}. ${moving === true ? "Their real position could be different." : "They should be at the next timing point any time now."}`}
                    </div>
                </div>
            }
            { null !== climbed &&
                <div className="mt-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-baseline mb-1">
                        <span className="h5 m-0">Elevation</span>
                        <span>{`${height(climbed.up)} up, ${height(climbed.down)} down${laps === true ? " each lap" : ""}`}</span>
                    </div>
                    <ElevationChart course={course} runner={estimate?.along ?? null} describe={describeSpot} height={height} onPoint={setPointed} />
                    <div className="text-end small">
                        <a className="text-secondary" href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">Elevation: Terrain Tiles</a>
                    </div>
                </div>
            }
        </div>
    )
}

export default PersonCourse;
