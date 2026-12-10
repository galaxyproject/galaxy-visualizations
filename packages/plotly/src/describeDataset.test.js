import { beforeEach, describe, it, expect, vi } from "vitest";

const { GET } = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("galaxy-charts", () => ({ GalaxyApi: () => ({ GET }) }));

import { describeDataset, fetchDataStartOffset, sliceColumns } from "./describeDataset.js";

const TSV = {
    extension: "tsv",
    metadata_columns: 3,
    metadata_column_names: ["SampleID", "Tissue", "Score"],
    metadata_column_types: ["str", "str", "float"],
};

describe("describeDataset", () => {
    it("starts after the header line of tsv and csv", () => {
        const result = describeDataset(TSV);
        expect(result.dataStartOffset).toBe(1);
        expect(result.columnCount).toBe(3);
        expect(result.columnNames).toEqual(["SampleID", "Tissue", "Score"]);
        expect(result.columnTypes).toEqual(["str", "str", "float"]);
        expect(describeDataset({ ...TSV, extension: "csv" }).dataStartOffset).toBe(1);
    });

    it("keeps the first row of tabular data whose tool sets column_names", () => {
        const result = describeDataset({ ...TSV, extension: "tabular" });
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnNames).toEqual(["SampleID", "Tissue", "Score"]);
    });

    it("keeps the first row of plain tabular data", () => {
        const result = describeDataset({ ...TSV, extension: "tabular", metadata_column_names: null });
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnNames).toEqual([]);
    });

    it("skips the lines Galaxy hides with data_line_offset", () => {
        expect(
            describeDataset({ ...TSV, extension: "sra_manifest.tabular" }, { data_line_offset: 1 }).dataStartOffset,
        ).toBe(1);
        expect(describeDataset({ ...TSV, extension: "tabular" }, { data_line_offset: 2 }).dataStartOffset).toBe(2);
    });

    it("takes the larger of the header line and data_line_offset", () => {
        expect(describeDataset(TSV, { data_line_offset: 1 }).dataStartOffset).toBe(1);
        expect(describeDataset(TSV, { data_line_offset: 2 }).dataStartOffset).toBe(2);
    });

    it("hides nothing without a chunk", () => {
        expect(describeDataset({ ...TSV, extension: "tabular" }, undefined).dataStartOffset).toBe(0);
        expect(describeDataset({ ...TSV, extension: "tabular" }, {}).dataStartOffset).toBe(0);
    });

    it("returns no names when column_names is empty, mismatched or not an array", () => {
        expect(describeDataset({ ...TSV, metadata_column_names: [] }).columnNames).toEqual([]);
        expect(describeDataset({ ...TSV, metadata_column_names: ["only-one"] }).columnNames).toEqual([]);
        expect(describeDataset({ ...TSV, metadata_column_names: "not-an-array" }).columnNames).toEqual([]);
    });

    it("returns no names on the degenerate columnCount=0 case", () => {
        const result = describeDataset({
            metadata_columns: 0,
            metadata_column_names: [],
            metadata_column_types: [],
        });
        expect(result.columnNames).toEqual([]);
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnCount).toBe(0);
    });

    it("falls back columnCount to column_types length when metadata_columns is missing", () => {
        const result = describeDataset({
            metadata_column_types: ["str", "float"],
        });
        expect(result.columnCount).toBe(2);
    });

    it("returns empty columnTypes when metadata_column_types is null", () => {
        const result = describeDataset({
            metadata_columns: 3,
            metadata_column_names: null,
            metadata_column_types: null,
        });
        expect(result.columnTypes).toEqual([]);
    });

    it("coerces a numeric-string metadata_columns", () => {
        const result = describeDataset({ ...TSV, metadata_columns: "3" });
        expect(result.columnCount).toBe(3);
        expect(result.columnNames).toEqual(["SampleID", "Tissue", "Score"]);
    });
});

describe("fetchDataStartOffset", () => {
    beforeEach(() => {
        GET.mockReset();
    });

    it("reads data_line_offset from the first display chunk", async () => {
        GET.mockImplementation(async (path) =>
            path.includes("/display?offset=0&ck_size=1")
                ? { data: { data_line_offset: 1 } }
                : { data: { ...TSV, extension: "sra_manifest.tabular" } },
        );
        expect(await fetchDataStartOffset("id")).toBe(1);
        expect(GET).toHaveBeenCalledWith("/api/datasets/id/display?offset=0&ck_size=1");
    });

    it("falls back to the header line when the chunk request fails", async () => {
        GET.mockImplementation(async (path) => {
            if (path.includes("/display")) {
                throw new Error("Request failed.");
            }
            return { data: TSV };
        });
        vi.spyOn(console, "debug").mockImplementation(() => {});
        expect(await fetchDataStartOffset("id")).toBe(1);
    });
});

describe("sliceColumns", () => {
    it("is a no-op when offset is 0", () => {
        const columnsList = [{ x: [1, 2, 3], y: [4, 5, 6] }];
        sliceColumns(columnsList, 0);
        expect(columnsList).toEqual([{ x: [1, 2, 3], y: [4, 5, 6] }]);
    });

    it("drops the first row of each array when offset is 1", () => {
        const columnsList = [{ x: [1, 2, 3], y: [4, 5, 6] }];
        sliceColumns(columnsList, 1);
        expect(columnsList).toEqual([{ x: [2, 3], y: [5, 6] }]);
    });

    it("slices independently per track", () => {
        const columnsList = [{ x: ["a", "b", "c"] }, { y: [10, 20, 30, 40] }];
        sliceColumns(columnsList, 1);
        expect(columnsList).toEqual([{ x: ["b", "c"] }, { y: [20, 30, 40] }]);
    });

    it("leaves non-array track values untouched", () => {
        // Defensive: if columnsStore ever yields a missing key or a
        // non-array value, we must not throw on slice(0).
        const columnsList = [{ x: [1, 2, 3], y: undefined, label: null, extra: "skip-me" }];
        sliceColumns(columnsList, 1);
        expect(columnsList[0].x).toEqual([2, 3]);
        expect(columnsList[0].y).toBeUndefined();
        expect(columnsList[0].label).toBeNull();
        expect(columnsList[0].extra).toBe("skip-me");
    });

    it("handles an empty columnsList without throwing", () => {
        const columnsList = [];
        expect(() => sliceColumns(columnsList, 1)).not.toThrow();
        expect(columnsList).toEqual([]);
    });

    it("handles a track with no array values without throwing", () => {
        const columnsList = [{}];
        expect(() => sliceColumns(columnsList, 1)).not.toThrow();
        expect(columnsList).toEqual([{}]);
    });
});
