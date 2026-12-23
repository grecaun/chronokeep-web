import { KeyboardEvent, PointerEvent, useState } from 'react';
import { Course, heightAt, loopParts } from './course';

// A flat course isn't stretched to look like it has mountains.
const LEAST_RANGE = 30;
const WIDTH = 1000;
const HEIGHT = 100;
// how far each press of an arrow key goes
const KEY_STEP = 0.02;

interface ElevationChartProps {
    course: Course
    // where the runner might be, or null if they aren't on the course
    runner: number | null
    describe: (along: number) => string
    height: (meters: number) => string
    onPoint: (along: number | null) => void
}

/** Draws how high a course is along it. Pointing at it says how high and how far along that is. */
function ElevationChart(props: ElevationChartProps) {
    const { course, runner } = props;
    const [pointed, setPointed] = useState<number | null>(null);
    const heights = course.heights ?? [];
    const high = Math.max(...heights);
    const lowest = Math.min(...heights);
    const range = Math.max(LEAST_RANGE, high - lowest);
    const low = lowest - (range - (high - lowest)) / 2;
    const x = (along: number) => along / course.length * WIDTH;
    const y = (along: number) => HEIGHT - 2 - (heightAt(course, along) - low) / range * (HEIGHT - 6);
    const path = (from: number, to: number) => {
        const spots = [from, ...heights.map((_, index) => index / (heights.length - 1) * course.length).filter(along => along > from && along < to), to];
        return spots.map(along => `${x(along).toFixed(1)},${y(along).toFixed(1)}`).join(" L");
    };
    const point = (along: number | null) => {
        setPointed(along);
        props.onPoint(along);
    };
    const move = (e: PointerEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        if (box.width > 0) {
            point(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * course.length);
        }
    };
    const key = (e: KeyboardEvent) => {
        const step = "ArrowRight" === e.key ? KEY_STEP : "ArrowLeft" === e.key ? -KEY_STEP : 0;
        if (0 !== step) {
            e.preventDefault();
            point(Math.min(course.length, Math.max(0, (pointed ?? 0) + step * course.length)));
        }
    };
    const parts = [{ from: 0, to: course.length, color: "course" }, ...loopParts(course).map(part => ({ ...part, color: "loop" }))];
    const percent = (value: number, whole: number) => `${value / whole * 100}%`;
    return (
        <div className="d-flex">
            <div className="course-chart-axis text-secondary">
                <span>{props.height(high)}</span>
                <span>{props.height(lowest)}</span>
            </div>
            <div className="course-chart" role="slider" tabIndex={0} aria-label="Elevation along the course"
                aria-valuemin={0} aria-valuemax={Math.round(course.length)} aria-valuenow={Math.round(pointed ?? 0)}
                aria-valuetext={props.describe(pointed ?? 0)}
                onPointerMove={move} onPointerDown={move} onPointerLeave={() => point(null)} onKeyDown={key} onBlur={() => point(null)}>
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                    { parts.map((part, index) =>
                        <g key={index} className={`course-chart-${part.color}`}>
                            <path className="course-chart-area" d={`M${path(part.from, part.to)} L${x(part.to)},${HEIGHT} L${x(part.from)},${HEIGHT} Z`} />
                            <path className="course-chart-line" d={`M${path(part.from, part.to)}`} vectorEffect="non-scaling-stroke" />
                        </g>
                    )}
                </svg>
                { null !== runner &&
                    <span className="course-chart-dot course-chart-runner" style={{ left: percent(x(runner), WIDTH), top: percent(y(runner), HEIGHT) }} />
                }
                { null !== pointed &&
                    <>
                        <span className="course-chart-cross" style={{ left: percent(x(pointed), WIDTH) }} />
                        <span className="course-chart-dot" style={{ left: percent(x(pointed), WIDTH), top: percent(y(pointed), HEIGHT) }} />
                        <span className={`course-chart-tip ${pointed > course.length / 2 ? "course-chart-tip-left" : ""}`} style={{ left: percent(x(pointed), WIDTH) }}>
                            {props.describe(pointed)}
                        </span>
                    </>
                }
            </div>
        </div>
    )
}

export default ElevationChart;
