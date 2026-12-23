import { useColumnsStore } from "galaxy-charts";
import { schemeColors } from "@/colorSchemes";
import { fetchDataStartOffset, sliceColumns } from "@/describeDataset";
import { columnsWarning } from "@/columnsWarning";

const MARGIN = 30;
const XGAP = 0.1;
const YGAP = 0.3;

export const KEYS = ["labels", "values"];

const columnsStore = useColumnsStore();

export default async function (datasetId, settings, tracks, positions = tracks.map((_, index) => index)) {
    const [dataStartOffset, columnsList] = await Promise.all([
        fetchDataStartOffset(datasetId),
        columnsStore.fetchColumns(datasetId, tracks, KEYS),
    ]);
    sliceColumns(columnsList, dataStartOffset);
    const count = columnsList.length;
    if (count === 0) {
        return { data: [], layout: {}, config: { responsive: true }, warning: columnsWarning(tracks, KEYS) };
    }
    const columns = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / columns);
    const annotations = [];
    const layout = {
        annotations,
        legend: { traceorder: "normal" },
        grid: { rows, columns, xgap: XGAP, ygap: YGAP },
        margin: { l: MARGIN, r: MARGIN, t: MARGIN, b: MARGIN },
        showlegend: Boolean(settings.showlegend),
    };
    const config = { responsive: true };
    const data = [];
    const xDomainWidth = (1 - ((columns - 1) * XGAP) / columns) / columns;
    const yDomainHeight = (1 - ((rows - 1) * YGAP) / rows) / rows;
    const maxChars = Math.floor((xDomainWidth / (1 / columns)) * 20);
    columnsList.forEach((columnsData, index) => {
        const track = tracks[index] || { name: `Track ${index + 1}` };
        const row = Math.floor(index / columns);
        const column = index % columns;
        const valueCount = columnsData.values.length;
        const colors = schemeColors(settings.colorschema, valueCount);
        data.push({
            automargin: true,
            domain: { row, column },
            hole: settings.hole,
            hoverinfo: settings.hoverinfo || "label+value+percent",
            labels: columnsData.labels,
            marker: { colors },
            name: `${track.name} (${positions[index] + 1})`,
            sort: Boolean(settings.sort),
            textinfo: settings.textinfo || "label+percent",
            textposition: "inside",
            type: "pie",
            values: columnsData.values,
        });
        const x = (column + 0.5) * xDomainWidth + (column * XGAP) / columns;
        const y = 1 - ((row + 1) * yDomainHeight + (row * YGAP) / rows);
        let label = track.name;
        if (label.length > maxChars) {
            label = label.slice(0, maxChars - 1) + "…";
        }
        annotations.push({
            font: { size: 12 },
            showarrow: false,
            text: label,
            x,
            xanchor: "center",
            xref: "paper",
            y,
            yanchor: "top",
            yref: "paper",
        });
    });
    return { data, layout, config, warning: columnsWarning(tracks, KEYS) };
}
