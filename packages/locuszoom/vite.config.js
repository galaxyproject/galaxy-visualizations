import { defineConfig } from "vite";

import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";

import { viteConfigCharts } from "./vite.config.charts.ts";

export default defineConfig({
    ...viteConfigCharts,
    plugins: [vue(), tailwindcss()],
    optimizeDeps: {
        include: [
            "vue",
            "galaxy-charts",
            "galaxy-charts-xml-parser",
            "locuszoom/esm",
            "locuszoom/esm/ext/lz-tabix-source",
            "locuszoom/esm/ext/lz-parsers",
        ],
    },
    test: {
        environment: "happy-dom",
        globals: true,
        include: ["src/**/*.test.{js,ts,jsx,tsx}"],
    },
});
