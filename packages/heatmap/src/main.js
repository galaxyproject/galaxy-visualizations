import { createApp, h } from "vue";
import App from "./App.vue";
import "./style.css";

async function main() {
    if (import.meta.env.DEV) {
        /**
         * Development Environment Setup
         *
         * This section is specifically for configuring the application
         * during development. You can modify the settings below to
         * tailor your development environment, such as simulating data
         * or working with mock services.
         */

        // Dynamically import the XML parser utility, used for parsing visualization configurations
        const { parseXML } = await import("galaxy-charts-xml-parser");

        // Determine page url in dev environment, `window.location` is not available in production
        const pageUrl = new URL(window.location.href);

        // Construct the incoming data object with mock configuration and data
        const dataIncoming = {
            visualization_config: {
                // Placeholder for dataset ID
                dataset_id: pageUrl.searchParams.get("dataset_id") || process.env.dataset_id || "__test__",
                // Optional settings from the page URL
                settings: JSON.parse(pageUrl.searchParams.get("settings") || "{}"),
                // Optional tracks from the page URL
                tracks: JSON.parse(pageUrl.searchParams.get("tracks") || "[]"),
            },
            // Parse and load the visualization XML configuration
            visualization_plugin: await parseXML("heatmap.xml"),
        };

        // Find the root app element and attach the mock data as a JSON string to its data-incoming attribute
        const appElement = document.querySelector("#app");
        appElement.setAttribute("data-incoming", JSON.stringify(dataIncoming));
    }

    /**
     * Mount the Vue Application
     *
     * This initializes the Vue app, rendering the root component
     * and passing in any necessary props such as credentials.
     */
    createApp({
        render: () => h(App, { credentials: process.env.credentials }),
    }).mount("#app");
}

// Start the application
main();
