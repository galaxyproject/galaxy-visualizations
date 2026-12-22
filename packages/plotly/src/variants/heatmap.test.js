import { describe, expect, it, vi } from "vitest";

const GET = vi.fn();
vi.mock("galaxy-charts", () => ({ GalaxyApi: () => ({ GET }) }));
vi.mock("@/describeDataset", () => ({
    describeDataset: () => ({ columnCount: 3, columnNames: [], dataStartOffset: 0 }),
    fetchChunk: async () => "",
}));

const { categoryAxis, default: plotlyHeatmap, formatLabels } = await import("@/variants/heatmap");

describe("formatLabels", () => {
    it("keeps labels whole and numbers blank ones", () => {
        expect(formatLabels(["ENSG00000123456", null, "", 7])).toEqual(["ENSG00000123456", "1", "2", "7"]);
    });
});

describe("categoryAxis", () => {
    it("shortens only the tick text, so labels sharing a prefix stay apart", () => {
        const axis = categoryAxis(["ENSG00000123456", "ENSG00000198765", "TP53"]);
        expect(axis.tickvals).toEqual(["ENSG00000123456", "ENSG00000198765", "TP53"]);
        expect(axis.ticktext).toEqual(["ENSG00000...", "ENSG00000...", "TP53"]);
    });
});

describe("plot", () => {
    it("gives each row its own category when labels share their first characters", async () => {
        GET.mockImplementation(async (path) =>
            path.includes("raw_data")
                ? {
                      data: {
                          data: [
                              ["ENSG00000123456", 1, 2],
                              ["ENSG00000198765", 3, 4],
                          ],
                      },
                  }
                : { data: { metadata_data_lines: 2 } },
        );
        const { data, layout } = await plotlyHeatmap("id");
        expect(new Set(data[0].y).size).toBe(2);
        expect(layout.yaxis.tickvals).toEqual(data[0].y);
        expect(layout.yaxis.ticktext).toEqual(["ENSG00000...", "ENSG00000..."]);
    });
});
