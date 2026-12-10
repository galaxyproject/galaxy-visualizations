import { locusValid } from "./locus";

describe("locusValid", () => {
    it("accepts a chromosome, a range and a single position", () => {
        for (const locus of ["all", "chr1", "chr1:1-100", "chr1:1,000-2,000", "chr1:10583", "chr1:10,583"]) {
            expect(locusValid(locus)).toBe(true);
        }
    });

    it("refuses a reversed range and text that is no locus", () => {
        for (const locus of ["chr1:100-1", "chr1:5-5", "chr1:", "chr1:a-b", "chr1 10583", ""]) {
            expect(locusValid(locus)).toBe(false);
        }
    });
});
