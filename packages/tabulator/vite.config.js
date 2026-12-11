import { defineConfig } from "vite";
import { viteConfigCharts } from "./vite.config.charts.js";
import { fixtures } from "../../vite.fixtures.mjs";

export default defineConfig({
  ...viteConfigCharts,
  plugins: [fixtures()],
  test: {
    environment: "happy-dom",
    globals: true,
    include: ["*.test.{js,ts}"],
  },
});
