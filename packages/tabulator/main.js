import "./main.css";
import { TabulatorFull as Tabulator } from "tabulator-tables";
import "tabulator-tables/dist/css/tabulator_simple.css";
import { describeDataset } from "./describeDataset.js";
import { installTestFetch, TEST_DATASET_ID } from "./test-fetch.js";

// Thresholds
const DELAY = 100;
const LIMIT = 50;

// Access container element
const appElement = document.querySelector("#app");

// Attach mock data for development
if (import.meta.env.DEV) {
    const pageUrl = new URL(window.location.href);
    // Build the incoming data object
    const dataIncoming = {
        root: "/",
        visualization_config: {
            dataset_id: pageUrl.searchParams.get("dataset_id") || process.env.dataset_id || TEST_DATASET_ID,
        },
    };
    // Attach config to the data-incoming attribute
    appElement.dataset.incoming = JSON.stringify(dataIncoming);
}

// Access attached data
const incoming = JSON.parse(appElement.dataset.incoming || "{}");

/** Now you can consume the incoming data in your application.
 * In this example, the data was attached in the development mode block.
 * In production, this data will be provided by Galaxy.
 */
const datasetId = incoming.visualization_config.dataset_id;
const root = incoming.root;

if (datasetId === TEST_DATASET_ID) {
    installTestFetch();
}

/* Build the data request url. Modify the API route if necessary. */
const metaUrl = `${root}api/datasets/${datasetId}`;
const chunkUrl = `${metaUrl}/display?offset=0&ck_size=1`;

/* Build and attach message element */
const messageElement = document.createElement("div");
messageElement.id = "message";
messageElement.style.display = "none";
appElement.appendChild(messageElement);

/* Build and attach table element */
const tableElement = document.createElement("div");
tableElement.id = "table";
tableElement.style.height = "100vh";
appElement.appendChild(tableElement);

async function create() {
    showMessage("Loading...");
    const dataset = await getData(metaUrl);
    if (!dataset) {
        return;
    }
    const descriptor = describeDataset(dataset, await getData(chunkUrl));
    if (descriptor.columnCount > 0) {
        render(descriptor);
        hideMessage();
    } else {
        showMessage("No columns found in dataset.");
    }
}

async function getContent(descriptor, params) {
    const offset = (params.page - 1) * params.size;
    const base = `${metaUrl}?data_type=raw_data&provider=dataset-column&column_count=${descriptor.columnCount}&column_types=str&comment_char=`;
    const url = `${base}&offset=${descriptor.dataStartOffset + offset}&limit=${params.size}`;
    console.debug(`[tabulator] ${url}`);
    const rows = (await getData(url))?.data ?? [];
    return rows.map((row) =>
        Object.fromEntries(Array.from({ length: descriptor.columnCount }, (_, i) => [i, row[i] ?? ""])),
    );
}

async function getData(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${url}`);
        return await response.json();
    } catch (e) {
        showMessage("Failed to retrieve data.", e);
    }
}

function render(descriptor) {
    const tabulatorColumns = descriptor.columnTitles.map((title, index) => ({
        title,
        field: String(index),
        headerSort: false,
    }));
    new Tabulator(tableElement, {
        columns: tabulatorColumns,
        filterMode: "remote",
        progressiveLoad: "scroll",
        progressiveLoadDelay: DELAY,
        progressiveLoadScrollMargin: 0,
        paginationSize: LIMIT,
        ajaxURL: "unused-but-required",
        ajaxRequestFunc: async (_, __, params) => ({ data: await getContent(descriptor, params) }),
        ajaxResponse: (_, params, response) => ({
            data: response.data,
            last_page: response.data.length < params.size ? params.page : params.page + 1,
        }),
    });
}

function showMessage(title, details = null) {
    details = details ? `: ${details}` : "";
    messageElement.textContent = `${title}${details}`;
    messageElement.style.display = "inline";
    console.debug(`${title}${details}`);
}

function hideMessage() {
    messageElement.style.display = "none";
}

create();
