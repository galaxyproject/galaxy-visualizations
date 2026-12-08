/* Numbers the columns, names them as Galaxy's preview does, and skips the leading lines Galaxy hides with data_line_offset. */
export function describeDataset(dataset, chunk = {}) {
    const columnTypes = dataset.metadata_column_types || [];
    const columnCount = Number(dataset.metadata_columns) || columnTypes.length;
    const columnNames = chunk.column_names || dataset.metadata_column_names || [];
    const columnTitles = Array.from({ length: columnCount }, (_, i) =>
        columnNames[i] ? `${i + 1}: ${columnNames[i]}` : `${i + 1}`,
    );
    const dataStartOffset = Number(chunk.data_line_offset) || 0;
    return { columnCount, columnTitles, dataStartOffset };
}
