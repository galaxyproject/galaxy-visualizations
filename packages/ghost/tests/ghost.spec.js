import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

const SUMMARY = readFileSync(new URL("../test-data/1.qzv", import.meta.url));
const CHECKS = readFileSync(new URL("../test-data/2.qzv", import.meta.url));
const CHECK_IDS = [
    "static",
    "stylesheet",
    "image",
    "fetch",
    "xhr",
    "script",
    "attribute",
    "markup",
    "tab",
    "isolation",
];

async function serveDataset(page, { body = SUMMARY, status = 200 } = {}) {
    const requests = [];
    await page.route("**/galaxy/api/**", (route) => {
        const url = new URL(route.request().url());
        requests.push(url.pathname);
        if (url.pathname.endsWith("/display")) {
            route.fulfill({ status, body, contentType: "application/zip" });
        } else {
            route.continue();
        }
    });
    return requests;
}

async function openViewer(page, { config = { dataset_id: "dataset-id" } } = {}) {
    await page.goto("/");
    await page.evaluate(
        ({ config }) => {
            document.body.replaceChildren();
            document.body.style.cssText = "margin:0;height:100vh";
            const frame = document.createElement("iframe");
            frame.id = "galaxy_visualization";
            frame.style.cssText = "width:100%;height:100%;border:0";
            document.body.appendChild(frame);
            const app = frame.contentDocument.createElement("div");
            app.id = "app";
            app.dataset.incoming = JSON.stringify({
                root: `${window.location.origin}/galaxy/`,
                visualization_config: config,
            });
            frame.contentDocument.body.appendChild(app);
            const link = frame.contentDocument.createElement("link");
            link.rel = "stylesheet";
            link.href = `${window.location.origin}/static/index.css`;
            frame.contentDocument.head.appendChild(link);
            const script = frame.contentDocument.createElement("script");
            script.type = "module";
            script.src = `${window.location.origin}/static/index.js`;
            frame.contentDocument.body.appendChild(script);
        },
        { config },
    );
    return page.frameLocator("#galaxy_visualization");
}

function archivePage(viewer) {
    return viewer.frameLocator("iframe").frameLocator("iframe");
}

function trackErrors(page) {
    const errors = [];
    const record = (message) => {
        if (!message.includes("/api/users/current")) {
            errors.push(message);
        }
    };
    page.on("pageerror", (error) => record(error.message));
    page.on("requestfailed", (request) => record(`${request.url()} ${request.failure()?.errorText}`));
    return errors;
}

test("renders the QIIME 2 summary and switches its tabs", async ({ page }) => {
    const errors = trackErrors(page);
    await serveDataset(page);
    const summary = archivePage(await openViewer(page));
    const tab = summary.frameLocator("#tab-frame");
    await expect(tab.getByText("Demultiplexed sequence counts summary")).toBeVisible();
    await expect(tab.locator("a[href='per-sample-fastq-counts.tsv']")).toBeVisible();
    await summary.locator("#quality-plot a").click();
    await expect(tab.locator("#forwardContainer svg")).toBeVisible();
    await expect(tab.locator("#reverseContainer svg")).toBeVisible();
    expect(errors).toEqual([]);
});

test("loads archive resources the way QIIME 2 visualizations request them", async ({ page }) => {
    const errors = trackErrors(page);
    await serveDataset(page, { body: CHECKS });
    const checks = archivePage(await openViewer(page));
    await checks.locator("#switch").click();
    for (const id of CHECK_IDS) {
        await expect(checks.locator(`#${id}`)).toHaveText("ok");
    }
    await checks.locator("#section-link").click();
    await expect(checks.locator("h1")).toHaveText("Ghost checks");
    const download = page.waitForEvent("download");
    await checks.locator("#download").click();
    expect((await download).suggestedFilename()).toBe("values.json");
    expect(errors).toEqual([]);
});

test("keeps the archive away from Galaxy", async ({ page }) => {
    const requests = await serveDataset(page, { body: CHECKS });
    const viewer = await openViewer(page);
    await expect(archivePage(viewer).locator("#isolation")).toHaveText("ok");
    const sandbox = await viewer.locator("iframe").getAttribute("sandbox");
    expect(sandbox.split(" ")).not.toContain("allow-same-origin");
    expect(requests[0]).toBe("/galaxy/api/datasets/dataset-id/display");
});

for (const [label, fixture, message] of [
    ["a failed request", { status: 403 }, "Failed to load dataset (403)."],
    [
        "a dataset that is not a ZIP archive",
        { body: Buffer.from("not an archive") },
        "The dataset is not a ZIP archive.",
    ],
]) {
    test(`reports ${label}`, async ({ page }) => {
        await serveDataset(page, fixture);
        const viewer = await openViewer(page);
        await expect(viewer.locator("#message")).toHaveText(`Loading Error: ${message}`);
    });
}

test("loads the test dataset in development", async ({ page }) => {
    await page.route("https://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.qzv", (route) =>
        route.fulfill({ body: SUMMARY, contentType: "application/zip" }),
    );
    await page.goto("/");
    const tab = page.frameLocator("#app > iframe").frameLocator("iframe").frameLocator("#tab-frame");
    await expect(tab.getByText("Demultiplexed sequence counts summary")).toBeVisible();
});
