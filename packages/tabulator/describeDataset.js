const LINES = 99999;

/* Galaxy shows a tabular dataset line for line, with column names from
 * metadata above it. The first display chunk carries the names Galaxy's own
 * preview uses and the number of leading lines it hides (data_line_offset). */
export function describeDataset(dataset, chunk = {}) {
    const columnTypes = dataset.metadata_column_types || [];
    const columnCount = Number(dataset.metadata_columns) || columnTypes.length;
    const columnNames = chunk.column_names || dataset.metadata_column_names || [];
    const columnTitles = Array.from({ length: columnCount }, (_, i) =>
        columnNames[i] ? `${i + 1}: ${columnNames[i]}` : `${i + 1}`,
    );
    const dataStartOffset = Number(chunk.data_line_offset) || 0;
    const dataLines = Number(dataset.metadata_data_lines);
    const commentLines = Number(dataset.metadata_comment_lines) || 0;
    const totalRows = dataLines ? dataLines + commentLines - dataStartOffset : LINES;
    return { columnCount, columnTitles, dataStartOffset, totalRows };
}
