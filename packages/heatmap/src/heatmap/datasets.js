import { GalaxyApi } from "galaxy-charts";

const WAITTIME = 2000;

const FAILED_STATES = ["discarded", "error", "failed_metadata", "paused"];

/** Wait helper */
function sleep() {
    return new Promise((resolve) => setTimeout(resolve, WAITTIME));
}

export async function waitForDataset(datasetId) {
    const { data } = await GalaxyApi().GET(`/api/datasets/${datasetId}`);
    if (FAILED_STATES.includes(data.state)) {
        throw Error(`Dataset ${datasetId} is in ${data.state} state.`);
    } else if (data.state === "ok") {
        return data;
    } else {
        await sleep();
        return waitForDataset(datasetId);
    }
}
