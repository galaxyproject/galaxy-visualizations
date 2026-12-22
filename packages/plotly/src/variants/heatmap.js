import { GalaxyApi } from "galaxy-charts";
import { describeDataset, fetchChunk } from "@/describeDataset";

export function formatLabels(labels) {
    return labels.map((x, i) => (x !== undefined && x !== null && x !== "" ? String(x) : String(i)));
}

export function categoryAxis(labels, lng = 9) {
    const ticktext = labels.map((str) => (str.length > lng ? str.slice(0, lng) + "..." : str));
    return { type: "category", tickvals: labels, ticktext };
}

export default async function (datasetId) {
    // request dataset details
    const params = new URLSearchParams({
        data_type: "raw_data",
        provider: "dataset-column",
    }).toString();
    const [{ data: metaData }, { data: rawData }, chunk] = await Promise.all([
        GalaxyApi().GET(`/api/datasets/${datasetId}`),
        GalaxyApi().GET(`/api/datasets/${datasetId}?${params}`),
        fetchChunk(datasetId),
    ]);

    const { columnCount, columnNames, dataStartOffset } = describeDataset(metaData, chunk);

    // Label columns with column_names when Galaxy has them, otherwise by
    // their integer index. First column is always treated as row labels.
    const dataRows = rawData.data.slice(dataStartOffset);
    const xLabels =
        columnNames.length > 0
            ? columnNames.slice(1)
            : Array.from({ length: Math.max(0, columnCount - 1) }, (_, i) => i + 1);
    const yLabels = dataRows.map((row) => row[0]);
    const zMatrix = dataRows.map((row) => row.slice(1).map((val) => parseFloat(val)));

    const x = formatLabels(xLabels);
    const y = formatLabels(yLabels);
    const data = [
        {
            x,
            y,
            z: zMatrix,
            type: "heatmap",
            showscale: true,
            hoverongaps: false,
        },
    ];

    const layout = {
        margin: { l: 100, r: 0, b: 100, t: 20 },
        xaxis: categoryAxis(x),
        yaxis: categoryAxis(y),
    };

    const config = { responsive: true };

    const warning =
        rawData.data.length < metaData.metadata_data_lines
            ? `Displaying only the first ${rawData.data.length} rows.`
            : undefined;

    return { data, layout, config, warning };
}
