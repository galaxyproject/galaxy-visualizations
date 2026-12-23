import Cytoscape from "cytoscape";
import { afterEach, beforeEach, vi } from "vitest";
import {
    dataStyle,
    hasPositions,
    layoutName,
    parseDataset,
    parseSIF,
    runSearchAlgorithm,
    runTraversalType,
    styleGenerator,
} from "./utils";

const CHAIN = {
    nodes: [{ data: { id: "a" } }, { data: { id: "b" } }, { data: { id: "c" } }, { data: { id: "d" } }],
    edges: [
        { data: { id: "ab", source: "a", target: "b" } },
        { data: { id: "bc", source: "b", target: "c" } },
        { data: { id: "cd", source: "c", target: "d" } },
    ],
};

function chain() {
    return Cytoscape({ headless: true, elements: structuredClone(CHAIN) });
}

function highlighted(cy) {
    return cy
        .elements(".searchpath")
        .map((element) => element.id())
        .sort();
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

test("parseDataset reads cytoscape json and sif", () => {
    const elements = [{ data: { id: "A" } }];
    expect(parseDataset(JSON.stringify({ elements }))).toEqual(elements);
    expect(parseDataset(JSON.stringify(elements))).toEqual(elements);
    expect(parseDataset("A\tppi\tB\n")).toEqual(parseSIF("A\tppi\tB\n").content);
});

test("parseSIF", () => {
    const text = "A\tppi\tB\nB\tppi\tC\nC\tppi\tD\n";
    const parsed = parseSIF(text);
    const expected = {
        content: [
            { data: { id: "A" } },
            { data: { id: "B" } },
            { data: { id: "C" } },
            { data: { id: "D" } },
            { data: { target: "B", source: "A", id: "AB", relation: "ppi" } },
            { data: { target: "C", source: "B", id: "BC", relation: "ppi" } },
            { data: { target: "D", source: "C", id: "CD", relation: "ppi" } },
        ],
    };

    expect(parsed).toEqual(expected);
});

test("runSearchAlgorithm highlights the breadth first path", () => {
    const cy = chain();
    runSearchAlgorithm(cy, "a", "bfs");
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["a", "ab", "b", "bc", "c", "cd", "d"]);
});

test("runSearchAlgorithm follows edges both ways when undirected", () => {
    const cy = chain();
    runSearchAlgorithm(cy, "c", "bfs", {}, true);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["c", "cd", "d"]);

    runSearchAlgorithm(cy, "c", "bfs", {}, false);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["a", "ab", "b", "bc", "c", "cd", "d"]);
});

test("runSearchAlgorithm runs A* between two tapped nodes", () => {
    const cy = chain();
    const state = {};
    runSearchAlgorithm(cy, "a", "astar", state);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual([]);

    runSearchAlgorithm(cy, "c", "astar", state);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["a", "ab", "b", "bc", "c"]);
    expect(state.astar_root).toBeUndefined();

    runSearchAlgorithm(cy, "b", "astar", state);
    runSearchAlgorithm(cy, "d", "astar", state);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["b", "bc", "c", "cd", "d"]);
});

test("runSearchAlgorithm stops the previous animation", () => {
    const cy = chain();
    const state = {};
    runSearchAlgorithm(cy, "a", "dfs", state);
    runSearchAlgorithm(cy, "c", "dfs", state);
    vi.runAllTimers();
    expect(highlighted(cy)).toEqual(["c", "cd", "d"]);
});

test("runTraversalType replaces the previous highlight", () => {
    const cy = chain();
    runTraversalType(cy, "b", "successors");
    expect(highlighted(cy)).toEqual(["bc", "c", "cd", "d"]);

    runTraversalType(cy, "b", "predecessors");
    expect(highlighted(cy)).toEqual(["a", "ab"]);
});

test("layoutName keeps preset only when nodes have positions", () => {
    const positioned = { nodes: [{ data: { id: "a" }, position: { x: 0, y: 0 } }], edges: [] };
    expect(hasPositions(positioned)).toBe(true);
    expect(hasPositions(CHAIN)).toBe(false);
    expect(hasPositions([{ data: { id: "a" }, position: { x: 1, y: 2 } }])).toBe(true);
    expect(layoutName("preset", positioned)).toBe("preset");
    expect(layoutName("preset", CHAIN)).toBe("grid");
    expect(layoutName("cose", CHAIN)).toBe("cose");
});

test("styleGenerator draws directed haystack edges straight", () => {
    const edge = (settings) => styleGenerator(settings).find((entry) => entry.selector === "edge").style;
    expect(edge({ curve_style: "haystack", directed: true })["curve-style"]).toBe("straight");
    expect(edge({ curve_style: "haystack", directed: false })["curve-style"]).toBe("haystack");
    expect(edge({ curve_style: "bezier", directed: true })["curve-style"]).toBe("bezier");
});

test("styleGenerator", () => {
    const style = styleGenerator({
        color_picker_nodes: "#666",
        curve_style: "bezier",
        color_picker_edges: "#ccc",
        directed: true,
        color_picker_highlighted: "red",
    });

    const expected = [
        {
            selector: "node",
            style: {
                "background-color": "#666",
                opacity: 1,
                label: "data(id)",
                "text-valign": "center",
                "font-size": 16,
                width: 30,
                height: 30,
            },
        },
        {
            selector: "core",
            style: {
                "selection-box-color": "#AAD8FF",
                "selection-box-border-color": "#8BB0D0",
                "selection-box-opacity": 0.5,
            },
        },
        {
            selector: "edge",
            style: {
                "curve-style": "bezier",
                "haystack-radius": 0,
                width: 3,
                opacity: 1,
                "line-color": "#ccc",
                "target-arrow-shape": "triangle",
                "overlay-padding": "3px",
                label: "",
                "font-size": 16,
                "text-rotation": "autorotate",
            },
        },
        {
            selector: "node:selected",
            style: {
                "border-width": "6px",
                "border-color": "#AAD8FF",
                "border-opacity": 0.5,
                "background-color": "#77828C",
                "text-outline-color": "#77828C",
            },
        },
        {
            selector: ".searchpath",
            style: {
                "background-color": "red",
                "line-color": "red",
                "target-arrow-color": "red",
                "transition-property": "background-color, line-color, target-arrow-color",
                "transition-duration": "0.5s",
            },
        },
    ];

    expect(style).toEqual(expected);
});

const NETWORK = {
    nodes: [
        { data: { id: "a", name: "Alpha", weight: 1, kind: "gene" } },
        { data: { id: "b", name: "Beta", weight: 3, kind: "protein" } },
        { data: { id: "c", name: "Gamma", weight: 5, kind: "gene" } },
    ],
    edges: [
        { data: { id: "ab", source: "a", target: "b", interaction: "binds" } },
        { data: { id: "ac", source: "a", target: "c", interaction: "inhibits" } },
    ],
};

function render(settings) {
    const cy = Cytoscape({ headless: true, styleEnabled: true, elements: structuredClone(NETWORK) });
    const all = { color_picker_nodes: "#548DB8", ...settings };
    cy.style([...styleGenerator(all), ...dataStyle(cy, all)]);
    return (id, property) =>
        String(cy.getElementById(id).style(property))
            .replace(/\s/g, "")
            .replace(/^rgba\((.*),1\)$/, "rgb($1)");
}

test("styleGenerator labels nodes and edges by data fields", () => {
    expect(render({})("a", "label")).toBe("a");
    expect(render({ node_label: "name" })("b", "label")).toBe("Beta");
    expect(render({ node_label: "" })("b", "label")).toBe("");
    expect(render({ edge_label: "interaction" })("ac", "label")).toBe("inhibits");
    expect(render({ label_size: 24 })("a", "font-size")).toBe("24px");
});

test("dataStyle sizes nodes by degree and by numeric fields", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(render({ node_size: { by: "fixed", size: 40 } })("a", "width")).toBe("40px");
    const degree = render({ node_size: { by: "degree", min: 10, max: 50 } });
    expect(degree("a", "width")).toBe("50px");
    expect(degree("b", "width")).toBe("10px");
    const field = render({ node_size: { by: "field", field: "weight", min: 10, max: 50 } });
    expect(field("a", "width")).toBe("10px");
    expect(field("b", "width")).toBe("30px");
    expect(field("c", "height")).toBe("50px");
    expect(render({ node_size: { by: "field", field: "kind", min: 10, max: 50 } })("a", "width")).toBe("30px");
});

test("dataStyle colors by a gradient for numbers and by categories otherwise", () => {
    const gradient = render({ node_color_field: "weight" });
    expect(gradient("a", "background-color")).toBe("rgb(222,235,247)");
    expect(gradient("c", "background-color")).toBe("rgb(84,141,184)");
    const categories = render({ node_color_field: "kind" });
    expect(categories("a", "background-color")).toBe("rgb(230,159,0)");
    expect(categories("c", "background-color")).toBe("rgb(230,159,0)");
    expect(categories("b", "background-color")).toBe("rgb(86,180,233)");
    expect(render({ node_color_field: "missing" })("a", "background-color")).toBe("rgb(84,141,184)");
});
