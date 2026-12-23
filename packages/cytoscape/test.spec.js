import { test, expect } from "@playwright/test";
import fs from "fs";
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

test("loads a sif network", async ({ page }) => {
    const errors = [];
    page.on("console", (message) => message.text().startsWith("Dataset fetch error") && errors.push(message.text()));
    await page.route("http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.cytoscapejson", (route) =>
        route.fulfill({ status: 200, contentType: "text/plain", body: "a\tpp\tb c\nb\tpp\tc\n" }),
    );
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
});

const NETWORK = fs.readFileSync("./test-data/network.json");
const COLORS = { color_picker_nodes: "#548DB8", color_picker_edges: "#A5A5A5", color_picker_highlighted: "#C00000" };

async function openNetwork(page, settings) {
    await page.route("http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.cytoscapejson", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: NETWORK }),
    );
    await page.setViewportSize({ width: 900, height: 600 });
    await page.goto(`/?settings=${encodeURIComponent(JSON.stringify({ ...COLORS, ...settings }))}`);
    await expect(page.locator("canvas").first()).toBeVisible();
}

test("labels, sizes and colors nodes by data fields", async ({ page }) => {
    await openNetwork(page, {
        layout_name: "circle",
        curve_style: "bezier",
        node_label: "name",
        edge_label: "interaction",
        label_size: 14,
        node_size: { by: "field", field: "score", min: 20, max: 70 },
        node_color_field: "kind",
    });
    await expect(page).toHaveScreenshot("fields.png", { threshold: 0 });
});

test("sizes nodes by degree and colors them by a numeric field", async ({ page }) => {
    await openNetwork(page, {
        layout_name: "concentric",
        directed: true,
        node_label: "name",
        node_size: { by: "degree", min: 20, max: 80 },
        node_color_field: "score",
        edge_width: 5,
        layout_spacing: 1.2,
    });
    await expect(page).toHaveScreenshot("degree.png", { threshold: 0 });
});

test("lays out a graph without positions on a grid and highlights the spanning tree", async ({ page }) => {
    await openNetwork(page, { layout_name: "preset", search_algorithm: "kruskal", node_label: "" });
    await expect(page).toHaveScreenshot("kruskal.png", { threshold: 0 });
});
