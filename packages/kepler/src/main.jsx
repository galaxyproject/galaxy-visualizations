// src/main.jsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import storeFactory from "./store";
import { KeplerGl } from "@kepler.gl/components";
import { ActionTypes, addDataToMap, layerVisConfigChange, updateMap, wrapTo } from "@kepler.gl/actions";
import { findPointFieldPairs } from "@kepler.gl/table";
import loadDataset from "./load";
import { buildKeplerConfig, buildViewport, elevationScale, fitsData, parseInputs } from "./config";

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

function restoreMapLayers(map, store) {
    const { layers } = store.getState().keplerGl.map.visState;
    const missing = layers.some(
        (layer) => layer.overlayType === "mapboxgl" && layer.config.isVisible && !map.getLayer(layer.id),
    );
    if (missing) {
        map.fire("style.load");
    }
}

function scaleHeights(store) {
    const { mapState, visState } = store.getState().keplerGl.map;
    const scale = elevationScale(mapState);
    visState.layers
        .filter((layer) => layer.config.visConfig.enable3d)
        .forEach((layer) => store.dispatch(wrapTo("map", layerVisConfigChange(layer, { elevationScale: scale }))));
}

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

    const added = useRef(false);

    const handleMap = useCallback(
        (mapRef) => {
            const map = mapRef?.getMap?.();
            if (map && !added.current) {
                added.current = true;
                map.on("idle", () => restoreMapLayers(map, store));
                const add = () => {
                    store.dispatch(wrapTo("map", addDataToMap(payload)));
                    map.once("idle", () => scaleHeights(store));
                };
                if (map.loaded()) {
                    add();
                } else {
                    map.once("idle", add);
                }
            }
        },
        [store, payload],
    );

    return (
        <Provider store={store}>
            <div style={{ width: `${size.width}px`, height: `${size.height}px`, overflow: "hidden" }}>
                <KeplerGl
                    id="map"
                    mapboxApiAccessToken={null}
                    width={size.width}
                    height={size.height}
                    getMapboxRef={handleMap}
                />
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
            options: {
                autoCreateLayers: config.config.visState.layers.length === 0,
                centerMap: fitsData(viewport),
                readOnly: incoming.visualization_embedded === true || settings.read_only === true,
            },
        };
        const rootElement = createRoot(appElement);
        rootElement.render(<KeplerApp store={storeFactory([applyAfterFit(viewport)])} payload={payload} />);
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
