import { test, expect } from "@playwright/test";
import { embedVisualization, galaxyMessages } from "../../playwright.shared.mjs";
import DATASET_COLUMNS from "./test-data/api.datasets.columns.json" with { type: "json" };

const TRACKS = [{ key: "Data label", x: "0", y: "1", z: "2" }];

function url(settings = {}) {
    const params = new URLSearchParams({ tracks: JSON.stringify(TRACKS), settings: JSON.stringify(settings) });
    return `/?${params}`;
}

function watchConsole(page) {
    const logs = { errors: [], pageErrors: [] };
    page.on("console", (message) => {
        if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
            logs.errors.push(message.text());
        }
    });
    page.on("pageerror", (error) => logs.pageErrors.push(error.message));
    return logs;
}

async function rendered(root) {
    await expect(root.locator(".heatmap-box-item")).toHaveCount(DATASET_COLUMNS.data.length);
}

test("renders the heatmap with a styled Cluster Data button", async ({ page }) => {
    const logs = watchConsole(page);
    await page.goto(url());
    await rendered(page);
    const button = page.getByRole("button", { name: "Cluster Data" });
    await expect(button).toBeVisible();
    const style = await button.evaluate((element) => {
        const computed = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return {
            borderRadius: parseFloat(computed.borderRadius),
            height: box.height,
            left: box.left,
            paddingLeft: parseFloat(computed.paddingLeft),
            top: box.top,
        };
    });
    expect(style.left).toBeGreaterThan(0);
    expect(style.top).toBeGreaterThan(0);
    expect(style.borderRadius).toBeGreaterThan(0);
    expect(style.height).toBeGreaterThanOrEqual(28);
    expect(style.paddingLeft).toBeGreaterThan(0);
    await expect.soft(page).toHaveScreenshot("heatmap.png");
    expect(logs).toEqual({ errors: [], pageErrors: [] });
});

test("submits a clustering job and saves its output dataset", async ({ page }) => {
    const requests = [];
    await page.route("**/api/tools", async (route) => {
        requests.push(route.request().postDataJSON());
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: '{"outputs":[{"id":"__clustered__"}]}',
        });
    });
    await page.route("**/api/visualizations", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: '{"id":"__visualization__"}' }),
    );
    await page.goto("/");
    const frame = await embedVisualization(page, { src: url() });
    await rendered(frame);
    await frame.getByRole("button", { name: "Cluster Data" }).click();
    await expect
        .poll(() => galaxyMessages(page).then((m) => m.at(-1)?.visualization_config?.settings?.job_dataset_id))
        .toBe("__clustered__");
    expect(requests).toHaveLength(1);
    expect(requests[0].inputs).toEqual({
        columns: "x_0:1, y_0:2, z_0:3",
        input: { id: "__test__", src: "hda" },
        module: "heatmap",
    });
});

test("reports a failed job submission", async ({ page }) => {
    const logs = watchConsole(page);
    await page.route("**/api/tools", (route) =>
        route.fulfill({ status: 400, contentType: "application/json", body: '{"err_msg":"Tool not found."}' }),
    );
    await page.goto(url());
    await rendered(page);
    const heatmap = page.locator(".heatmap-box-item").first();
    const position = await heatmap.boundingBox();
    await page.getByRole("button", { name: "Cluster Data" }).click();
    const message = page.getByText("Job submission failed. Please check the Galaxy history for more details.");
    await expect(message).toBeVisible();
    expect(await heatmap.boundingBox()).toEqual(position);
    await page.mouse.move(0, 0);
    await expect.soft(page).toHaveScreenshot("message.png", { threshold: 0 });
    await page.locator(".n-alert .n-base-close").click();
    await expect(message).toBeHidden();
    await expect(page.getByRole("button", { name: "Cluster Data" })).toBeVisible();
    expect(logs.pageErrors).toEqual([]);
    expect(logs.errors).toHaveLength(1);
    expect(logs.errors[0]).toMatch(/^\[heatmap\] Failed to submit the clustering job\./);
});

test("renders a clustered dataset", async ({ page }) => {
    const logs = watchConsole(page);
    const columns = [];
    page.on("request", (request) => request.url().includes("provider=dataset-column") && columns.push(request.url()));
    await page.goto(url({ job_dataset_id: "__clustered__" }));
    await rendered(page);
    expect(columns).toHaveLength(1);
    expect(columns[0]).toContain("/api/datasets/__clustered__?");
    await expect(page.getByRole("button", { name: "Cluster Data" })).toBeVisible();
    expect(logs).toEqual({ errors: [], pageErrors: [] });
});

test("reports a clustered dataset in error state", async ({ page }) => {
    const logs = watchConsole(page);
    await page.goto(url({ job_dataset_id: "__failed__" }));
    await expect(page.getByText("Job request failed. Please check the Galaxy history for more details.")).toBeVisible();
    expect(logs.pageErrors).toEqual([]);
    expect(logs.errors).toHaveLength(1);
    expect(logs.errors[0]).toMatch(/^\[heatmap\] Clustered dataset is not available\./);
});
