import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

/* Each entry exercises a specific Galaxy metadata shape:
 *  - tsv_with_header:            column_names = first row, which stays a row (the GTEx fixture)
 *  - csv_with_header:            same, comma delimiter
 *  - csv_with_quotes:            commas embedded in quoted cells, split server-side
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
        quoted: true,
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

function splitLine(line, fixture) {
    if (!fixture.quoted) {
        return line.split(fixture.delimiter);
    }
    const cells = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') {
                cur += '"';
                i++;
            } else if (ch === '"') inQuotes = false;
            else cur += ch;
        } else if (ch === '"' && cur === "") {
            inQuotes = true;
        } else if (ch === fixture.delimiter) {
            cells.push(cur);
            cur = "";
        } else {
            cur += ch;
        }
    }
    cells.push(cur);
    return cells;
}

function mockGalaxy(fixture, url) {
    const content = readFileSync(join(__dirname, "test-data", fixture.file), "utf8");
    const lines = content.replace(/\n$/, "").split("\n");
    const columns = fixture.columns ?? splitLine(lines[0], fixture).length;
    const isComment = (line) => !line || line.startsWith("#");
    const columnNames = fixture.hasHeader ? splitLine(lines[0], fixture) : (fixture.columnNames ?? []);
    if (url.pathname.endsWith("/display")) {
        return {
            ck_data: `${lines[0]}\n`,
            offset: lines[0].length + 1,
            data_line_offset: fixture.dataLineOffset ?? 0,
            column_names: Array.from({ length: columns }, (_, i) => columnNames[i] ?? null),
        };
    }
    if (url.searchParams.has("data_type")) {
        const offset = parseInt(url.searchParams.get("offset") || "0", 10);
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        const keepComments = url.searchParams.get("comment_char") === "";
        const rows = lines
            .filter((line) => line && (keepComments || !line.startsWith("#")))
            .slice(offset, offset + limit)
            .map((line) => {
                const cells = splitLine(line, fixture);
                return Array.from({ length: columns }, (_, i) => cells[i] ?? null);
            });
        return { data: rows };
    }
    return {
        metadata_columns: columns,
        metadata_column_types: Array(columns).fill("str"),
        metadata_column_names: columnNames,
        metadata_data_lines: fixture.hasHeader ? lines.length - 1 : lines.filter((l) => !isComment(l)).length,
        metadata_comment_lines: fixture.hasHeader ? 1 : lines.filter(isComment).length,
        metadata_delimiter: fixture.delimiter,
    };
}

test("basic", async ({ page }) => {
    await page.route("**/api/datasets/**", async (route) => {
        const url = new URL(route.request().url());
        const match = url.pathname.match(/\/api\/datasets\/([^/]+)(\/display)?$/);
        const fixture = match ? TESTS[match[1]] : null;
        if (!fixture) {
            return route.continue();
        }
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(mockGalaxy(fixture, url)),
        });
    });
    for (const name of Object.keys(TESTS)) {
        await page.goto(`/?dataset_id=${name}`);
        await page.waitForSelector("#table .tabulator-row");
        await expect(page).toHaveScreenshot(`${name}.png`, { threshold: 0 });
    }
});
