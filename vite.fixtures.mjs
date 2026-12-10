import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export function fixtures(dir = "test-data") {
    return {
        name: "fixtures",
        apply: "serve",
        configureServer(server) {
            const base = resolve(server.config.root, dir);
            const files = JSON.parse(readFileSync(resolve(base, "fixtures.json"), "utf8"));
            server.middlewares.use((req, res, next) => {
                const file = req.method === "GET" && files[req.url];
                if (file) {
                    res.setHeader(
                        "Content-Type",
                        file.endsWith(".json") ? "application/json" : "application/octet-stream",
                    );
                    res.end(readFileSync(resolve(base, file)));
                } else {
                    next();
                }
            });
        },
    };
}
