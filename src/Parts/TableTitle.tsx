import { Pager } from './PagedTable';

/**
 * A results table's first row: its title (when it has one) with the course certification, and when the table has
 * more than one page, arrows either side to change the page from the top. A table without a title still gets a
 * row for the arrows when it has pages.
 */
function TableTitle(props: { title: string, showTitle: boolean, certification?: string, colSpan: number, pager: Pager | null }) {
    const { title, showTitle, certification, colSpan, pager } = props;
    if (!showTitle && pager === null) {
        return null;
    }
    return (
        <tr>
            <th className={showTitle ? 'table-distance-header text-important text-center' : 'table-pages-header text-center'} colSpan={colSpan}>
                <div className="table-title">
                    {pager?.previous}
                    <div className="table-title-text">
                        { showTitle && title }
                        { showTitle && certification !== undefined &&
                            <div className='chronokeep-certification'>Course Certification: {certification}</div>
                        }
                    </div>
                    {pager?.next}
                </div>
            </th>
        </tr>
    );
}

export default TableTitle;
