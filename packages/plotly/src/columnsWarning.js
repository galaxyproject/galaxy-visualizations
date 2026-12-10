import { useColumnsStore } from "galaxy-charts";

const columnsStore = useColumnsStore();

export function columnsWarning(tracks, keys) {
    const missing = columnsStore.missingColumns(tracks || [], keys);
    let result;
    if (missing.length > 0) {
        result = `Select a column for ${missing.join(", ")} on every track.`;
    }
    return result;
}
