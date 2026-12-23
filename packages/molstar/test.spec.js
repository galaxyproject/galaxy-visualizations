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
    await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
    await expect(page).toHaveScreenshot("test_pdb.png", { mask: [page.locator(".msp-log")], maxDiffPixelRatio });

    await page.goto("/?dataset_id=__cif__");
    await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
    await expect(page).toHaveScreenshot("test_cif.png", { mask: [page.locator(".msp-log")], maxDiffPixelRatio });
});

for (const [extension, file] of Object.entries(FORMATS)) {
    test(`reads ${file}`, async ({ page }) => {
        await routeDataset(page, "__format__", extension, fs.readFileSync(`./test-data/${file}`));
        await page.goto("/?dataset_id=__format__");
        await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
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

async function openWithSettings(page, extension, file, settings, embedded = false) {
    await routeDataset(page, "__settings__", extension, fs.readFileSync(`./test-data/${file}`));
    const query = `dataset_id=__settings__&embedded=${embedded}&settings=${encodeURIComponent(JSON.stringify(settings))}`;
    await page.goto(`/?${query}`);
    await expect(page.locator("#molstar-viewer")).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
    await expect(page.locator("#message")).toBeHidden();
}

test("applies the representation setting", async ({ page }) => {
    await openWithSettings(page, "pdb", "test.pdb", { representation: "molecular-surface" });
    await expect(page.locator(".msp-layout-right").getByText("Molecular Surface")).toBeVisible();
});

test("draws a small molecule with every offered representation", async ({ page }) => {
    const xml = fs.readFileSync("./public/molstar.xml", "utf-8");
    const block = xml.slice(xml.indexOf("<name>representation</name>"), xml.indexOf("<name>color</name>"));
    const offered = [...block.matchAll(/<value>([^<]+)<\/value>/g)].map((match) => match[1]);
    for (const representation of new Set(offered)) {
        await openWithSettings(page, "sdf", "test.sdf", { representation });
        await expect(page.locator(".msp-layout-right")).toContainText(
            /Preset\s*Add[\s\S]*?(All|Ligand)\s*(Ball & Stick|Molecular Surface|Spacefill)/,
        );
    }
});

test("hides the controls when embedded", async ({ page }) => {
    await openWithSettings(page, "pdb", "test.pdb", { background: "#000000" }, true);
    await expect(page.locator(".msp-layout-right")).toHaveCount(0);
});

const exact = (page) => ({
    mask: [page.locator(".msp-log"), page.locator(".msp-left-panel-controls-buttons")],
    threshold: 0,
});

test("draws a molecular surface on black", async ({ page }) => {
    await openWithSettings(page, "pdb", "test.pdb", { representation: "molecular-surface", background: "#000000" });
    await expect(page).toHaveScreenshot("surface.png", exact(page));
});

test("draws the illustrative style", async ({ page }) => {
    await openWithSettings(page, "pdb", "test.pdb", { representation: "illustrative" });
    await expect(page).toHaveScreenshot("illustrative.png", exact(page));
});

test("draws atomic detail without hydrogens colored by element", async ({ page }) => {
    await openWithSettings(page, "sdf", "test.sdf", {
        representation: "atomic-detail",
        color: "element-symbol",
        hide_hydrogens: true,
    });
    await expect(page).toHaveScreenshot("atomic.png", exact(page));
});

test("shows only the viewport when embedded with a cartoon colored by residue", async ({ page }) => {
    await openWithSettings(
        page,
        "pdb",
        "test.pdb",
        { representation: "polymer-and-ligand", color: "residue-name", background: "#808080" },
        true,
    );
    await expect(page).toHaveScreenshot("embedded.png", exact(page));
});
