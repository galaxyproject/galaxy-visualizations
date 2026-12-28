import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { gunzipSync } from "zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATASET_CONTENT = readFileSync(resolve(__dirname, "test-data/astrip.nii.gz"));

test("basic", async ({ page }) => {
    await page.route("**/api/datasets/__test__", async (route) => {
        await route.fulfill({
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                extension: "nii1.gz",
            }),
        });
    });
    await page.route("**/api/datasets/__test__/display?__filename=file.nii1.gz", async (route) => {
        await route.fulfill({
            status: 200,
            headers: { "Content-Type": "application/gzip" },
            body: DATASET_CONTENT,
        });
    });
    await page.goto("/");
    await expect(page.locator("#niivue-viewport")).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
    await expect(page).toHaveScreenshot("0.png", { threshold: 0 });
});

test("interpolation switches label volumes", async ({ page }) => {
    const labels = gunzipSync(DATASET_CONTENT);
    labels.writeInt16LE(1002, 68); // NIFTI_INTENT_LABEL, which NiiVue draws as nearest by default
    await page.route("**/api/datasets/__test__", (route) => route.fulfill({ json: { extension: "nii1" } }));
    await page.route("**/api/datasets/__test__/display?__filename=file.nii1", (route) =>
        route.fulfill({ body: labels }),
    );
    await page.goto("/");
    const canvas = page.locator("#niivue-viewport");
    await expect(canvas).toHaveAttribute("aria-busy", "false", { timeout: 30000 });
    await page.getByRole("button").first().click();
    await expect(page.getByRole("switch")).toHaveCount(2);
    await page.waitForTimeout(500); // the opening side panel resizes the canvas
    const smooth = await canvas.screenshot();
    await page.getByRole("switch").last().click();
    await expect.poll(async () => smooth.equals(await canvas.screenshot())).toBe(false);
});

test("shows the error message", async ({ page }) => {
    await page.route("**/api/datasets/__test__", (route) => route.fulfill({ json: { extension: "txt" } }));
    await page.goto("/");
    await expect(page.getByText("Unsupported file format: txt.")).toBeVisible();
    await expect(page).toHaveScreenshot("message.png", { threshold: 0 });
});
