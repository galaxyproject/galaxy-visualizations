import "./main.css";
import runtime from "./sandbox.js?raw";

const SANDBOX = "allow-scripts allow-downloads allow-popups";
const TEST_DATA = "https://raw.githubusercontent.com/caporaso-lab/q2view-visualizations/main/uu-fasttree-empire.qzv";

const appElement = document.getElementById("app");

if (import.meta.env.DEV) {
    appElement.setAttribute(
        "data-incoming",
        JSON.stringify({ visualization_config: { dataset_id: process.env.dataset_id } }),
    );
}

const incoming = JSON.parse(appElement.dataset.incoming || "{}");
const datasetId = incoming.visualization_config?.dataset_id;
const root = incoming.root || "/";
const datasetUrl = datasetId ? `${root}api/datasets/${datasetId}/display` : TEST_DATA;

function showMessage(text) {
    const message = document.createElement("div");
    message.id = "message";
    message.textContent = text;
    appElement.replaceChildren(message);
}

function createSandbox() {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", SANDBOX);
    frame.srcdoc = `<!DOCTYPE html><html><head><style>html,body{margin:0;height:100%}iframe{border:0;display:block;width:100%;height:100%}</style></head><body><script>${runtime.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
    return frame;
}

async function start() {
    try {
        const response = await fetch(datasetUrl);
        if (!response.ok) {
            throw new Error(`Failed to load dataset (${response.status}).`);
        }
        const buffer = await response.arrayBuffer();
        const frame = createSandbox();
        let sent = false;
        window.addEventListener("message", (event) => {
            if (event.source === frame.contentWindow) {
                if (event.data?.ghost === "ready" && !sent) {
                    sent = true;
                    frame.contentWindow.postMessage({ ghost: "load", buffer }, "*", [buffer]);
                } else if (event.data?.ghost === "error") {
                    showMessage(`Loading Error: ${String(event.data.message)}`);
                }
            }
        });
        appElement.replaceChildren(frame);
    } catch (err) {
        showMessage(`Loading Error: ${err.message}`);
    }
}

start();
