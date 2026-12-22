import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fixtures } from "../../../vite.fixtures.mjs";

const COLUMNS = "/api/datasets/x?data_type=raw_data&provider=dataset-column";

let handler;

function request(url, method = "GET") {
    const next = vi.fn();
    const res = { setHeader: vi.fn(), end: vi.fn() };
    handler({ method, url }, res, next);
    const body = res.end.mock.calls[0]?.[0];
    return { next, body: body === undefined ? undefined : JSON.parse(String(body)) };
}

beforeAll(() => {
    const root = mkdtempSync(join(tmpdir(), "fixtures-"));
    mkdirSync(join(root, "test-data"));
    const write = (name, content) => writeFileSync(join(root, "test-data", name), JSON.stringify(content));
    write("fixtures.json", {
        [COLUMNS]: "columns.json",
        [`${COLUMNS}&indeces=1`]: "exact.json",
        "/api/datasets/x?data_type=raw_data&provider=other": "columns.json",
    });
    write("columns.json", {
        data: [
            ["a", 1, true],
            ["b", 2, false],
        ],
        message: null,
    });
    write("exact.json", { data: [["exact"]] });
    fixtures().configureServer({ config: { root }, middlewares: { use: (fn) => (handler = fn) } });
});

describe("fixtures", () => {
    it("serves an exact match before selecting columns", () => {
        expect(request(`${COLUMNS}&indeces=1`).body).toEqual({ data: [["exact"]] });
    });

    it("selects columns in the requested order and keeps the other fields", () => {
        expect(request(`${COLUMNS}&indeces=2%2C0`).body).toEqual({
            data: [
                [true, "a"],
                [false, "b"],
            ],
            message: null,
        });
    });

    it("repeats columns, counts negative indices from the end and gives null outside a row", () => {
        expect(request(`${COLUMNS}&indeces=0%2C0%2C-1%2C3%2C-4`).body.data).toEqual([
            ["a", "a", true, null, null],
            ["b", "b", false, null, null],
        ]);
    });

    it.each(["", "a", "1.5", "0%2C"])("selects all columns for the invalid indices '%s'", (indeces) => {
        expect(request(`${COLUMNS}&indeces=${indeces}`).body.data).toEqual([
            ["a", 1, true],
            ["b", 2, false],
        ]);
    });

    it("falls through for other providers, unknown datasets and other methods", () => {
        expect(request("/api/datasets/x?data_type=raw_data&provider=other&indeces=0").next).toHaveBeenCalledOnce();
        expect(
            request("/api/datasets/y?data_type=raw_data&provider=dataset-column&indeces=0").next,
        ).toHaveBeenCalledOnce();
        expect(request(`${COLUMNS}&indeces=0`, "POST").next).toHaveBeenCalledOnce();
    });
});
