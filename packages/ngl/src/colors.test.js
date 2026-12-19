import { readFileSync } from "node:fs";
import { ColormakerRegistry } from "ngl";

const xml = new DOMParser().parseFromString(readFileSync("public/ngl.xml", "utf8"), "text/xml");

function declaredValues(name) {
    const input = [...xml.querySelectorAll("input")].find((node) => node.querySelector("name").textContent === name);
    return [...input.querySelectorAll("data > data > value")].map((node) => node.textContent);
}

describe("colorscheme", () => {
    it("offers only schemes NGL registers", () => {
        const registered = Object.keys(ColormakerRegistry.getSchemes());
        const offered = declaredValues("colorscheme");
        expect(offered.length).toBeGreaterThan(0);
        expect(offered.filter((scheme) => !registered.includes(scheme))).toEqual([]);
    });
});
