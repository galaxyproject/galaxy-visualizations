import { MAX_RANGE, regionError } from "./region";

describe("regionError", () => {
    it("accepts a region up to the maximum range", () => {
        expect(regionError(1, 99999)).toBe("");
        expect(regionError(1, 1 + MAX_RANGE)).toBe("");
    });

    it("refuses a region beyond the maximum range", () => {
        expect(regionError(1, 2 + MAX_RANGE)).toBe("We cannot output more than 10Mb at a time!");
    });

    it("refuses an end at or before the start", () => {
        for (const end of [5, 4]) {
            expect(regionError(5, end)).toBe("Invalid input: End position must be bigger than start position!");
        }
    });
});
