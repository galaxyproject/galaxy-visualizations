import axios from "axios";
import "./main.css";
import "molstar/build/viewer/molstar.css";
import { Viewer } from "molstar/lib/apps/viewer/app";
import { parseValues } from "galaxy-charts/runtime";

const appElement = document.querySelector("#app");

if (import.meta.env.DEV) {
    const { parseXML } = await import("galaxy-charts-xml-parser");
    const pageUrl = new URL(window.location.href);
    const dataIncoming = {
        root: "/",
        visualization_config: {
            dataset_id: pageUrl.searchParams.get("dataset_id") || process.env.dataset_id || "__test__",
            settings: JSON.parse(pageUrl.searchParams.get("settings") || "{}"),
        },
        visualization_plugin: await parseXML("molstar.xml"),
        visualization_embedded: pageUrl.searchParams.get("embedded") === "true",
    };
    appElement.setAttribute("data-incoming", JSON.stringify(dataIncoming));
}

const incoming = JSON.parse(appElement?.getAttribute("data-incoming") || "{}");

const datasetId = incoming.visualization_config.dataset_id;
const root = incoming.root;
const settings = parseValues(incoming.visualization_plugin?.settings, incoming.visualization_config.settings || {});
const embedded = !!incoming.visualization_embedded;

const dataUrl = `${root}api/datasets/${datasetId}/display`;
const metaUrl = `${root}api/datasets/${datasetId}`;

const messageElement = document.createElement("div");
messageElement.id = "message";
messageElement.style.display = "none";
appElement.appendChild(messageElement);

const SUPPORTED_FORMATS = ["pdb", "pqr", "cif", "mol", "mol2", "sdf", "xyz", "gro"];

function mapToMolstarFormat(ext, content) {
    switch (ext) {
        case "cif":
            return content.includes("_atom_site.") ? "mmcif" : "cifCore";
        default:
            return ext;
    }
}

async function create() {
    showMessage("Please wait...");

    try {
        const dataset = await getData(metaUrl);

        const extension = dataset.extension.toLowerCase();

        if (SUPPORTED_FORMATS.includes(extension)) {
            const viewerElement = document.createElement("div");
            viewerElement.id = "molstar-viewer";
            viewerElement.style.width = "100%";
            viewerElement.style.height = "100vh";
            viewerElement.setAttribute("aria-busy", "true");
            appElement.appendChild(viewerElement);

            const content = await getData(dataUrl, "text");
            const loadFormat = mapToMolstarFormat(extension, content);

            const viewer = await Viewer.create(viewerElement, {
                viewportBackgroundColor: settings.background,
                illumination: settings.illumination,
                layoutShowControls: !embedded,
                layoutShowSequence: !embedded,
                layoutShowLog: !embedded,
            });
            await loadStructure(viewer.plugin, content, loadFormat, dataset.name);
            viewerElement.setAttribute("aria-busy", "false");

            if (viewer.plugin.managers.structure.hierarchy.current.structures.length > 0) {
                hideMessage();
            } else {
                showMessage(`No structure could be read from this ${dataset.extension} dataset`);
            }
        } else {
            showMessage(
                `Unsupported dataset format: ${dataset.extension}. Supported formats: ${SUPPORTED_FORMATS.join(", ")}`,
            );
        }
    } catch (error) {
        showMessage("Error loading dataset", error.message);
    }
}

async function loadStructure(plugin, content, format, label) {
    const data = await plugin.builders.data.rawData({ data: content, label });
    const trajectory = await plugin.builders.structure.parseTrajectory(data, format);
    await plugin.builders.structure.hierarchy.applyPreset(trajectory, "default", {
        structure: { name: settings.structure, params: {} },
        representationPreset: settings.representation,
        representationPresetParams: {
            ignoreHydrogens: settings.hide_hydrogens,
            theme: { globalName: settings.color },
        },
    });
    if (settings.spin) {
        plugin.canvas3d?.setProps({ trackball: { animate: { name: "spin", params: { speed: 1 } } } });
    }
}

async function getData(url, responseType = "json") {
    try {
        const { data } = await axios.get(url, { responseType });
        return data;
    } catch (e) {
        showMessage("Failed to retrieve data", e.message);
        throw e;
    }
}

function showMessage(title, details = null) {
    details = details ? `: ${details}` : "";
    messageElement.replaceChildren(
        Object.assign(document.createElement("strong"), { textContent: `${title}${details}` }),
    );
    messageElement.style.display = "inline";
    console.debug(`${title}${details}`);
}

function hideMessage() {
    messageElement.style.display = "none";
}

create();
