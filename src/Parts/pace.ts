import { unitMeters } from "./course";
import { FormatPace } from "./FormatTime";

/**
 * How long someone took for each mile or kilometer, such as 8:20 / mi. The desktop app's web server shows the same, so
 * change both together.
 * @returns The pace, or blank if it can't be worked out.
 */
export function paceOver(seconds: number, meters: number, unit: "mi" | "km"): string {
    if (seconds <= 0 || meters <= 0) {
        return "";
    }
    // converting units can leave a whole number of seconds a hair short
    return `${FormatPace(Math.floor(seconds / (meters / unitMeters(unit)) + 0.0001))} / ${unit}`;
}
