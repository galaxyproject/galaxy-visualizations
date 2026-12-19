import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Plugin from "./Plugin.vue";

const stages = [];

vi.mock("ngl", () => ({
    Stage: class {
        constructor(element) {
            this.element = element;
            this.loads = [];
            this.spins = [];
            this.backgrounds = [];
            this.disposed = false;
            stages.push(this);
        }
        setParameters(parameters) {
            this.backgrounds.push(parameters.backgroundColor);
        }
        setQuality(quality) {
            this.quality = quality;
        }
        setSpin(spin) {
            this.spins.push(spin);
        }
        removeAllComponents() {}
        loadFile(url) {
            return new Promise((resolve, reject) => this.loads.push({ url, resolve, reject }));
        }
        handleResize() {}
        dispose() {
            this.disposed = true;
        }
    },
}));

function component() {
    return {
        representations: [],
        removeAllRepresentations() {
            this.representations = [];
        },
        addRepresentation(mode, parameters) {
            this.representations.push({ mode, ...parameters });
        },
        autoView() {},
    };
}

function settings() {
    return {
        assembly: "default",
        backcolor: "white",
        colorscheme: "atomindex",
        mode: "surface",
        opacity: 1,
        quality: "high",
        radius: 0.05,
        spin: "false",
    };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

let app;

function mountPlugin(datasetUrl = "/api/datasets/a/display") {
    const state = reactive({ datasetUrl, settings: settings() });
    const element = document.createElement("div");
    document.body.appendChild(element);
    app = createApp({ render: () => h(Plugin, state) });
    app.mount(element);
    return { state, element };
}

beforeEach(() => {
    stages.length = 0;
});

afterEach(() => {
    app?.unmount();
    document.body.innerHTML = "";
});

describe("Plugin", () => {
    it("keeps one stage and one load while settings change during and after loading", async () => {
        const { state } = mountPlugin();
        state.settings.opacity = 0.5;
        await nextTick();
        state.settings.opacity = 0.3;
        await nextTick();
        const loaded = component();
        stages[0].loads[0].resolve(loaded);
        await settled();
        expect(loaded.representations).toEqual([
            { mode: "surface", radius: 0.05, assembly: "default", color: "atomindex", opacity: 0.3 },
        ]);
        state.settings.mode = "cartoon";
        await nextTick();
        expect(loaded.representations).toEqual([
            { mode: "cartoon", radius: 0.05, assembly: "default", color: "atomindex", opacity: 0.3 },
        ]);
        expect(stages).toHaveLength(1);
        expect(stages[0].disposed).toBe(false);
        expect(stages[0].loads).toHaveLength(1);
    });

    it("applies background, quality and spin to the stage, and turns spin off again", async () => {
        const { state } = mountPlugin();
        state.settings.backcolor = "black";
        state.settings.quality = "low";
        state.settings.spin = "true";
        await nextTick();
        state.settings.spin = "false";
        await nextTick();
        expect(stages[0].backgrounds.at(-1)).toBe("black");
        expect(stages[0].quality).toBe("low");
        expect(stages[0].spins.slice(-2)).toEqual([true, false]);
    });

    it("ignores a load that finishes after the dataset changed", async () => {
        const { state } = mountPlugin("/api/datasets/a/display");
        state.datasetUrl = "/api/datasets/b/display";
        await nextTick();
        const first = component();
        const second = component();
        stages[0].loads[1].resolve(second);
        stages[0].loads[0].resolve(first);
        await settled();
        expect(stages[0].loads.map((load) => load.url)).toEqual(["/api/datasets/a/display", "/api/datasets/b/display"]);
        expect(first.representations).toEqual([]);
        expect(second.representations).toHaveLength(1);
    });

    it("shows a load error and keeps the viewer in place", async () => {
        const { element } = mountPlugin();
        stages[0].loads[0].reject(new Error("unreadable"));
        await settled();
        await nextTick();
        expect(element.textContent).toContain("Failed to render visualization: Error: unreadable");
        expect(stages[0].element.isConnected).toBe(true);
    });
});
