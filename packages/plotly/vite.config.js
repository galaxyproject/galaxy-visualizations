import { defineConfig } from "vite";

import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";

import { viteConfigCharts } from "./vite.config.charts.ts";
import { fixtures } from "../../vite.fixtures.mjs";

export default defineConfig({
    ...viteConfigCharts,
    plugins: [vue(), tailwindcss(), fixtures()],
    test: {
        environment: "happy-dom",
        globals: true,
        include: ["src/**/*.test.{js,ts,jsx,tsx}"],
    },
});
