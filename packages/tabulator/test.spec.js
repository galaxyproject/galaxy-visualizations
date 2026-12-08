import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

const LIMIT = 50;

/* Each entry exercises a specific Galaxy metadata shape:
 *  - tsv_with_header:            column_names = first row, which stays a row (the GTEx fixture)
 *  - csv_with_header:            same, comma delimiter
 *  - csv_with_quotes:            Galaxy's provider splits at every comma, quoted or not
 *  - tabular_no_header:          plain tabular, no column_names, columns numbered
 *  - tabular_with_comments:      # lines are rows, as in Galaxy's preview
 *  - tabular_with_column_names:  column_names set by a tool (DESeq2), no header row in the file
 *  - sra_manifest:               data_line_offset = 1 hides the header row */
const TESTS = {
    tsv_with_header: {
        file: "tsv_with_header.tsv",
        delimiter: "\t",
        hasHeader: true,
    },
    csv_with_header: {
        file: "csv_with_header.csv",
        delimiter: ",",
        hasHeader: true,
    },
    csv_with_quotes: {
        file: "csv_with_quotes.csv",
        delimiter: ",",
        hasHeader: true,
    },
    tabular_no_header: {
        file: "tabular_no_header.tabular",
        delimiter: "\t",
    },
    tabular_with_comments: {
        file: "tabular_with_comments.tabular",
        delimiter: "\t",
        columns: 3,
    },
    tabular_with_column_names: {
        file: "tabular_with_column_names.tabular",
        delimiter: "\t",
        columnNames: ["GeneID", "Base mean", "log2(FC)", "lfcSE", "P-value", "P-adj"],
    },
    sra_manifest: {
        file: "sra_manifest.tabular",
        delimiter: "\t",
        hasHeader: true,
        dataLineOffset: 1,
    },
};

function generatedFixture(rows, columns) {
    const lines = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns }, (_, c) => (c === 0 ? `row${r + 1}` : `r${r + 1}c${c + 1}`)).join("\t"),
    );
    return { lines, delimiter: "\t", columns };
}

function jsonResponse(body) {
    return { status: 200, contentType: "application/json", body: JSON.stringify(body) };
}

function mockGalaxy(fixture, url) {
    const lines =
        fixture.lines ??
        readFileSync(join(__dirname, "test-data", fixture.file), "utf8")
            .replace(/\n$/, "")
            .split("\n");
    const columns = fixture.columns ?? lines[0].split(fixture.delimiter).length;
    const columnNames = fixture.hasHeader ? lines[0].split(fixture.delimiter) : (fixture.columnNames ?? []);
    if (url.pathname.endsWith("/display")) {
        if (fixture.chunk) {
            return fixture.chunk;
        }
        return jsonResponse({
            ck_data: `${lines[0]}\n`,
            offset: lines[0].length + 1,
            data_line_offset: fixture.dataLineOffset ?? 0,
            column_names: Array.from({ length: columns }, (_, i) => columnNames[i] ?? null),
        });
    }
    if (url.searchParams.has("data_type")) {
        if (fixture.provider) {
            return fixture.provider;
        }
        const offset = parseInt(url.searchParams.get("offset") || "0", 10);
        const limit = parseInt(url.searchParams.get("limit") || "0", 10);
        const columnTypes = url.searchParams.get("column_types");
        const columnCount =
            parseInt(url.searchParams.get("column_count"), 10) ||
            (columnTypes ? columnTypes.split(",").length : columns);
        const commentChar = url.searchParams.get("comment_char") ?? "#";
        const rows = lines
            .filter((line) => line && !(commentChar && line.startsWith(commentChar)))
            .slice(offset, limit ? offset + limit : undefined)
            .map((line) => {
                const cells = line.split(fixture.delimiter);
                return Array.from({ length: columnCount }, (_, i) => cells[i] ?? null);
            });
        return jsonResponse({ data: rows });
    }
    return jsonResponse({
        metadata_columns: columns,
        metadata_column_types: Array(columns).fill("str"),
        metadata_column_names: columnNames,
        metadata_delimiter: fixture.delimiter,
        ...(fixture.dataLines !== undefined && { metadata_data_lines: fixture.dataLines }),
    });
}

async function routeGalaxy(page, fixtures, requests = []) {
    await page.route("**/api/datasets/**", async (route) => {
        const url = new URL(route.request().url());
        const match = url.pathname.match(/\/api\/datasets\/([^/]+)(\/display)?$/);
        const fixture = match ? fixtures[match[1]] : null;
        if (!fixture) {
            return route.continue();
        }
        requests.push(url);
        await route.fulfill(mockGalaxy(fixture, url));
    });
    return requests;
}

function dataOffsets(requests) {
    return requests
        .filter((url) => url.searchParams.has("data_type"))
        .map((url) => Number(url.searchParams.get("offset")));
}

test("basic", async ({ page }) => {
    await routeGalaxy(page, TESTS);
    for (const name of Object.keys(TESTS)) {
        await page.goto(`/?dataset_id=${name}`);
        await page.waitForSelector("#table .tabulator-row");
        await expect(page).toHaveScreenshot(`${name}.png`, { threshold: 0 });
    }
});

for (const { rows, dataLines } of [
    { rows: 20 },
    { rows: LIMIT },
    { rows: 120 },
    { rows: 3 * LIMIT },
    { rows: 120, dataLines: 10 },
]) {
    const label = dataLines === undefined ? "" : ` when metadata reports ${dataLines} data lines`;
    test(`loads all ${rows} rows and stops at the first short page${label}`, async ({ page }) => {
        const requests = await routeGalaxy(page, { paged: { ...generatedFixture(rows, 2), dataLines } });
        await page.goto("/?dataset_id=paged");
        await page.waitForSelector("#table .tabulator-row");
        const holder = page.locator("#table .tabulator-tableholder");
        const scrollToEnd = () => holder.evaluate((element) => (element.scrollTop = element.scrollHeight));
        const expected = Array.from({ length: Math.floor(rows / LIMIT) + 1 }, (_, i) => i * LIMIT);
        await expect
            .poll(async () => {
                await scrollToEnd();
                return dataOffsets(requests);
            })
            .toEqual(expected);
        await scrollToEnd();
        await expect(page.locator("#table .tabulator-row").last()).toContainText(`row${rows}`);
        await page.waitForTimeout(500);
        await scrollToEnd();
        await page.waitForTimeout(500);
        expect(dataOffsets(requests)).toEqual(expected);
    });
}

test("loads a dataset with 1500 columns with the same data request as a narrow one", async ({ page }) => {
    const requests = await routeGalaxy(page, { narrow: generatedFixture(3, 2), wide: generatedFixture(3, 1500) });
    await page.goto("/?dataset_id=narrow");
    await expect(page.locator("#table .tabulator-row")).toHaveCount(3);
    await page.goto("/?dataset_id=wide");
    await expect(page.locator("#table .tabulator-row").first()).toContainText("row1", { timeout: 30_000 });
    await expect(page.locator("#table .tabulator-row")).toHaveCount(3);
    const [narrow, wide] = requests.filter((url) => url.searchParams.has("data_type"));
    expect(wide.searchParams.get("column_count")).toBe("1500");
    for (const url of [narrow, wide]) {
        url.searchParams.delete("column_count");
    }
    expect(wide.search).toBe(narrow.search);
});

for (const [kind, chunk] of [
    ["fails", { status: 500, contentType: "application/json", body: '{"err_msg": "Internal Server Error"}' }],
    ["is not JSON", { status: 200, contentType: "text/html", body: "<html><body>Proxy error</body></html>" }],
]) {
    test(`falls back to metadata when the display chunk request ${kind}`, async ({ page }) => {
        await routeGalaxy(page, { fallback: { ...TESTS.tabular_with_column_names, chunk } });
        await page.goto("/?dataset_id=fallback");
        await expect(page.locator("#table .tabulator-row")).toHaveCount(3);
        await expect(page.locator("#table .tabulator-col-title").first()).toHaveText("1: GeneID");
        await expect(page.locator("#message")).toBeHidden();
    });
}

test("stops loading and shows the original error when a data request fails", async ({ page }) => {
    const provider = { status: 500, contentType: "application/json", body: '{"err_msg": "Internal Server Error"}' };
    const requests = await routeGalaxy(page, { failing: { ...TESTS.tabular_no_header, provider } });
    await page.goto("/?dataset_id=failing");
    await expect(page.locator("#message")).toHaveText(/^Failed to retrieve data\.: Error: HTTP 500 fetching /);
    await page.waitForTimeout(500);
    expect(dataOffsets(requests)).toEqual([0]);
});
