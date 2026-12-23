import { readFileSync } from "fs";
import { parseXML } from "galaxy-charts-xml-parser";
import { parseValues, validateValues } from "galaxy-charts/runtime";
import { afterEach, vi } from "vitest";

async function loadPlugin() {
    const xml = readFileSync("public/cytoscape.xml", "utf8");
    vi.stubGlobal("fetch", async () => new Response(xml));
    return JSON.parse(JSON.stringify(await parseXML("cytoscape.xml")));
}

afterEach(() => {
    vi.unstubAllGlobals();
});

test("settings resolve to the defaults the mapper expects", async () => {
    const plugin = await loadPlugin();
    const settings = parseValues(plugin.settings, {});
    expect(settings).toMatchObject({
        curve_style: "haystack",
        layout_name: "preset",
        layout_spacing: 1,
        node_label: "id",
        label_size: 16,
        node_size: { by: "fixed", size: 30 },
        edge_width: 3,
    });
    expect(validateValues(plugin.settings, settings)).toEqual([]);
});

test("settings reject values outside the declared ranges and options", async () => {
    const plugin = await loadPlugin();
    const settings = parseValues(plugin.settings, {
        layout_name: "dagre",
        label_size: 100,
        node_size: { by: "degree", min: 5, max: 500 },
    });
    const codes = validateValues(plugin.settings, settings).map((issue) => [issue.path, issue.code]);
    expect(codes).toEqual(
        expect.arrayContaining([
            ["layout_name", "not_offered"],
            ["label_size", "out_of_bounds"],
            ["node_size.max", "out_of_bounds"],
        ]),
    );
});
