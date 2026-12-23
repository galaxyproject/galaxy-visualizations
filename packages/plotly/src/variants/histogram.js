import { useColumnsStore } from "galaxy-charts";
import { fetchDataStartOffset, sliceColumns } from "@/describeDataset";
import { columnsWarning } from "@/columnsWarning";

export const KEYS = ["x"];

const columnsStore = useColumnsStore();

export default async function (datasetId, settings, tracks, positions = tracks.map((_, index) => index)) {
    const layout = {
        xaxis: {
            title: {
                text: settings.x_axis_label,
            },
        },
        yaxis: {
            title: {
                text: settings.y_axis_label,
            },
        },
    };
    const config = { responsive: true };
    const [dataStartOffset, columnsList] = await Promise.all([
        fetchDataStartOffset(datasetId),
        columnsStore.fetchColumns(datasetId, tracks, KEYS),
    ]);
    sliceColumns(columnsList, dataStartOffset);
    const data = [];
    columnsList.forEach((columns, index) => {
        const track = tracks[index];
        data.push({
            marker: {
                color: track.color,
            },
            name: `${track.name} (${positions[index] + 1})`,
            type: "histogram",
            x: columns.x,
        });
    });
    return { data, layout, config, warning: columnsWarning(tracks, KEYS) };
}
