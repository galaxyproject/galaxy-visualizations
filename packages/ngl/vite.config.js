import { defineConfig } from "vite";

import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

import { viteConfigCharts } from "./vite.config.charts.ts";
import { fixtures } from "../../vite.fixtures.mjs";

export default defineConfig({
    ...viteConfigCharts,
    plugins: [vue(), tailwindcss(), fixtures()],
    test: {
        globals: true,
        environment: "happy-dom",
        include: ["src/**/*.test.{js,ts}"],
    },
});
