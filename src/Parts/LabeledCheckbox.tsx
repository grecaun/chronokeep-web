// LabeledCheckbox is a checkbox with its label beside it, ticked in the site's grey like the switches.
function LabeledCheckbox(props: { id: string, label: string, checked: boolean, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, disabled?: boolean }) {
    return (
        <div className="form-check ck-check">
            <input className="form-check-input" type="checkbox" id={props.id} checked={props.checked} onChange={props.onChange} disabled={props.disabled} />
            <label className="form-check-label" htmlFor={props.id}>{props.label}</label>
        </div>
    );
}

export default LabeledCheckbox;
