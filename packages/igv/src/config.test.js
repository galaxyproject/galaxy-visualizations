import fs from "fs";
import path from "path";
import CONFIG from "./config.yml";

const XML = fs.readFileSync(path.resolve(__dirname, "../public/igv.xml"), "utf8");
const GALAXY_INDEXES = ["bam_index", "bcf_index", "cram_index", "tabix_index"];

function dataSources() {
    return [...XML.matchAll(/<test test_attr="ext">([^<]+)<\/test>/g)].map((match) => match[1]).sort();
}

function trackExtensions() {
    const match = /<name>urlDataset<\/name>[\s\S]*?<extension>([^<]+)<\/extension>/.exec(XML);
    return match[1].split(",").sort();
}

describe("config.yml", () => {
    it("maps every datatype igv.xml offers, and no other", () => {
        const types = Object.keys(CONFIG).sort();
        expect(dataSources()).toEqual(types);
        expect(trackExtensions()).toEqual(types);
    });

    it("names only index metadata that Galaxy datatypes define", () => {
        for (const [type, entry] of Object.entries(CONFIG)) {
            if (entry.index) {
                expect(GALAXY_INDEXES, type).toContain(entry.index);
            }
        }
    });

    it("loads a fasta without an index, since Galaxy keeps none for it", () => {
        expect(CONFIG.fasta.index).toBeUndefined();
    });

    it("offers no bcf, which igv.js cannot read", () => {
        expect(CONFIG.bcf).toBeUndefined();
        expect(dataSources()).not.toContain("bcf");
    });
});
