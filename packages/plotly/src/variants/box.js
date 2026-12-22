import { useColumnsStore } from "galaxy-charts";
import { fetchDataStartOffset, sliceColumns } from "@/describeDataset";
import { columnsWarning } from "@/columnsWarning";
import { toNumber } from "@/toNumber";
import { groupColors, uniqueSorted } from "@/variants/groups";

const KEYS = ["y", "category", "group"];

const columnsStore = useColumnsStore();

function filled(cell) {
    return cell !== null && cell !== undefined && String(cell).trim() !== "";
}

/* Split a track's values by group, pairing each value with its position on the
 * x-axis. Rows without a numeric value, such as a header line, or with a blank
 * category or group are skipped. */
export function groupBoxes({ category, group, y }, label) {
    const byGroup = new Map();
    y.forEach((rawY, index) => {
        const value = toNumber(rawY);
        const hasCells = (!category || filled(category[index])) && (!group || filled(group[index]));
        if (Number.isFinite(value) && hasCells) {
            const key = group ? String(group[index]) : "";
            if (!byGroup.has(key)) {
                byGroup.set(key, { x: [], y: [] });
            }
            byGroup.get(key).x.push(category ? String(category[index]) : label);
            byGroup.get(key).y.push(value);
        }
    });
    return byGroup;
}

function groupedTraces(columnsList, tracks, labels, scheme) {
    const boxes = columnsList.map((columns, index) => groupBoxes(columns, labels[index]));
    const colors = groupColors(
        boxes.flatMap((byGroup, index) => (columnsList[index].group ? [...byGroup.keys()] : [])),
        scheme,
    );
    const shared = columnsList.filter(({ category, group }) => category && group).length > 1;
    const data = [];
    const shown = new Set();
    boxes.forEach((byGroup, index) => {
        const { category, group } = columnsList[index];
        const named = Boolean(shared && category && group);
        uniqueSorted(byGroup.keys()).forEach((key) => {
            let name = labels[index];
            if (named) {
                name = `${key}, ${labels[index]}`;
            } else if (group) {
                name = key;
            }
            data.push({
                alignmentgroup: category ? "category" : `track:${index}`,
                legendgroup: group ? `group:${key}` : `track:${index}`,
                marker: { color: group ? colors.get(key) : tracks[index].color },
                name,
                // Tracks share the categories, so each needs its own boxes there.
                offsetgroup: `${index}:${key}`,
                showlegend: named || !group || !shown.has(key),
                type: "box",
                ...byGroup.get(key),
            });
            if (group) {
                shown.add(key);
            }
        });
    });
    return data;
}

export default async function (datasetId, settings, tracks) {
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
    const labels = columnsList.map((_, index) => `${tracks[index].name} (${index + 1})`);
    let data;
    if (columnsList.some(({ category, group }) => category || group)) {
        data = groupedTraces(columnsList, tracks, labels, settings.colorschema);
        layout.boxmode = "group";
        layout.xaxis.type = "category";
        layout.xaxis.categoryorder = "array";
        const positions = uniqueSorted(data.flatMap((trace) => trace.x));
        layout.xaxis.categoryarray = [
            ...positions.filter((x) => !labels.includes(x)),
            ...labels.filter((label) => positions.includes(label)),
        ];
    } else {
        data = columnsList.map((columns, index) => ({
            marker: {
                color: tracks[index].color,
            },
            name: labels[index],
            type: "box",
            y: columns.y,
        }));
    }
    return { data, layout, config, warning: columnsWarning(tracks, KEYS) };
}
