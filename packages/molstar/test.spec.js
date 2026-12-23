import { test, expect } from "@playwright/test";
import fs from "fs";

const TEST_CIF = fs.readFileSync("./test-data/test.cif");
const TEST_PDB = fs.readFileSync("./test-data/test.pdb");

const maxDiffPixelRatio = 0.06;

const FORMATS = {
    cif: "test-core.cif",
    gro: "test.gro",
    mol: "test.mol",
    mol2: "test.mol2",
    pqr: "test.pqr",
    sdf: "test.sdf",
    xyz: "test.xyz",
};

async function routeDataset(page, id, extension, body) {
    await page.route(`**/api/datasets/${id}`, (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ extension }) }),
    );
    await page.route(`**/api/datasets/${id}/display`, (route) =>
        route.fulfill({ status: 200, contentType: "text/plain", body }),
    );
}

test("basic", async ({ page }) => {
    await routeDataset(page, "__test__", "pdb", TEST_PDB);
    await routeDataset(page, "__cif__", "cif", TEST_CIF);

    await page.goto("/");
    await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false");
    await expect(page).toHaveScreenshot("test_pdb.png", { mask: [page.locator(".msp-log")], maxDiffPixelRatio });

    await page.goto("/?dataset_id=__cif__");
    await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false");
    await expect(page).toHaveScreenshot("test_cif.png", { mask: [page.locator(".msp-log")], maxDiffPixelRatio });
});

for (const [extension, file] of Object.entries(FORMATS)) {
    test(`reads ${file}`, async ({ page }) => {
        await routeDataset(page, "__format__", extension, fs.readFileSync(`./test-data/${file}`));
        await page.goto("/?dataset_id=__format__");
        await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false");
        await expect(page.locator("#message")).toBeHidden();
        await expect(page.getByText("Nothing Loaded")).toHaveCount(0);
    });
}

test("reports a dataset without a structure", async ({ page }) => {
    await routeDataset(page, "__empty__", "pdb", "HEADER    EMPTY\nEND\n");
    await page.goto("/?dataset_id=__empty__");
    await expect(page.locator("#message")).toHaveText("No structure could be read from this pdb dataset");
});

test("supports exactly the formats the plugin XML offers", async ({ page }) => {
    const xml = fs.readFileSync("./public/molstar.xml", "utf-8");
    const offered = [...xml.matchAll(/<test test_attr="ext">([^<]+)<\/test>/g)].map((match) => match[1]);
    await routeDataset(page, "__unsupported__", "cml", "");
    await page.goto("/?dataset_id=__unsupported__");
    await expect(page.locator("#message")).toHaveText(
        `Unsupported dataset format: cml. Supported formats: ${offered.join(", ")}`,
    );
});
