import { test, expect } from "@playwright/test";
import fs from "fs";

test("renders embeddings and cell sets from a config", async ({ page }) => {
    await page.route("**/api/datasets/__test__/display", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: fs.readFileSync("./test-data/config.vitessce.json"),
        }),
    );
    await page.route("http://test-data.local/*", (route) => {
        const name = new URL(route.request().url()).pathname.slice(1);
        route.fulfill({ status: 200, contentType: "application/json", body: fs.readFileSync(`./test-data/${name}`) });
    });
    await page.route("https://data-1.vitessce.io/genes_filtered.json", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
    );
    const errors = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    await page.goto("/?dataset_id=__test__");
    await expect(page.getByText("60 cells")).toHaveCount(2);
    await expect(page.getByText("Clusters")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open error info" })).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(errors).toEqual([]);
    await expect(page).toHaveScreenshot("config.png", { maxDiffPixelRatio: 0.02 });
});
