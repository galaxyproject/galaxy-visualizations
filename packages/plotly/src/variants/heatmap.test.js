import { describe, expect, it, vi } from "vitest";

const GET = vi.fn();
vi.mock("galaxy-charts", () => ({ GalaxyApi: () => ({ GET }) }));
vi.mock("@/describeDataset", () => ({
    describeDataset: () => ({ columnCount: 3, columnNames: [], dataStartOffset: 0 }),
    fetchChunk: async () => "",
}));

const { categoryAxis, default: plotlyHeatmap } = await import("@/variants/heatmap");

describe("categoryAxis", () => {
    it("shows each position with its shortened label, or its index when the label is blank", () => {
        const axis = categoryAxis(["ENSG00000123456", null, "", "TP53"]);
        expect(axis.labelalias).toEqual({ 0: "ENSG00000...", 1: 1, 2: 2, 3: "TP53" });
        expect(axis.tickvals).toBeUndefined();
    });
});

describe("plot", () => {
    it("keeps a row for every line when labels repeat, share a prefix or match a fallback", async () => {
        const rows = [
            ["ENSG00000123456", 1, 2],
            ["ENSG00000198765", 3, 4],
            ["TP53", 5, 6],
            ["TP53", 7, 8],
            ["", 9, 10],
            ["4", 11, 12],
        ];
        GET.mockImplementation(async (path) =>
            path.includes("raw_data") ? { data: { data: rows } } : { data: { metadata_data_lines: rows.length } },
        );
        const { data, layout } = await plotlyHeatmap("id");
        expect(data[0].y).toEqual([0, 1, 2, 3, 4, 5]);
        expect(new Set(data[0].y).size).toBe(rows.length);
        expect(Object.values(layout.yaxis.labelalias)).toEqual([
            "ENSG00000...",
            "ENSG00000...",
            "TP53",
            "TP53",
            4,
            "4",
        ]);
    });
});
