import { test, expect } from "@playwright/test";
import { embedVisualization, galaxyMessages } from "../../playwright.shared.mjs";
import DATASET_COLUMNS_MATRIX from "./test-data/api.datasets.columns.matrix.json" with { type: "json" };

function chunk(dataLineOffset) {
    return { ck_data: "", offset: 0, data_line_offset: dataLineOffset, column_names: null };
}

async function plotted(page, traces = 1) {
    await page.waitForFunction((count) => document.querySelector(".js-plotly-plot")?.calcdata?.length >= count, traces);
}

async function openVariant(page, xml, tracks, traces = 1) {
    const params = new URLSearchParams({ dataset_id: "__variants__", tracks: JSON.stringify(tracks), xml });
    await page.goto(`/?${params}`);
    await plotted(page, traces);
}

for (const name of ["basic", "pie"]) {
    test(`start ${name} and add a track`, async ({ page }) => {
        await page.goto(name === "basic" ? "/" : `/?xml=plotly_${name}`);
        await plotted(page);
        await expect.soft(page).toHaveScreenshot(`${name}.png`);
        await page.locator('[data-description="sidebutton expand"]').click();
        await page.getByRole("button", { name: "Add New Track" }).click();
        const missing = name === "basic" ? ["Column: 3"] : ["Column: 1", "Column: 3"];
        await expect(page.getByText("Please select a column.")).toHaveCount(missing.length);
        expect(await page.evaluate(() => document.querySelector(".js-plotly-plot").data.length)).toBe(1);
        for (const column of missing) {
            await page
                .locator(".n-base-selection")
                .filter({ has: page.locator(".n-base-selection-placeholder") })
                .first()
                .click();
            await page
                .locator(".n-base-select-option", { hasText: new RegExp(`^${column}$`) })
                .filter({ visible: true })
                .click();
            await expect(page.locator(".n-base-select-menu").filter({ visible: true })).toHaveCount(0);
        }
        await plotted(page, 2);
        await page.locator(".overflow-y-auto").evaluateAll((panels) => panels.forEach((panel) => panel.scrollTo(0, 0)));
        await page.getByText("Charts UI").hover();
        await expect.soft(page).toHaveScreenshot(`${name}_add_track.png`);
    });
}

for (const name of ["box", "groups", "heatmap", "histogram", "surface", "volcano"]) {
    test(`start ${name}`, async ({ page }) => {
        await page.goto(`/?xml=plotly_${name}`);
        await plotted(page);
        await expect.soft(page).toHaveScreenshot(`${name}.png`);
    });
}

test("keeps a new visualization saved while initializing its columns", async ({ page }) => {
    await page.goto("/");
    await embedVisualization(page, { src: "/?xml=plotly_groups" });
    await expect
        .poll(() => galaxyMessages(page).then((m) => m.at(-1)?.visualization_config.tracks[0]))
        .toMatchObject({
            x: "1",
            y: "2",
        });
    expect((await galaxyMessages(page)).map((m) => m.visualization_saved)).toEqual([true]);
});

test("draws complete tracks around an incomplete one and leaves its unset column alone", async ({ page }) => {
    await openVariant(
        page,
        "plotly_histogram",
        [{ name: "First", x: "1" }, { name: "Incomplete" }, { name: "Third", x: "2" }],
        2,
    );
    const traces = await page.evaluate(() => document.querySelector(".js-plotly-plot").data.map((trace) => trace.name));
    expect(traces).toEqual(["First (1)", "Third (3)"]);
});

test("basic bars, lines and scatter", async ({ page }) => {
    await openVariant(
        page,
        "plotly",
        [
            { type: "bar", name: "Depth", label: "0", y: "5" },
            { type: "lines", name: "Score", label: "0", y: "6" },
        ],
        2,
    );
    await expect.soft(page).toHaveScreenshot("basic_bar_lines.png");

    await openVariant(page, "plotly", [{ type: "scatter", name: "Score by fold change", label: "0", x: "3", y: "6" }]);
    await expect.soft(page).toHaveScreenshot("basic_scatter.png");
});

test("an incomplete track keeps the plot in place", async ({ page }) => {
    await openVariant(page, "plotly", [
        { type: "scatter", name: "Complete", label: "0", x: "3", y: "6" },
        { type: "scatter", name: "Incomplete", label: "0", x: "3" },
    ]);
    const plot = await page.locator(".js-plotly-plot").boundingBox();
    expect(plot.y).toBe(0);
    expect(plot.height).toBe(page.viewportSize().height);
});

test("volcano with up and down regulated features", async ({ page }) => {
    await openVariant(page, "plotly_volcano", [{ name: "Drug vs control", label: "0", x: "3", y: "4" }], 3);
    await expect.soft(page).toHaveScreenshot("volcano_regulated.png");
});

test("box plot with categories and groups", async ({ page }) => {
    await openVariant(page, "plotly_box", [{ name: "Depth", y: "5", category: "1", group: "2" }], 2);
    await expect.soft(page).toHaveScreenshot("box_categories_groups.png");

    await openVariant(
        page,
        "plotly_box",
        [
            { name: "Depth", y: "5", category: "1", group: "2" },
            { name: "Score", y: "6", category: "1", group: "2" },
        ],
        4,
    );
    await expect.soft(page).toHaveScreenshot("box_tracks_groups.png");
});

test("box plot aligns a split track and a grouped track separately", async ({ page }) => {
    await openVariant(
        page,
        "plotly_box",
        [
            { name: "Depth", y: "5", category: "1" },
            { name: "Score", y: "6", group: "2" },
        ],
        3,
    );
    const boxes = await page.evaluate(() =>
        document.querySelector(".js-plotly-plot").calcdata.map(([box]) => ({ offset: box.t.bPos, width: box.t.bdPos })),
    );
    expect(boxes[0].offset).toBe(0);
    expect(boxes[1].offset).toBeCloseTo(-boxes[2].offset);
    expect(boxes[1].width).toBeCloseTo(boxes[0].width / 2);
    expect(boxes[2].width).toBeCloseTo(boxes[0].width / 2);
    await expect.soft(page).toHaveScreenshot("box_mixed_tracks.png");
});

test("scatter plot colored by groups in panels", async ({ page }) => {
    await openVariant(
        page,
        "plotly_groups",
        [
            { name: "Treatment", group: "2", x: "5", y: "6" },
            { name: "Site", group: "1", x: "5", y: "6" },
        ],
        5,
    );
    await expect.soft(page).toHaveScreenshot("groups_panels.png");
});

test("histogram of two tracks", async ({ page }) => {
    await openVariant(
        page,
        "plotly_histogram",
        [
            { name: "Depth", x: "5" },
            { name: "Score", x: "6" },
        ],
        2,
    );
    await expect.soft(page).toHaveScreenshot("histogram_tracks.png");
});

test("pie charts summing values per label", async ({ page }) => {
    await openVariant(
        page,
        "plotly_pie",
        [
            { name: "Depth by site", labels: "1", values: "5" },
            { name: "Depth by treatment", labels: "2", values: "5" },
        ],
        2,
    );
    await expect.soft(page).toHaveScreenshot("pie_labels.png");
});

for (const dataLineOffset of [0, 1]) {
    test(`skips ${dataLineOffset} line(s) hidden by data_line_offset`, async ({ page }) => {
        await page.route("**/api/datasets/__test__/display?offset=0&ck_size=1", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify(chunk(dataLineOffset)),
            });
        });
        await page.goto("/");
        await page.waitForFunction(() => document.querySelector(".js-plotly-plot")?.data?.length > 0);
        const y = await page.evaluate(() => document.querySelector(".js-plotly-plot").data[0].y);
        const expected = DATASET_COLUMNS_MATRIX.data.slice(dataLineOffset).map((row) => row[1]);
        expect(y).toEqual(expected);
    });
}

test("overlays the error message", async ({ page }) => {
    await page.route("**/api/datasets/__test__?**", (route) =>
        route.fulfill({ status: 500, json: { err_msg: "No data." } }),
    );
    await page.goto("/");
    const message = page.getByText(/^Failed to render:/);
    await expect(message).toBeVisible();
    await expect(message).toHaveCSS("position", "absolute");
    await expect.soft(page).toHaveScreenshot("message.png");
    await page.locator('[data-description="sidebutton expand"]').click();
    await page.mouse.move(0, 0);
    await expect.soft(page).toHaveScreenshot("message_panel.png");
});
