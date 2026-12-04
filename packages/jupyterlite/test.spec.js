import { readFileSync } from "fs";

import { test, expect } from "@playwright/test";

import { embedVisualization, galaxyMessages } from "../../playwright.shared.mjs";

const DATASET_0 = {
    id: "dataset_0",
    extension: "txt",
    hid: 99,
    history_content_type: "dataset",
    history_id: "history_id",
    name: "notebook",
};
const DATASET_1 = {
    id: "dataset_1",
    extension: "binary",
    hid: 98,
    history_content_type: "dataset",
    history_id: "history_id",
    name: "sample",
};

const DATASET_HASH = "f1b9ff97-c70c-4889-a0d0-40896db528eb";

const LANDING = "/lab/index.html?root=/root/&dataset_id=dataset_0&history_id=history_id";

async function checkOutputArea(page, index, contains) {
    const outputs = page.locator(".jp-OutputArea-output");
    await outputs.nth(index).waitFor();
    await expect(outputs.nth(index)).toContainText(contains);
}

async function executeNext(page, lines) {
    await page.click(".jp-Cell:last-child .jp-InputArea-editor");
    await page.keyboard.type(lines.join("\n"));
    await page.keyboard.press("Shift+Enter");
}

async function selectKernel(page) {
    await page.waitForSelector(".jp-Dialog");
    await page.click('.jp-Dialog button:has-text("Select")');
    await page.waitForSelector(".jp-NotebookPanel");
    await page.click(".jp-InputArea-editor");
}

async function mockGalaxy(page, testTitle = "Hello World!") {
    await page.route("**/root/api/datasets/dataset_0/display", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                metadata: {
                    kernelspec: {
                        name: "",
                        display_name: "",
                    },
                    language_info: {
                        name: "",
                    },
                },
                nbformat_minor: 5,
                nbformat: 4,
                cells: [
                    {
                        id: DATASET_HASH,
                        cell_type: "code",
                        source: `print("${testTitle}")`,
                        metadata: {
                            trusted: true,
                        },
                        outputs: [],
                        execution_count: null,
                    },
                ],
            }),
        });
    });

    await page.route("**/root/api/datasets/dataset_1/display", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: "content_1",
        });
    });

    await page.route("**/root/api/datasets/dataset_0", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(DATASET_0),
        });
    });

    await page.route("**/root/history/current_history_json", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ id: "history_id" }),
        });
    });

    await page.route("**/root/api/histories/history_id/contents", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([DATASET_0, DATASET_1]),
        });
    });

    await page.route("**/root/api/histories/history_id/contents?v=dev&q=hid-eq&qv=99", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([DATASET_0]),
        });
    });

    await page.route("**/root/api/histories/history_id/contents?v=dev&q=hid-eq&qv=98", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([DATASET_1]),
        });
    });

    await page.route("**/root/api/histories/history_id/contents?v=dev&q=tag-eq&qv=test", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([DATASET_1]),
        });
    });

    await page.route("**/root/api/tools/fetch", async (route) => {
        await route.fulfill({ status: 200, body: JSON.stringify({ status: "ok" }) });
    });
}

async function startService(page, testTitle = "Hello World!") {
    await mockGalaxy(page, testTitle);

    // goto landing page
    await page.goto(LANDING);

    // select kernel
    await selectKernel(page);

    // accept and execute first cell
    await page.keyboard.press("Shift+Enter");
    await checkOutputArea(page, 0, testTitle);
}

test("test seaborn", async ({ page }, testInfo) => {
    await startService(page, testInfo.title);
    const seabornCode = [
        "import numpy as np",
        "import pandas as pd",
        "import matplotlib.pyplot as plt",
        "import seaborn as sns",
        "x = np.linspace(0, 10, 100)",
        "y = np.sin(x)",
        'df = pd.DataFrame({"x": x, "y": y})',
        "sns.lineplot(data=df, x='x', y='y')",
        "plt.show()",
    ].join("\n");
    await page.click(".jp-Cell:last-child .jp-InputArea-editor");
    await page.keyboard.type(seabornCode);
    await page.keyboard.press("Shift+Enter");
    await page.waitForSelector(".jp-RenderedImage", { timeout: 20000 });
    const imageCount = await page.locator(".jp-RenderedImage").count();
    expect(imageCount).toBeGreaterThan(0);
});

test("test plotly", async ({ page }, testInfo) => {
    await startService(page, testInfo.title);
    const plotlyCode = [
        "import plotly.express as px",
        "import numpy as np",
        "import pandas as pd",
        "x = np.linspace(0, 10, 100)",
        "y = np.sin(x)",
        'df = pd.DataFrame({"x": x, "y": y})',
        'fig = px.line(df, x="x", y="y", title="Sine Wave")',
        "fig.show()",
    ].join("\n");
    await page.click(".jp-Cell:last-child .jp-InputArea-editor");
    await page.keyboard.type(plotlyCode);
    await page.keyboard.press("Shift+Enter");
    await page.waitForSelector(".js-plotly-plot", { timeout: 20000 });
    const plotCount = await page.locator(".js-plotly-plot").count();
    expect(plotCount).toBeGreaterThan(0);
});

test("get and put datasets", async ({ page }, testInfo) => {
    await startService(page, testInfo.title);
    await executeNext(page, [
        "import gxy, os",
        "await gxy.get(99)",
        "with open('99.txt.dataset_0.txt') as f:",
        "print(f.read())",
    ]);
    await checkOutputArea(page, 1, DATASET_HASH);
    await executeNext(page, ["import gxy", "print(await gxy.put('99.txt.dataset_0.txt'))"]);
    await checkOutputArea(page, 2, "ok");
});

test("create and run notebook", async ({ page }) => {
    // start
    await startService(page);

    // test gxy environment
    await executeNext(page, ["import gxy", "print(gxy.get_environment())"]);
    await checkOutputArea(page, 1, "{'root': '/root/', 'dataset_id': 'dataset_0', 'history_id': 'history_id'}");

    // test gxy.get_history_id
    await executeNext(page, ["import gxy", "print(await gxy.get_history_id())"]);
    await checkOutputArea(page, 2, "history_id");

    // test gxy front-end multiple hid filter
    await executeNext(page, ["import gxy", "print(await gxy.get([99, 98]))"]);
    await checkOutputArea(page, 3, "['99.txt.dataset_0.txt', '98.binary.dataset_1.dat']");

    // test gxy backend hid filter
    await executeNext(page, ["import gxy", "print(await gxy.get(98))"]);
    await checkOutputArea(page, 4, "98.binary.dataset_1.dat");

    // test gxy client regex filter
    await executeNext(page, ["import gxy", "print(await gxy.get('boo', 'regex'))"]);
    await checkOutputArea(page, 5, "99.txt.dataset_0.txt");

    // test gxy backend tag filter
    await executeNext(page, ["import gxy", "print(await gxy.get('test', 'tag'))"]);
    await checkOutputArea(page, 6, "98.binary.dataset_1.dat");

    // test gxy client id filter
    await executeNext(page, ["import gxy", "print(await gxy.get('dataset_0', 'id'))"]);
    await checkOutputArea(page, 7, "99.txt.dataset_0.txt");
});

test("strip authorization header for galaxy api requests", async ({ page }, testInfo) => {
    const galaxyApiCalls = [];
    let otherApiHeaders = null;

    // Intercept Galaxy API requests and capture headers
    await page.route("**/root/api/plugins/jupyterlite/**", async (route) => {
        galaxyApiCalls.push(route.request().headers());
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true }),
        });
    });

    // Intercept other API requests to verify headers are preserved
    await page.route("**/root/api/other/**", async (route) => {
        otherApiHeaders = route.request().headers();
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true }),
        });
    });

    await startService(page, testInfo.title);

    // Test 1: String URL with init headers (should be stripped)
    await page.evaluate(async () => {
        await fetch("/root/api/plugins/jupyterlite/test", {
            headers: { Authorization: "Bearer secret-token" },
        });
    });
    expect(galaxyApiCalls[0]).toBeDefined();
    expect(galaxyApiCalls[0]["authorization"]).toBeUndefined();

    // Test 2: Absolute URL (should be stripped)
    await page.evaluate(async () => {
        await fetch("/root/api/plugins/jupyterlite/test", {
            headers: { Authorization: "Bearer secret-token" },
        });
    });
    expect(galaxyApiCalls[1]).toBeDefined();
    expect(galaxyApiCalls[1]["authorization"]).toBeUndefined();

    // Test 3: Request object with built-in headers (should be stripped)
    await page.evaluate(async () => {
        const request = new Request("/root/api/plugins/jupyterlite/test", {
            headers: { Authorization: "Bearer secret-token" },
        });
        await fetch(request);
    });
    expect(galaxyApiCalls[2]).toBeDefined();
    expect(galaxyApiCalls[2]["authorization"]).toBeUndefined();

    // Test 4: URL object (should be stripped)
    await page.evaluate(async () => {
        const url = new URL("/root/api/plugins/jupyterlite/test", location.origin);
        await fetch(url, {
            headers: { Authorization: "Bearer secret-token" },
        });
    });
    expect(galaxyApiCalls[3]).toBeDefined();
    expect(galaxyApiCalls[3]["authorization"]).toBeUndefined();

    // Test 5: Non-Galaxy API (should preserve headers)
    await page.evaluate(async () => {
        await fetch("/root/api/other/test", {
            headers: { Authorization: "Bearer secret-token" },
        });
    });
    expect(otherApiHeaders).not.toBeNull();
    expect(otherApiHeaders["authorization"]).toBe("Bearer secret-token");
});

test("save notebook to galaxy", async ({ page }, testInfo) => {
    let savedPayload = null;

    await startService(page, testInfo.title);

    // Override the route set by startService to capture the payload
    await page.unroute("**/root/api/tools/fetch");
    await page.route("**/root/api/tools/fetch", async (route) => {
        const request = route.request();
        savedPayload = JSON.parse(request.postData() || "{}");
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ status: "ok" }),
        });
    });

    // Add some content to the notebook
    await executeNext(page, ["print('test save')"]);
    await checkOutputArea(page, 1, "test save");

    // Click on the notebook to ensure it's focused
    await page.click(".jp-NotebookPanel");

    // Trigger save via menu (more reliable across platforms than keyboard shortcuts)
    await page.click("#jp-MainMenu");
    await page.click("text=File");
    await page.click('[data-command="docmanager:save"]');

    // Wait for and interact with the save dialog
    const dialog = page.locator(".jp-Dialog");
    await dialog.waitFor({ timeout: 5000 });

    // Enter a name and confirm
    const input = dialog.locator("input");
    await input.fill("my-saved-notebook");
    await dialog.locator('button:has-text("OK")').click();

    // Wait for the API call to complete
    await page.waitForTimeout(1000);

    // Verify the save payload
    expect(savedPayload).not.toBeNull();
    expect(savedPayload.history_id).toBe("history_id");
    expect(savedPayload.targets).toBeDefined();
    expect(savedPayload.targets[0].elements[0].name).toBe("my-saved-notebook");
    expect(savedPayload.targets[0].elements[0].ext).toBe("ipynb");
});

test("save failure is reported to the user", async ({ page }, testInfo) => {
    await startService(page, testInfo.title);

    // The upload endpoint rejects; the dialog must say so rather than failing to the console.
    await page.unroute("**/root/api/tools/fetch");
    await page.route("**/root/api/tools/fetch", async (route) => {
        await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    });

    await page.click(".jp-NotebookPanel");
    await page.click("#jp-MainMenu");
    await page.click("text=File");
    await page.click('[data-command="docmanager:save"]');

    const dialog = page.locator(".jp-Dialog");
    await dialog.waitFor({ timeout: 5000 });
    await dialog.locator("input").fill("doomed-notebook");
    await dialog.locator('button:has-text("OK")').click();

    const failure = page.locator(".jp-Dialog", { hasText: "Save to Galaxy failed" });
    await expect(failure).toBeVisible({ timeout: 10000 });
    await expect(failure).toContainText("doomed-notebook");
});

test("unreachable dataset falls back to the default notebook", async ({ page }) => {
    // Every other route stays mocked; only the notebook source is unavailable.
    await page.route("**/root/api/datasets/dataset_0/display", async (route) => {
        await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
    await page.route("**/root/history/current_history_json", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ id: "history_id" }),
        });
    });

    await page.goto(LANDING);

    // A usable notebook opens with the template's cells rather than an empty document.
    // The template names its own kernel, so no kernel picker appears here.
    await page.waitForSelector(".jp-NotebookPanel");
    const cells = page.locator(".jp-Notebook .jp-Cell");
    await expect(cells.first()).toBeVisible({ timeout: 30000 });
    expect(await cells.count()).toBeGreaterThan(0);
});

test("no dataset identifier loads the default notebook", async ({ page }) => {
    await page.route("**/root/history/current_history_json", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ id: "history_id" }),
        });
    });

    await page.goto("/lab/index.html?root=/root/&history_id=history_id");

    await page.waitForSelector(".jp-NotebookPanel");
    const cells = page.locator(".jp-Notebook .jp-Cell");
    await expect(cells.first()).toBeVisible({ timeout: 30000 });
    expect(await cells.count()).toBeGreaterThan(0);
});

test("reports unsaved state to the host window, not to its own", async ({ page }, testInfo) => {
    await mockGalaxy(page, testInfo.title);

    await page.goto("/lab/index.html");
    const frame = await embedVisualization(page, { src: LANDING });
    await frame.locator(".jp-Dialog").waitFor({ timeout: 120000 });
    await frame.locator('.jp-Dialog button:has-text("Select")').click();
    await frame.locator(".jp-NotebookPanel").waitFor();

    await frame.locator(".jp-Cell:last-child .jp-InputArea-editor").click();
    await page.keyboard.type("print('dirty')");

    await expect.poll(() => galaxyMessages(page).then((m) => m.length), { timeout: 30000 }).toBeGreaterThan(0);

    const [unsaved] = await galaxyMessages(page);
    expect(unsaved.visualization_saved).toBe(false);
    expect(unsaved.fromEmbeddedFrame).toBe(true);
});

test("reports saved once the notebook reaches the history", async ({ page }, testInfo) => {
    await mockGalaxy(page, testInfo.title);

    await page.goto("/lab/index.html");
    const frame = await embedVisualization(page, { src: LANDING });
    await frame.locator(".jp-Dialog").waitFor({ timeout: 120000 });
    await frame.locator('.jp-Dialog button:has-text("Select")').click();
    await frame.locator(".jp-NotebookPanel").waitFor();

    await frame.locator(".jp-Cell:last-child .jp-InputArea-editor").click();
    await page.keyboard.type("print('save me')");

    await frame.locator(".jp-NotebookPanel").click();
    await page.keyboard.press("ControlOrMeta+s");

    const dialog = frame.locator(".jp-Dialog");
    await dialog.waitFor({ timeout: 10000 });
    await dialog.locator("input").fill("reported-notebook");
    await dialog.locator('button:has-text("OK")').click();

    await expect
        .poll(() => galaxyMessages(page).then((m) => m.some((x) => x.visualization_saved === true)), {
            timeout: 30000,
        })
        .toBe(true);
});

test("sends the prompt and offers the tools jupyterlite.xml registers", async ({ page, baseURL }) => {
    const registered = JSON.parse(readFileSync(new URL("./public/ai_tools.json", import.meta.url), "utf8"));
    const manifest = readFileSync(new URL("./public/jupyterlite.xml", import.meta.url), "utf8");
    const prompt = /<ai_prompt><!\[CDATA\[([\s\S]*?)\]\]><\/ai_prompt>/.exec(manifest)[1];
    const requests = [];
    await page.route(
        (url) => url.pathname === "/root/api/plugins/jupyterlite/chat/completions",
        async (route) => {
            requests.push(route.request().postDataJSON());
            await route.fulfill({ status: 200, contentType: "text/event-stream", body: "data: [DONE]\n\n" });
        },
    );
    await page.route("**/root/history/current_history_json", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ id: "history_id" }),
        });
    });

    await page.goto(`/lab/index.html?root=${baseURL}/root/&history_id=history_id`);
    await page.locator('.lm-TabBar-tab[title^="Chat with AI"]').click();
    const input = page.locator('textarea[placeholder^="Type a chat message"]');
    await input.fill("hello");
    await input.press("Enter");

    await expect.poll(() => requests.length, { timeout: 30000 }).toBeGreaterThan(0);
    expect(requests[0].messages[0]).toEqual({ role: "system", content: prompt.trim() });
    expect(requests[0].tools).toEqual(registered);
});
