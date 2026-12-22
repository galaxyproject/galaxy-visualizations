import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readJson(base, file) {
    return JSON.parse(readFileSync(resolve(base, file), "utf8"));
}

// Serves a dataset-column request with `indeces` from the fixture of the same request without them, as Galaxy
// does: invalid indices select all columns, and an index outside a row gives null.
function selectColumns(base, files, url) {
    const [path, query = ""] = url.split("?");
    const params = new URLSearchParams(query);
    const indeces = params.get("indeces");
    params.delete("indeces");
    const file = params.get("provider") === "dataset-column" && indeces !== null && files[`${path}?${params}`];
    let content;
    if (file) {
        content = readJson(base, file);
        const columns = indeces.split(",");
        if (columns.every((column) => /^\s*[+-]?\d+\s*$/.test(column))) {
            content.data = content.data.map((row) => columns.map((column) => row.at(Number(column)) ?? null));
        }
    }
    return content;
}

export function fixtures(dir = "test-data") {
    return {
        name: "fixtures",
        apply: "serve",
        configureServer(server) {
            const base = resolve(server.config.root, dir);
            const files = readJson(base, "fixtures.json");
            server.middlewares.use((req, res, next) => {
                const file = req.method === "GET" && files[req.url];
                const selected = req.method === "GET" && !file && selectColumns(base, files, req.url);
                if (file) {
                    res.setHeader(
                        "Content-Type",
                        file.endsWith(".json") ? "application/json" : "application/octet-stream",
                    );
                    res.end(readFileSync(resolve(base, file)));
                } else if (selected) {
                    res.setHeader("Content-Type", "application/json");
                    res.end(JSON.stringify(selected));
                } else {
                    next();
                }
            });
        },
    };
}
