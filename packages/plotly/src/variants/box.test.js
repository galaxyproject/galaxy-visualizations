import { beforeEach, describe, expect, it, vi } from "vitest";
import COLOR_SCHEMES from "@/colors.json";

const fetchColumns = vi.fn();
vi.mock("galaxy-charts", () => ({ useColumnsStore: () => ({ fetchColumns, missingColumns: () => [] }) }));
vi.mock("@/describeDataset", () => ({ fetchDataStartOffset: async () => 0, sliceColumns: () => {} }));

const { groupBoxes, default: plotlyBox } = await import("@/variants/box");

const site = ["Site", "site 10", "site 2", "site 10", "site 2", "site 2"];
const treatment = ["Treatment", "drug", "drug", "control", "control", "drug"];
const values = [null, 5, 1, 7, 2, 3];

const settings = { colorschema: "classic", x_axis_label: "Site", y_axis_label: "Depth" };
const track = { color: "#0000ff", name: "Depth" };

describe("groupBoxes", () => {
    it("splits values by group and skips a header row and missing values", () => {
        const byGroup = groupBoxes({
            category: [...site, "site 2"],
            group: [...treatment, "drug"],
            y: [...values, ""],
        });
        expect([...byGroup.entries()]).toEqual([
            ["drug", { x: ["site 10", "site 2", "site 2"], y: [5, 1, 3] }],
            ["control", { x: ["site 10", "site 2"], y: [7, 2] }],
        ]);
    });

    it("places values at the label without a category column", () => {
        expect(groupBoxes({ y: [1, 2] }, "Depth (1)").get("")).toEqual({ x: ["Depth (1)", "Depth (1)"], y: [1, 2] });
    });

    it("treats numeric categories and groups as names", () => {
        const byGroup = groupBoxes({ category: [1, 2], group: [0, 0], y: [3, 4] });
        expect(byGroup.get("0").x).toEqual(["1", "2"]);
    });
});

describe("plot", () => {
    beforeEach(() => {
        fetchColumns.mockResolvedValue([{ category: site, group: treatment, y: values }]);
    });

    it("is unchanged without category and group columns", async () => {
        fetchColumns.mockResolvedValue([{ y: values }, { y: [1, 2] }]);
        const { data, layout } = await plotlyBox("id", settings, [track, { color: "#ff0000", name: "Other" }]);
        expect(data).toEqual([
            { marker: { color: "#0000ff" }, name: "Depth (1)", type: "box", y: values },
            { marker: { color: "#ff0000" }, name: "Other (2)", type: "box", y: [1, 2] },
        ]);
        expect(layout).toEqual({ xaxis: { title: { text: "Site" } }, yaxis: { title: { text: "Depth" } } });
    });

    it("draws one series over naturally ordered categories", async () => {
        fetchColumns.mockResolvedValue([{ category: site, y: values }]);
        const { data, layout } = await plotlyBox("id", settings, [track]);
        expect(data.map((trace) => [trace.name, trace.marker.color])).toEqual([["Depth (1)", "#0000ff"]]);
        expect(layout.xaxis).toMatchObject({ categoryarray: ["site 2", "site 10"], type: "category" });
    });

    it("draws groups side by side in the scheme's colors", async () => {
        const { data, layout } = await plotlyBox("id", settings, [track]);
        expect(data.map((trace) => trace.name)).toEqual(["control", "drug"]);
        expect(data.map((trace) => trace.marker.color)).toEqual(COLOR_SCHEMES.classic.slice(0, 2));
        expect(new Set(data.map((trace) => trace.offsetgroup)).size).toBe(2);
        expect(layout.boxmode).toBe("group");
    });

    it("draws groups without categories at the track's label", async () => {
        fetchColumns.mockResolvedValue([{ group: treatment, y: values }]);
        const { data, layout } = await plotlyBox("id", settings, [track]);
        expect(data.map((trace) => trace.name)).toEqual(["control", "drug"]);
        expect(layout.xaxis.categoryarray).toEqual(["Depth (1)"]);
    });

    it("gives a group one color and one legend entry across tracks without overlapping boxes", async () => {
        const columns = { category: site, group: treatment, y: values };
        fetchColumns.mockResolvedValue([columns, columns]);
        const { data } = await plotlyBox("id", settings, [track, { color: "#ff0000", name: "Other" }]);
        const drug = data.filter((trace) => trace.name === "drug");
        expect(new Set(drug.map((trace) => trace.marker.color)).size).toBe(1);
        expect(drug.map((trace) => trace.showlegend)).toEqual([true, false]);
        expect(new Set(data.map((trace) => trace.offsetgroup)).size).toBe(4);
    });

    it("keeps a plain track next to a split one", async () => {
        fetchColumns.mockResolvedValue([{ category: site, y: values }, { y: values }]);
        const { data, layout } = await plotlyBox("id", settings, [track, { color: "#ff0000", name: "All" }]);
        expect(data.map((trace) => trace.name)).toEqual(["Depth (1)", "All (2)"]);
        expect(layout.xaxis.categoryarray).toEqual(["site 2", "site 10", "All (2)"]);
    });
});
