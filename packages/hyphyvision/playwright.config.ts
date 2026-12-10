import { defineConfig } from "@playwright/test";

import { visualizationConfig } from "../../playwright.shared.mjs";

export default defineConfig(visualizationConfig({
    port: 5197,
    command: (port) => `npm run dev -- --port ${port}`,
}));
