// src/main.jsx
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import storeFactory from "./store";
import { PanelHeaderFactory, injectComponents } from "@kepler.gl/components";
import { ActionTypes, addDataToMap, updateMap, wrapTo } from "@kepler.gl/actions";
import { findPointFieldPairs } from "@kepler.gl/table";
import loadDataset from "./load";
import { buildKeplerConfig, buildOptions, buildViewport, parseInputs } from "./config";

// Hide Kepler's Share menu until its downloads (rolldown #11826) and video export (kepler.gl #4684) work again
function PanelHeaderWithoutShareFactory(...deps) {
    const PanelHeader = PanelHeaderFactory(...deps);
    PanelHeader.defaultProps = {
        ...PanelHeader.defaultProps,
        actionItems: PanelHeader.defaultProps.actionItems.filter((item) => item.id !== "save"),
    };
    return PanelHeader;
}
PanelHeaderWithoutShareFactory.deps = PanelHeaderFactory.deps;

const KeplerGl = injectComponents([[PanelHeaderFactory, PanelHeaderWithoutShareFactory]]);

// Get target DOM element
const appElement = document.querySelector("#app");

// Attach mock data for development
async function attachDevelopmentData() {
    const { parseXML } = await import("galaxy-charts-xml-parser");
    const dataIncoming = {
        root: "/",
        visualization_config: {
            dataset_id: process.env.dataset_id,
            dataset_url: process.env.dataset_id ? undefined : "test-data/test.geojson",
        },
        visualization_plugin: await parseXML("kepler.xml"),
    };
    appElement.setAttribute("data-incoming", JSON.stringify(dataIncoming));
}

// Prevent overflow
document.body.style.margin = "0";
appElement.style.overflow = "hidden";

// Responsive wrapper component
function KeplerApp({ store, payload }) {
    const [size, setSize] = useState({
        width: window.innerWidth,
        height: window.innerHeight,
    });

    useEffect(() => {
        const handleResize = () => {
            setSize({
                width: window.innerWidth,
                height: window.innerHeight,
            });
        };

        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    useEffect(() => {
        store.dispatch(wrapTo("map", addDataToMap(payload)));
    }, [store, payload]);

    return (
        <Provider store={store}>
            <div style={{ width: `${size.width}px`, height: `${size.height}px`, overflow: "hidden" }}>
                <KeplerGl id="map" mapboxApiAccessToken={null} width={size.width} height={size.height} />
            </div>
        </Provider>
    );
}

function applyAfterFit(viewport) {
    let pending = Object.keys(viewport).length > 0;
    return ({ dispatch }) =>
        (next) =>
        (action) => {
            const result = next(action);
            if (pending && action.type === ActionTypes.FIT_BOUNDS) {
                pending = false;
                dispatch(wrapTo("map", updateMap(viewport)));
            }
            return result;
        };
}

// Main async render logic
async function render() {
    try {
        if (import.meta.env.DEV) {
            await attachDevelopmentData();
        }
        const incoming = JSON.parse(appElement?.getAttribute("data-incoming") || "{}");
        const visualizationConfig = incoming.visualization_config;
        const datasetUrl = visualizationConfig.dataset_url;
        const url = datasetUrl || `${incoming.root}api/datasets/${visualizationConfig.dataset_id}/display`;
        const dataset = await loadDataset(url);
        const { settings, tracks } = parseInputs(incoming.visualization_plugin || {}, visualizationConfig);
        const fields = dataset.data.fields;
        const config = buildKeplerConfig({
            dataId: dataset.info.id,
            fields,
            pairs: findPointFieldPairs(fields),
            settings,
            tracks,
        });
        const viewport = buildViewport(settings.view);
        const payload = {
            datasets: [dataset],
            config,
            options: buildOptions(tracks, viewport, settings, incoming.visualization_embedded === true),
        };
        const rootElement = createRoot(appElement);
        const size = { width: window.innerWidth, height: window.innerHeight };
        rootElement.render(<KeplerApp store={storeFactory([applyAfterFit(viewport)], size)} payload={payload} />);
    } catch (err) {
        console.error(err);
        const title = document.createElement("h3");
        title.textContent = "Failed loading dataset!";
        const message = document.createElement("p");
        message.textContent = err.message;
        appElement.replaceChildren(title, message);
    }
}

render();
