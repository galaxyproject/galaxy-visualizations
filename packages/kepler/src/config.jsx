import { KEPLER_COLOR_PALETTES, colorPaletteToColorRange } from "@kepler.gl/constants";
import { parseValues } from "galaxy-charts/runtime";

const CHANNELS = {
    arc: { color_field: "colorField", size_field: "sizeField" },
    cluster: { color_field: "colorField" },
    geojson: { color_field: ["colorField", "strokeColorField"], height_field: "heightField" },
    grid: { color_field: "colorField", size_field: "sizeField" },
    heatmap: { weight_field: "weightField" },
    hexagon: { color_field: "colorField", size_field: "sizeField" },
    line: { color_field: "colorField", size_field: "sizeField" },
    point: { color_field: "colorField", size_field: "sizeField" },
};

const EARTH_CIRCUMFERENCE = 40075016.686;
const FIT_PITCH = 45;
const HEIGHT_SHARE = 1 / 3;
const MAX_LATITUDE = 75;
const MAX_ELEVATION = 500;
const TILE_SIZE = 512;
const ZOOM_FACTOR_LEVEL = 8;

const VIS_CONFIG = {
    cluster_radius: "clusterRadius",
    enable_3d: "enable3d",
    thickness: "thickness",
    world_unit_size: "worldUnitSize",
};

export function parseInputs(plugin, config) {
    const settings = parseValues(plugin.settings, config.settings);
    const tracks = (config.tracks || []).map((track) => parseValues(plugin.tracks, track));
    return { settings, tracks };
}

export function buildKeplerConfig({ dataId, fields, pairs, settings, tracks }) {
    const layers = tracks.map((track, index) => buildLayer(track, index, dataId, fields, pairs));
    const tooltip = buildTooltip(settings.tooltip_fields, dataId, fields);
    const mapState = buildMapState(
        settings.view,
        tracks.some((track) => track.position?.layer?.enable_3d === true),
    );
    return {
        version: "v1",
        config: {
            mapStyle: { styleType: settings.map_style },
            visState: { layers: layers.filter(Boolean), ...(tooltip ? { interactionConfig: { tooltip } } : {}) },
            ...(mapState ? { mapState } : {}),
        },
    };
}

function buildTooltip(text, dataId, fields) {
    const names = (text || "")
        .split(",")
        .map((name) => fieldName(name.trim(), fields))
        .filter(Boolean);
    let result;
    if (names.length > 0) {
        result = { enabled: true, fieldsToShow: { [dataId]: names.map((name) => ({ name, format: null })) } };
    }
    return result;
}

export function buildViewport(view) {
    let result = {};
    if (view?.mode === "custom") {
        if (typeof view.latitude === "number" && typeof view.longitude === "number") {
            result = { latitude: view.latitude, longitude: view.longitude };
        } else if (typeof view.latitude === "number" || typeof view.longitude === "number") {
            console.warn(
                "[kepler] Centering the view on the data: a custom center needs both a latitude and a longitude.",
            );
        }
        if (typeof view.zoom === "number") {
            result = { ...result, zoom: view.zoom };
        }
    }
    return result;
}

export function fitsData(viewport) {
    return viewport.latitude === undefined || viewport.zoom === undefined;
}

function buildMapState(view, tilted) {
    let result;
    if (view?.mode === "custom") {
        const pitch = view.pitch || 0;
        result = { pitch, bearing: 0, dragRotate: pitch > 0, ...buildViewport(view) };
    } else if (tilted) {
        result = { pitch: FIT_PITCH, bearing: 0, dragRotate: true };
    }
    return result;
}

export function elevationScale({ latitude, zoom, height }) {
    const worldSize = TILE_SIZE * 2 ** zoom;
    const center = Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));
    const edges = [1, -1].map((side) =>
        Math.abs(2 * Math.atan(Math.exp(center + (side * Math.PI * height) / worldSize)) - Math.PI / 2),
    );
    const edge = Math.min(Math.max(...edges), (MAX_LATITUDE * Math.PI) / 180);
    const metersPerPixel = (EARTH_CIRCUMFERENCE * Math.cos(edge)) / worldSize;
    const zoomFactor = 2 ** Math.max(ZOOM_FACTOR_LEVEL - zoom, 0);
    return (height * HEIGHT_SHARE * metersPerPixel) / (MAX_ELEVATION * zoomFactor);
}

function buildLayer(track, index, dataId, fields, pairs) {
    const geometry = track.position?.encoding === "geometry";
    const layer = track.position?.layer || {};
    const type = layer.type;
    let result = null;
    if (CHANNELS[type]) {
        const columns = geometry ? buildGeometryColumns(fields) : buildColumns(type, layer, fields, pairs);
        const values = Object.values(columns);
        if (values.length > 0 && values.every(Boolean)) {
            const color = toRgb(track.color);
            result = {
                id: `galaxy_layer_${index}`,
                type,
                config: {
                    dataId,
                    label: track.label || type,
                    ...(color ? { color } : {}),
                    columns,
                    isVisible: true,
                    visConfig: buildVisConfig(type, layer, color, track.opacity, buildColorRange(track.color_range)),
                },
                visualChannels: buildChannels(type, { ...layer, color_field: track.color_field }, fields),
            };
        } else {
            console.warn(`[kepler] Skipping layer ${index + 1}: no position fields found for layer type ${type}.`);
        }
    } else {
        console.warn(`[kepler] Skipping layer ${index + 1}: unknown layer type ${type}.`);
    }
    return result;
}

function buildGeometryColumns(fields) {
    const geojson = fields.find((field) => field.type === "geojson")?.name;
    return geojson ? { geojson } : {};
}

function buildColumns(type, layer, fields, pairs) {
    if (type === "arc" || type === "line") {
        const source = pickPair(layer.lat0, layer.lng0, fields, pairs[0]);
        const target = pickPair(layer.lat1, layer.lng1, fields, pairs[1]);
        return { lat0: source.lat, lng0: source.lng, lat1: target.lat, lng1: target.lng };
    } else {
        return pickPair(layer.lat, layer.lng, fields, pairs[0]);
    }
}

function pickPair(lat, lng, fields, detected) {
    const latName = fieldName(lat, fields);
    const lngName = fieldName(lng, fields);
    if (latName && lngName) {
        return { lat: latName, lng: lngName };
    } else {
        return { lat: detected?.pair.lat.value, lng: detected?.pair.lng.value };
    }
}

function buildVisConfig(type, layer, color, opacity, colorRange) {
    const visConfig = type === "geojson" ? { filled: true } : {};
    if (colorRange) {
        visConfig.colorRange = colorRange;
        if (type === "geojson") {
            visConfig.strokeColorRange = colorRange;
        }
    }
    if (typeof opacity === "number") {
        visConfig.opacity = opacity;
        if (type === "geojson") {
            visConfig.strokeOpacity = opacity;
        }
    }
    if (typeof layer.radius === "number") {
        visConfig.radius = layer.radius;
    }
    Object.entries(VIS_CONFIG).forEach(([name, key]) => {
        if (layer[name] !== undefined) {
            visConfig[key] = layer[name];
        }
    });
    if (color && type === "geojson") {
        visConfig.strokeColor = color;
    }
    if (color && (type === "arc" || type === "line")) {
        visConfig.targetColor = color;
    }
    return visConfig;
}

function buildChannels(type, values, fields) {
    const channels = {};
    Object.entries(CHANNELS[type]).forEach(([name, keys]) => {
        const resolved = fieldName(values[name], fields);
        const field = fields.find((entry) => entry.name === resolved);
        if (field) {
            [keys].flat().forEach((key) => {
                channels[key] = { name: field.name, type: field.type };
            });
        }
    });
    return channels;
}

function fieldName(name, fields) {
    let result;
    if (name) {
        if (fields.some((field) => field.name === name)) {
            result = name;
        } else {
            console.warn(`[kepler] Field not found in dataset: ${name}.`);
        }
    }
    return result;
}

function buildColorRange(name) {
    const palette = KEPLER_COLOR_PALETTES.find((entry) => entry.name === name);
    let result;
    if (palette) {
        result = colorPaletteToColorRange(palette, { reversed: false, steps: palette.type === "qualitative" ? 8 : 6 });
    } else if (name) {
        console.warn(`[kepler] Unknown color palette: ${name}.`);
    }
    return result;
}

function toRgb(color) {
    const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color || "");
    return match ? match.slice(1).map((hex) => parseInt(hex, 16)) : undefined;
}
