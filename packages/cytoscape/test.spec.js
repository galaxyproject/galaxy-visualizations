import { test, expect } from "@playwright/test";
import DATASET_CONTENT from "./test-data/test.json" with { type: "json" };

test("basic", async ({ page }) => {
    await page.route("http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.cytoscapejson", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_CONTENT),
        });
    });

    // start
    await page.goto("/");
    await expect(page).toHaveScreenshot("0.png", { threshold: 0 });
});

test("runs A* between two tapped nodes", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.route("http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.cytoscapejson", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                elements: {
                    nodes: ["a", "b", "c"].map((id, index) => ({ data: { id }, position: { x: index * 100, y: 0 } })),
                    edges: [
                        { data: { id: "ab", source: "a", target: "b" } },
                        { data: { id: "bc", source: "b", target: "c" } },
                    ],
                },
            }),
        }),
    );
    await page.setViewportSize({ width: 900, height: 600 });
    await page.goto(`/?settings=${encodeURIComponent(JSON.stringify({ search_algorithm: "astar" }))}`);
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.mouse.click(450, 300);
    await page.mouse.click(815, 300);
    await page.waitForTimeout(1000);
    expect(errors).toEqual([]);
});
