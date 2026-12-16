import { readFileSync } from "node:fs";
import { KEPLER_COLOR_PALETTES } from "@kepler.gl/constants";
import { buildKeplerConfig, buildViewport, elevationScale, fitsData } from "./config";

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
        expect(tiltedState({ mode: "fit" })).toEqual({ pitch: 45, bearing: 0, dragRotate: true });
    });

    it("keeps the tilt of a custom view", () => {
        expect(tiltedState({ mode: "custom", pitch: 0 })).toEqual({ pitch: 0, bearing: 0, dragRotate: false });
    });

    it("scales the tallest feature to a third of the map height", () => {
        const metersPerPixel = 40075016.686 / (512 * 2 ** 10);
        expect(elevationScale({ latitude: 0, zoom: 10, height: 600 })).toBeCloseTo((200 * metersPerPixel) / 500, 0);
        expect(elevationScale({ latitude: 0, zoom: 11, height: 600 })).toBeCloseTo((100 * metersPerPixel) / 500, 0);
    });

    it("scales world maps at the latitude cap", () => {
        const metersPerPixel = (40075016.686 * Math.cos((75 * Math.PI) / 180)) / 512;
        expect(elevationScale({ latitude: 0, zoom: 0, height: 700 })).toBeCloseTo(
            ((700 / 3) * metersPerPixel) / (500 * 256),
            1,
        );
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
