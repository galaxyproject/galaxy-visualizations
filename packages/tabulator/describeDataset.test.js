import { describe, it, expect } from "vitest";
import { describeDataset } from "./describeDataset.js";

describe("describeDataset", () => {
    it("shows every line of a csv or tsv, its header included", () => {
        const result = describeDataset(
            { metadata_columns: 3, metadata_column_names: ["SampleID", "Tissue", "Score"] },
            { data_line_offset: 0, column_names: ["SampleID", "Tissue", "Score"] },
        );
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnTitles).toEqual(["1: SampleID", "2: Tissue", "3: Score"]);
    });

    it("keeps the first line of a tabular with column names set by a tool", () => {
        const result = describeDataset(
            { metadata_columns: 3, metadata_column_names: ["GeneID", "Base mean", "P-adj"] },
            { data_line_offset: 0, column_names: ["GeneID", "Base mean", "P-adj"] },
        );
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnTitles).toEqual(["1: GeneID", "2: Base mean", "3: P-adj"]);
    });

    it("skips the lines the chunk's data_line_offset hides", () => {
        const result = describeDataset(
            { metadata_columns: 2 },
            { data_line_offset: 1, column_names: ["Run", "Sample"] },
        );
        expect(result.dataStartOffset).toBe(1);
    });

    it("prefers the chunk's column names, which include datatype names", () => {
        const result = describeDataset(
            { metadata_columns: 3, metadata_column_names: [] },
            { data_line_offset: 0, column_names: ["Chrom", "Start", null] },
        );
        expect(result.columnTitles).toEqual(["1: Chrom", "2: Start", "3"]);
    });

    it("falls back to metadata column names when the chunk has none", () => {
        const result = describeDataset(
            { metadata_columns: 2, metadata_column_names: ["GeneID", "Base mean"] },
            { data_line_offset: 0 },
        );
        expect(result.columnTitles).toEqual(["1: GeneID", "2: Base mean"]);
    });

    it("falls back to metadata when the chunk request failed", () => {
        const result = describeDataset(
            { metadata_columns: 2, metadata_column_names: ["GeneID", "Base mean"] },
            undefined,
        );
        expect(result.columnTitles).toEqual(["1: GeneID", "2: Base mean"]);
        expect(result.dataStartOffset).toBe(0);
    });

    it("numbers columns without names", () => {
        const result = describeDataset({ metadata_columns: 3, metadata_column_types: ["str", "str", "float"] });
        expect(result.columnTitles).toEqual(["1", "2", "3"]);
        expect(result.dataStartOffset).toBe(0);
    });

    it("falls back columnCount to column_types length when metadata_columns is missing", () => {
        const result = describeDataset({ metadata_column_types: ["str", "float"] });
        expect(result.columnCount).toBe(2);
    });

    it("coerces a numeric-string metadata_columns", () => {
        const result = describeDataset({ metadata_columns: "3" });
        expect(result.columnCount).toBe(3);
    });
});
