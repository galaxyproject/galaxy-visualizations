const LINES = 99999;
const HEADER_EXTENSIONS = ["csv", "tsv"];

/* Derive immutable rendering signals from Galaxy's dataset metadata.
 * Galaxy's datatype contract: tsv/csv always have a header (column_names
 * is the first row, data_lines excludes it). Tabular column_names come from
 * tool metadata, not from the file, and its # comment lines are dropped by
 * the provider. The dataset-column provider splits and type-coerces
 * server-side per column_types, so the client just needs to know how many
 * rows to skip and what to title each column with. */
export function describeDataset(dataset) {
    const columnTypes = dataset.metadata_column_types || [];
    const columnCount = Number(dataset.metadata_columns) || columnTypes.length;
    const columnNames = dataset.metadata_column_names;
    const hasNames = columnCount > 0 && Array.isArray(columnNames) && columnNames.length === columnCount;
    const hasHeader = hasNames && HEADER_EXTENSIONS.includes(dataset.extension);
    const titles = hasNames ? columnNames : columnTypes;
    const columnTitles = Array.from({ length: columnCount }, (_, i) => titles[i] ?? "");
    const totalDataRows = dataset.metadata_data_lines || LINES;
    return { columnCount, columnTitles, dataStartOffset: hasHeader ? 1 : 0, totalDataRows };
}
