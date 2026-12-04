import { CSSProperties } from 'react';

// Icon draws an SVG in the color of the text around it, so a button can change its icon's color
// the same way a link changes color, such as turning red on hover.
function Icon(props: { src: string, alt: string }) {
    const style = { '--ck-icon': `url("${props.src}")` } as CSSProperties;
    return (
        <span role="img" aria-label={props.alt} className="ck-icon" style={style} />
    )
}

export default Icon;
