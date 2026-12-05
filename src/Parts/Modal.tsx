import { ModalProps } from "../Interfaces/props";

function Modal(props: ModalProps) {
    const showHideClassName = props.show ? "modal fade show display-block" : "modal fade";
    const closeOrCancel = props.saveText.length > 0 ? "Cancel" : "Close";
    return (
        <div className={showHideClassName} tabIndex={-1} role="dialog" >
            <div className="modal-dialog modal-dialog-centered modal-sm" role="document">
                <div className="modal-content">
                    <div className="modal-header">
                        <h5 className="modal-title">{props.title}</h5>
                    </div>
                    <div className="modal-body" id={props.id}>
                        {props.text}
                    </div>
                    <div className="modal-footer">
                        { props.saveText.length > 0 &&
                            <button type="button" className="btn btn-ck-solid" onClick={() => { props.save() }}>{props.saveText}</button>
                        }
                        <button type="button" className="btn btn-ck-outline" onClick={() => { props.handleClose() }}>{closeOrCancel}</button>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default Modal;