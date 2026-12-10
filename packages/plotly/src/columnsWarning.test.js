import { describe, it, expect } from "vitest";
import { columnsWarning } from "./columnsWarning.js";

describe("columnsWarning", () => {
    it("is empty when every track has every column", () => {
        expect(
            columnsWarning(
                [
                    { x: "auto", y: "2" },
                    { x: "1", y: "3" },
                ],
                ["x", "y"],
            ),
        ).toBeUndefined();
    });

    it("names the columns a track lacks", () => {
        expect(columnsWarning([{ x: "auto", y: "2" }, { x: "1" }], ["x", "y"])).toBe(
            "Select a column for y on every track.",
        );
        expect(columnsWarning([{ label: "", y: null }], ["label", "x", "y"])).toBe(
            "Select a column for label, x, y on every track.",
        );
    });

    it("is empty without tracks", () => {
        expect(columnsWarning([], ["y"])).toBeUndefined();
        expect(columnsWarning(undefined, ["y"])).toBeUndefined();
    });
});
