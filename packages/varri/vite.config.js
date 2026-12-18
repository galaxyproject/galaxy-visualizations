import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

import { viteConfigCharts } from "./vite.config.charts.js";

const upstream = "node_modules/varri-js";
const vendor = "vendor/varri-js";

// Serve the whole upstream package in dev and in the build, except the
// standalone library bundles (dist/) and video assets (doc/demos/).
const staticCopyPlugin = viteStaticCopy({
  targets: [
    {
      src: [`${upstream}/*`, `!${upstream}/dist`, `!${upstream}/doc`],
      dest: vendor,
    },
    {
      src: [`${upstream}/doc/*`, `!${upstream}/doc/demos`],
      dest: `${vendor}/doc`,
    },
    // Override only the optional video enhancement so neither the viewer nor
    // its help page requests a manifest or external media.
    {
      src: `${upstream}/src/ui/help-videos.js`,
      dest: `${vendor}/src/ui`,
      transform: () => "export const enhanceHelpVideos = () => () => {};\n",
    },
    {
      src: `${upstream}/src/ui/styles/help-videos.css`,
      dest: `${vendor}/src/ui/styles`,
      transform: (css) => `${css}\n[data-help-video], .checkbox-row:has(> #showHelpVideoOnHover) { display: none; }\n`,
    },
  ],
});

export default defineConfig({
  ...viteConfigCharts,
  plugins: [staticCopyPlugin],
});
