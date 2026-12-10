import { defineConfig } from "vite";
import { viteConfigCharts } from "./vite.config.charts.js";

export default defineConfig({
    ...viteConfigCharts,
    test: {
        globals: true,
        environment: "happy-dom",
        include: ["src/**/*.test.{js,jsx}"],
    },
});
