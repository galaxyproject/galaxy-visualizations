import { GalaxyApi } from "galaxy-charts";
import { describeDataset, fetchChunk } from "@/describeDataset";

function formatLabels(labels, lng = 9) {
    return labels.map((x, i) => {
        if (x !== undefined && x !== null && x !== "") {
            const str = String(x);
            return str.length > lng ? str.slice(0, lng) + "..." : str;
        } else {
            return i;
        }
    });
}

export function categoryAxis(labels) {
    return { type: "category", labelalias: Object.fromEntries(formatLabels(labels).map((label, i) => [i, label])) };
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

    const data = [
        {
            x: xLabels.map((_, i) => i),
            y: yLabels.map((_, i) => i),
            z: zMatrix,
            type: "heatmap",
            showscale: true,
            hoverongaps: false,
        },
    ];

    const layout = {
        margin: { l: 100, r: 0, b: 100, t: 20 },
        xaxis: categoryAxis(xLabels),
        yaxis: categoryAxis(yLabels),
    };

    const config = { responsive: true };

    const warning =
        rawData.data.length < metaData.metadata_data_lines
            ? `Displaying only the first ${rawData.data.length} rows.`
            : undefined;

    return { data, layout, config, warning };
}
