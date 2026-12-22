import { test, expect } from "@playwright/test";
import fs from "fs";

const DATASETS = ["square.plyascii", "horse.plybinary", "square.vtpascii", "human.vtpbinary"];

for (const name of DATASETS) {
    test(`renders ${name}`, async ({ page }) => {
        const [id, extension] = name.split(".");
        await page.route(`**/api/datasets/${id}`, (route) =>
            route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ extension }) }),
        );
        await page.route(`**/api/datasets/${id}/display`, (route) =>
            route.fulfill({ status: 200, body: fs.readFileSync(`./test-data/${name}`) }),
        );
        const errors = [];
        page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
        await page.goto(`/?dataset_id=${id}`);
        await expect(page.locator("#app canvas")).toBeVisible();
        await expect(page.locator("#app strong")).toHaveCount(0);
        await page.waitForTimeout(1000);
        expect(errors).toEqual([]);
        await expect(page).toHaveScreenshot(`${id}_${extension}.png`, { maxDiffPixelRatio: 0.02 });
    });
}
