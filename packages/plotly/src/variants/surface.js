import { GalaxyApi } from "galaxy-charts";
import { describeDataset, fetchChunk } from "@/describeDataset";

export default async function (datasetId) {
    const params = new URLSearchParams({
        data_type: "raw_data",
        provider: "dataset-column",
    }).toString();
    const [{ data: metaData }, { data: zData }, chunk] = await Promise.all([
        GalaxyApi().GET(`/api/datasets/${datasetId}`),
        GalaxyApi().GET(`/api/datasets/${datasetId}?${params}`),
        fetchChunk(datasetId),
    ]);
    const { dataStartOffset } = describeDataset(metaData, chunk);
    // Plotly surface expects a pure numeric matrix; every column is a z
    // value. The csv/tsv header and lines Galaxy hides are dropped, the
    // rest of the rows are used verbatim. Datasets with a row-label column
    // should be preprocessed (e.g. Galaxy's Cut tool) before plotting.
    const matrix = zData.data.slice(dataStartOffset).map((row) => row.map((val) => parseFloat(val)));
    const config = { responsive: true };
    const data = [
        {
            z: matrix,
            type: "surface",
        },
    ];
    const layout = {
        margin: {
            l: 0,
            r: 0,
            b: 0,
            t: 0,
        },
    };
    return { data, layout, config };
}
