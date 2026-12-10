import { test, expect } from "@playwright/test";
import DATASET_COLUMNS_MATRIX from "./test-data/api.datasets.columns.matrix.json" with { type: "json" };
import DATASET_COLUMNS_NUMBER from "./test-data/api.datasets.columns.number.json" with { type: "json" };
import DATASET_COLUMNS_TEXT_NUMBER from "./test-data/api.datasets.columns.text.number.json" with { type: "json" };
import DATASET_DETAILS from "./test-data/api.datasets.details.json" with { type: "json" };

const maxDiffPixelRatio = 0.06;

function chunk(dataLineOffset) {
    return { ck_data: "", offset: 0, data_line_offset: dataLineOffset, column_names: null };
}

test("basic", async ({ page }) => {
    // mock api
    await page.route("**/api/datasets/__test__", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_DETAILS),
        });
    });

    await page.route("**/api/datasets/__test__?data_type=raw_data&provider=dataset-column", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_COLUMNS_MATRIX),
        });
    });

    await page.route(
        "**/api/datasets/__test__?data_type=raw_data&provider=dataset-column&indeces=0%2C1",
        async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify(DATASET_COLUMNS_TEXT_NUMBER),
            });
        },
    );

    await page.route("**/api/datasets/__test__?data_type=raw_data&provider=dataset-column&indeces=1", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_COLUMNS_NUMBER),
        });
    });

    await page.route("**/api/datasets/__test__?data_type=raw_data&provider=dataset-column&indeces=2", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_COLUMNS_NUMBER),
        });
    });

    await page.route("**/api/datasets/__test__/display?offset=0&ck_size=1", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(chunk(0)),
        });
    });

    // start
    await page.goto("/");
    await expect(page).toHaveScreenshot("basic.png", { maxDiffPixelRatio });
    await page.getByRole("button", { name: "Add New Track" }).click();
    await expect(page).toHaveScreenshot("basic_add_track.png", { maxDiffPixelRatio });

    // start box
    await page.goto("/?xml=plotly_box");
    await expect(page).toHaveScreenshot("box.png", { maxDiffPixelRatio });

    // start groups
    await page.goto("/?xml=plotly_groups");
    await expect(page).toHaveScreenshot("groups.png", { maxDiffPixelRatio });

    // start heatmap
    await page.goto("/?xml=plotly_heatmap");
    await expect(page).toHaveScreenshot("heatmap.png", { maxDiffPixelRatio });

    // start histogram
    await page.goto("/?xml=plotly_histogram");
    await expect(page).toHaveScreenshot("histogram.png", { maxDiffPixelRatio });

    // start pie
    await page.goto("/?xml=plotly_pie");
    await expect(page).toHaveScreenshot("pie.png", { maxDiffPixelRatio });
    await page.getByRole("button", { name: "Add New Track" }).click();
    await expect(page).toHaveScreenshot("pie_add_track.png", { maxDiffPixelRatio });

    // start surface
    await page.goto("/?xml=plotly_surface");
    await expect(page).toHaveScreenshot("surface.png", { maxDiffPixelRatio });

    // start volcano
    await page.goto("/?xml=plotly_volcano");
    await expect(page).toHaveScreenshot("volcano.png", { maxDiffPixelRatio });
});

for (const dataLineOffset of [0, 1]) {
    test(`skips ${dataLineOffset} line(s) hidden by data_line_offset`, async ({ page }) => {
        await page.route("**/api/datasets/__test__", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify(DATASET_DETAILS),
            });
        });
        await page.route(
            "**/api/datasets/__test__?data_type=raw_data&provider=dataset-column&indeces=*",
            async (route) => {
                await route.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify(DATASET_COLUMNS_NUMBER),
                });
            },
        );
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
        const expected = DATASET_COLUMNS_NUMBER.data.slice(dataLineOffset).map((row) => row[0]);
        expect(y).toEqual(expected);
    });
}
