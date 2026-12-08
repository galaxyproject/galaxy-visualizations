import { describe, it, expect } from "vitest";
import { describeDataset } from "./describeDataset.js";

describe("describeDataset", () => {
    it("shows every line of a csv or tsv, its header included", () => {
        const result = describeDataset(
            {
                metadata_columns: 3,
                metadata_column_names: ["SampleID", "Tissue", "Score"],
                metadata_column_types: ["str", "str", "float"],
                metadata_data_lines: 100,
                metadata_comment_lines: 1,
            },
            { data_line_offset: 0, column_names: ["SampleID", "Tissue", "Score"] },
        );
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnTitles).toEqual(["1: SampleID", "2: Tissue", "3: Score"]);
        expect(result.totalRows).toBe(101);
    });

    it("keeps the first line of a tabular with column names set by a tool", () => {
        const result = describeDataset(
            {
                metadata_columns: 3,
                metadata_column_names: ["GeneID", "Base mean", "P-adj"],
                metadata_column_types: ["str", "float", "float"],
                metadata_data_lines: 100,
                metadata_comment_lines: 0,
            },
            { data_line_offset: 0, column_names: ["GeneID", "Base mean", "P-adj"] },
        );
        expect(result.dataStartOffset).toBe(0);
        expect(result.columnTitles).toEqual(["1: GeneID", "2: Base mean", "3: P-adj"]);
        expect(result.totalRows).toBe(100);
    });

    it("counts comment lines as rows", () => {
        const result = describeDataset(
            { metadata_columns: 2, metadata_data_lines: 3, metadata_comment_lines: 2 },
            { data_line_offset: 0 },
        );
        expect(result.totalRows).toBe(5);
    });

    it("skips the lines the chunk's data_line_offset hides", () => {
        const result = describeDataset(
            { metadata_columns: 2, metadata_data_lines: 10, metadata_comment_lines: 1 },
            { data_line_offset: 1, column_names: ["Run", "Sample"] },
        );
        expect(result.dataStartOffset).toBe(1);
        expect(result.totalRows).toBe(10);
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

    it("loads until an empty page when the line counts are unknown", () => {
        const result = describeDataset({
            metadata_columns: 3,
            metadata_data_lines: null,
            metadata_comment_lines: null,
        });
        expect(result.totalRows).toBe(99999);
    });
});
