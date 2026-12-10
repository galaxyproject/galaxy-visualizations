import { GalaxyApi } from "galaxy-charts";

/* Derive rendering signals from Galaxy's dataset metadata and display chunk.
 * Data starts after the csv/tsv header line or the lines Galaxy hides with
 * data_line_offset, whichever is further. Column names only label. */
export function describeDataset(metaData, chunk = {}) {
    const columnTypes = metaData.metadata_column_types || [];
    const columnCount = Number(metaData.metadata_columns) || columnTypes.length;
    const columnNames = metaData.metadata_column_names;
    const hasNames = columnCount > 0 && Array.isArray(columnNames) && columnNames.length === columnCount;
    const headerOffset = metaData.extension === "csv" || metaData.extension === "tsv" ? 1 : 0;
    return {
        columnCount,
        columnNames: hasNames ? columnNames : [],
        columnTypes,
        dataStartOffset: Math.max(headerOffset, Number(chunk.data_line_offset) || 0),
    };
}

/* Fetch the first display chunk for data_line_offset. */
export async function fetchChunk(datasetId) {
    try {
        const { data } = await GalaxyApi().GET(`/api/datasets/${datasetId}/display?offset=0&ck_size=1`);
        return data || {};
    } catch (e) {
        console.debug("[plotly] Failed to retrieve the display chunk.", e);
        return {};
    }
}

/* Convenience: fetch dataset metadata and the display chunk and return
 * just the row offset that data starts at. */
export async function fetchDataStartOffset(datasetId) {
    const [{ data: metaData }, chunk] = await Promise.all([
        GalaxyApi().GET(`/api/datasets/${datasetId}`),
        fetchChunk(datasetId),
    ]);
    return describeDataset(metaData, chunk).dataStartOffset;
}

/* Drop the leading `offset` rows from each track's column arrays in place.
 * Used after columnsStore.fetchColumns to honor Galaxy's header contract
 * without poisoning the store's cache. */
export function sliceColumns(columnsList, offset) {
    if (offset > 0) {
        columnsList.forEach((track) => {
            for (const key in track) {
                if (Array.isArray(track[key])) {
                    track[key] = track[key].slice(offset);
                }
            }
        });
    }
}
