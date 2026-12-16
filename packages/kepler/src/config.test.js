import { readFileSync } from "node:fs";
import { FIELD_OPTS, KEPLER_COLOR_PALETTES, LAYER_VIS_CONFIGS } from "@kepler.gl/constants";
import { buildKeplerConfig, buildOptions, buildViewport, fitsData } from "./config";

const xml = new DOMParser().parseFromString(readFileSync("public/kepler.xml", "utf8"), "text/xml");

function mapState(view) {
    return buildKeplerConfig({ dataId: "data", fields: [], pairs: [], settings: { view }, tracks: [] }).config.mapState;
}

describe("view", () => {
    it("fits the data by default", () => {
        expect(buildViewport({ mode: "fit" })).toEqual({});
        expect(fitsData(buildViewport({ mode: "fit" }))).toBe(true);
        expect(mapState({ mode: "fit" })).toBeUndefined();
    });

    it("starts at a given center and zoom without fitting", () => {
        const view = { mode: "custom", latitude: 52.5, longitude: 13.4, zoom: 10, pitch: 45 };
        expect(fitsData(buildViewport(view))).toBe(false);
        expect(mapState(view)).toEqual({
            latitude: 52.5,
            longitude: 13.4,
            zoom: 10,
            pitch: 45,
            bearing: 0,
            dragRotate: true,
        });
    });

    it("keeps a zoom given without a center", () => {
        const viewport = buildViewport({ mode: "custom", zoom: 8, pitch: 0 });
        expect(viewport).toEqual({ zoom: 8 });
        expect(fitsData(viewport)).toBe(true);
    });

    it("keeps a center given without a zoom", () => {
        const viewport = buildViewport({ mode: "custom", latitude: 52.5, longitude: 13.4 });
        expect(viewport).toEqual({ latitude: 52.5, longitude: 13.4 });
        expect(fitsData(viewport)).toBe(true);
    });

    it("ignores half a center", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(buildViewport({ mode: "custom", latitude: 52.5, zoom: 8 })).toEqual({ zoom: 8 });
    });
});

describe("3D layers", () => {
    const tracks = [{ position: { encoding: "columns", layer: { type: "hexagon", enable_3d: true } } }];

    function tiltedState(view) {
        return buildKeplerConfig({ dataId: "data", fields: [], pairs: [], settings: { view }, tracks }).config.mapState;
    }

    it("tilts a fitted view", () => {
        expect(tiltedState({ mode: "fit" })).toEqual({ pitch: 50, bearing: 0, dragRotate: true });
    });

    it("keeps the tilt of a custom view", () => {
        expect(tiltedState({ mode: "custom", pitch: 0 })).toEqual({ pitch: 0, bearing: 0, dragRotate: false });
    });

    it("passes the height scale to Kepler", () => {
        const fields = [
            { name: "lat", type: "real" },
            { name: "lng", type: "real" },
        ];
        const layer = { type: "hexagon", lat: "lat", lng: "lng", enable_3d: true, elevation_scale: 50 };
        const config = buildKeplerConfig({
            dataId: "data",
            fields,
            pairs: [],
            settings: {},
            tracks: [{ position: { encoding: "columns", layer } }],
        });
        expect(config.config.visState.layers[0].config.visConfig.elevationScale).toBe(50);
    });

    it("offers a height scale of 50 for every 3D layer", () => {
        const scales = [...xml.querySelectorAll("inputs")].filter(
            (node) => node.querySelector(":scope > name")?.textContent === "elevation_scale",
        );
        expect(scales.map((node) => node.querySelector(":scope > value").textContent)).toEqual(["50", "50", "50"]);
    });
});

describe("aggregation", () => {
    function aggregationInputs(name) {
        return [...xml.querySelectorAll("inputs")].filter(
            (node) => node.querySelector(":scope > name")?.textContent === name,
        );
    }

    function options(node) {
        return [...node.querySelectorAll(":scope > data > data > value")].map((value) => value.textContent);
    }

    it("passes the color and height aggregation to Kepler", () => {
        const fields = [
            { name: "lat", type: "real" },
            { name: "lng", type: "real" },
        ];
        const layer = { type: "grid", lat: "lat", lng: "lng", color_aggregation: "median", height_aggregation: "sum" };
        const config = buildKeplerConfig({
            dataId: "data",
            fields,
            pairs: [],
            settings: {},
            tracks: [{ position: { encoding: "columns", layer } }],
        });
        const visConfig = config.config.visState.layers[0].config.visConfig;
        expect(visConfig.colorAggregation).toBe("median");
        expect(visConfig.sizeAggregation).toBe("sum");
    });

    it("offers every Kepler method for color in hexagon, grid and cluster layers", () => {
        const inputs = aggregationInputs("color_aggregation");
        expect(inputs).toHaveLength(3);
        inputs.forEach((node) => {
            expect(node.querySelector(":scope > value").textContent).toBe(
                LAYER_VIS_CONFIGS.colorAggregation.defaultValue,
            );
            expect(options(node).sort()).toEqual([...LAYER_VIS_CONFIGS.colorAggregation.options].sort());
        });
    });

    it("offers every Kepler method for number fields as height in hexagon and grid layers", () => {
        const inputs = aggregationInputs("height_aggregation");
        expect(inputs).toHaveLength(2);
        inputs.forEach((node) => {
            expect(node.querySelector(":scope > value").textContent).toBe(
                LAYER_VIS_CONFIGS.sizeAggregation.defaultValue,
            );
            expect(options(node).sort()).toEqual(Object.keys(FIELD_OPTS.real.scale.sizeAggr).sort());
        });
    });
});

describe("geojson layer", () => {
    it("fills polygons", () => {
        const fields = [{ name: "_geojson", type: "geojson" }];
        const tracks = [{ position: { encoding: "geometry", layer: { type: "geojson" } } }];
        const [layer] = buildKeplerConfig({ dataId: "data", fields, pairs: [], settings: {}, tracks }).config.visState
            .layers;
        expect(layer.config.visConfig.filled).toBe(true);
    });

    it("reads point positions from the geometry column", () => {
        const fields = [{ name: "geolocation", type: "geojson" }];
        const tracks = [{ position: { encoding: "geometry", layer: { type: "point" } } }];
        const [layer] = buildKeplerConfig({ dataId: "data", fields, pairs: [], settings: {}, tracks }).config.visState
            .layers;
        expect(layer.config.columnMode).toBe("geojson");
        expect(layer.config.columns).toEqual({ geojson: "geolocation" });
    });
});

describe("options", () => {
    it("lets Kepler create layers only when no tracks are supplied", () => {
        expect(buildOptions([], {}, {}, false).autoCreateLayers).toBe(true);
        const unrenderable = [{ position: { encoding: "columns", layer: { type: "point" } } }];
        const config = buildKeplerConfig({ dataId: "data", fields: [], pairs: [], settings: {}, tracks: unrenderable });
        expect(config.config.visState.layers).toEqual([]);
        expect(buildOptions(unrenderable, {}, {}, false).autoCreateLayers).toBe(false);
    });

    it("hides the side panel when embedded or asked to", () => {
        expect(buildOptions([], {}, {}, true).readOnly).toBe(true);
        expect(buildOptions([], {}, { read_only: true }, false).readOnly).toBe(true);
        expect(buildOptions([], {}, { read_only: false }, false).readOnly).toBe(false);
    });
});

describe("color_range", () => {
    it("offers Kepler palettes and marks those Kepler flags as color-blind safe", () => {
        const registry = new Map(KEPLER_COLOR_PALETTES.map((palette) => [palette.name, palette]));
        const input = [...xml.querySelectorAll("input")].find(
            (node) => node.querySelector("name").textContent === "color_range",
        );
        const options = [...input.querySelectorAll("data > data")];
        expect(options.length).toBeGreaterThan(0);
        for (const option of options) {
            const value = option.querySelector("value").textContent;
            const label = option.querySelector("label").textContent;
            expect(registry.has(value), value).toBe(true);
            expect(label.includes("color-blind safe"), label).toBe(registry.get(value).colorBlindSafe);
        }
    });
});
