import { KeyboardEvent, PointerEvent, useMemo, useState } from 'react';
import { Course, CourseRun, heightAt, Leg, spotAt } from '../helpers/course';

// A flat course isn't stretched to look like it has mountains.
const LEAST_RANGE = 30;
const WIDTH = 1000;
const HEIGHT = 100;
// how far each press of an arrow key goes
const KEY_STEP = 0.02;
// spots closer together than this look the same
const LEAST_WIDTH = 0.5;

interface ElevationChartProps {
    course: Course
    run: CourseRun
    // how far into the race the runner might be, or null if they aren't on the course
    runner: number | null
    // how far into the race they've been
    done: number
    describe: (meters: number) => string
    height: (meters: number) => string
    // told how far along the line is being pointed at, or null when nothing is
    onPoint: (along: number | null) => void
}

/**
 * Draws how high a course is as it's run, with every time through each loop. Pointing at it says how high and how far
 * into the race that is.
 */
function ElevationChart(props: ElevationChartProps) {
    const { course, run, runner, done } = props;
    const [pointed, setPointed] = useState<number | null>(null);
    const heights = course.heights ?? [];
    const high = Math.max(...heights);
    const lowest = Math.min(...heights);
    const range = Math.max(LEAST_RANGE, high - lowest);
    const low = lowest - (range - (high - lowest)) / 2;
    const x = (meters: number) => meters / run.meters * WIDTH;
    const y = (along: number) => HEIGHT - 2 - (heightAt(course, along) - low) / range * (HEIGHT - 6);
    // where someone who's run this far is on the chart
    const top = (meters: number) => percent(y(spotAt(run, meters)?.along ?? 0), HEIGHT);
    const parts = useMemo(() => {
        const step = course.length / (heights.length - 1);
        return run.legs.map(leg => {
            const spots = [`${x(leg.start).toFixed(1)},${y(leg.from).toFixed(1)}`];
            let last = x(leg.start);
            for (let i = Math.floor(leg.from / step) + 1; i * step < leg.to; i++) {
                const next = x(leg.start + (leg.end - leg.start) * (i * step - leg.from) / (leg.to - leg.from));
                if (next - last >= LEAST_WIDTH) {
                    spots.push(`${next.toFixed(1)},${y(i * step).toFixed(1)}`);
                    last = next;
                }
            }
            spots.push(`${x(leg.end).toFixed(1)},${y(leg.to).toFixed(1)}`);
            return { leg, path: spots.join(" L") };
        });
    }, [course, run]); // eslint-disable-line react-hooks/exhaustive-deps -- everything else comes from these
    // whether another time through a loop starts here
    const again = (leg: Leg, index: number) => index > 0 && leg.lap > 1 && leg.lap !== run.legs[index - 1].lap;
    const lines = useMemo(() => parts.map(({ leg, path }, index) =>
        <g key={index} className={leg.lap > 0 ? "course-chart-loop" : "course-chart-course"}>
            <path className="course-chart-area" d={`M${path} L${x(leg.end)},${HEIGHT} L${x(leg.start)},${HEIGHT} Z`} />
            <path className="course-chart-line" d={`M${path}`} vectorEffect="non-scaling-stroke" />
            { again(leg, index) &&
                <path className="course-chart-again" d={`M${x(leg.start)},${HEIGHT} L${x(leg.start)},${y(leg.from)}`} vectorEffect="non-scaling-stroke" />
            }
        </g>
    ), [parts]); // eslint-disable-line react-hooks/exhaustive-deps -- everything else comes from these
    const point = (meters: number | null) => {
        setPointed(meters);
        props.onPoint(null === meters ? null : spotAt(run, meters)?.along ?? null);
    };
    const move = (e: PointerEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        if (box.width > 0) {
            point(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * run.meters);
        }
    };
    const key = (e: KeyboardEvent) => {
        const step = "ArrowRight" === e.key ? KEY_STEP : "ArrowLeft" === e.key ? -KEY_STEP : 0;
        if (0 !== step) {
            e.preventDefault();
            point(Math.min(run.meters, Math.max(0, (pointed ?? 0) + step * run.meters)));
        }
    };
    return (
        <div className="d-flex">
            <div className="course-chart-axis text-secondary">
                <span>{props.height(high)}</span>
                <span>{props.height(lowest)}</span>
            </div>
            <div className="course-chart" role="slider" tabIndex={0} aria-label="Elevation along the course"
                aria-valuemin={0} aria-valuemax={Math.round(run.meters)} aria-valuenow={Math.round(pointed ?? 0)}
                aria-valuetext={props.describe(pointed ?? 0)}
                onPointerMove={move} onPointerDown={move} onPointerLeave={() => point(null)} onKeyDown={key} onBlur={() => point(null)}>
                {/* drawn twice, with what they've done showing from one and the rest from the other */}
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: `inset(0 0 0 ${percent(done, run.meters)})` }}>
                    {lines}
                </svg>
                <svg className="course-chart-done" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: `inset(0 ${percent(run.meters - done, run.meters)} 0 0)` }}>
                    {lines}
                </svg>
                { null !== runner &&
                    <span className="course-chart-dot course-chart-runner" style={{ left: percent(runner, run.meters), top: top(runner) }} />
                }
                { null !== pointed &&
                    <>
                        <span className="course-chart-cross" style={{ left: percent(pointed, run.meters) }} />
                        <span className="course-chart-dot" style={{ left: percent(pointed, run.meters), top: top(pointed) }} />
                        <span className={`course-chart-tip ${pointed > run.meters / 2 ? "course-chart-tip-left" : ""}`} style={{ left: percent(pointed, run.meters) }}>
                            {props.describe(pointed)}
                        </span>
                    </>
                }
            </div>
        </div>
    )
}

const percent = (value: number, whole: number) => `${value / whole * 100}%`;

export default ElevationChart;
