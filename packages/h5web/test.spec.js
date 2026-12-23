import { test, expect } from "@playwright/test";
import fs from "fs";

test("lists the file and shows a dataset as a heatmap", async ({ page }) => {
    await page.route("**/api/datasets/__test__/content/meta?**", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: fs.readFileSync("./test-data/meta.json") }),
    );
    await page.route("**/api/datasets/__test__/content/data?**", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/octet-stream",
            body: fs.readFileSync("./test-data/DS1.bin"),
        }),
    );
    const errors = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    await page.goto("/?dataset_id=__test__");
    await expect(page.getByRole("treeitem", { name: "DS2" })).toBeVisible();
    await page.getByRole("treeitem", { name: "DS1" }).click();
    await expect(page.getByRole("tab", { name: "Heatmap" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("figure", { name: "DS1" })).toBeVisible();
    await expect(page.locator('abbr[title="12"]')).not.toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(errors).toEqual([]);
    await expect(page).toHaveScreenshot("heatmap.png");
});
