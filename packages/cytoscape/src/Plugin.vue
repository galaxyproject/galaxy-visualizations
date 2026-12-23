<script setup lang="ts">
import Cytoscape, { type Core, type ElementDefinition, type ElementsDefinition } from "cytoscape";
import { onMounted, onUnmounted, ref, watch } from "vue";

import {
    dataStyle,
    layoutName,
    parseSIF,
    runSearchAlgorithm,
    runTraversalType,
    type SearchState,
    styleGenerator,
} from "./utils";

const TEST_URL = "http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.cytoscapejson";

type Settings = {
    directed: boolean;
    layout_name: "breadthfirst" | "circle" | "concentric" | "cose" | "grid" | "null" | "preset" | "random";
    curve_style: "haystack" | "straight" | "bezier" | "unbundled-bezier" | "segments" | "taxi";
    color_picker_nodes: string;
    color_picker_edges: string;
    color_picker_highlighted: string;
    graph_traversal?: "successors" | "predecessors" | "outgoers" | "incomers" | "roots" | "leaves";
    search_algorithm?: "bfs" | "dfs" | "kruskal" | "astar";
    layout_spacing?: number;
    node_label?: string;
    edge_label?: string;
    label_size?: number;
    node_size?: { by: "fixed" | "degree" | "field"; size?: number; min?: number; max?: number; field?: string };
    node_color_field?: string;
    edge_width?: number;
};

interface Props {
    root: string;
    datasetId: string;
    datasetUrl: string;
    settings: Settings;
}

const props = defineProps<Props>();

const viewport = ref(null);

const cytoscape = ref<Core | null>(null);
const dataset = ref<ElementsDefinition | ElementDefinition[]>();
const searchState: SearchState = {};

function onResize() {
    cytoscape.value?.resize();
}

async function render() {
    clearTimeout(searchState.timer);
    searchState.astar_root = undefined;
    searchState.astar_destination = undefined;
    cytoscape.value?.destroy();
    cytoscape.value = Cytoscape({
        container: viewport.value,
        elements: dataset.value,
        layout: { name: "preset" },
        minZoom: 0.1,
        maxZoom: 50,
    });
    cytoscape.value.style([...styleGenerator(props.settings), ...dataStyle(cytoscape.value, props.settings)]);
    cytoscape.value
        .layout({
            name: layoutName(props.settings.layout_name, dataset.value),
            spacingFactor: props.settings.layout_spacing,
            directed: props.settings.directed,
            idealEdgeLength: () => 100,
            nodeOverlap: 20,
        } as any)
        .run();

    if (props.settings.search_algorithm === "kruskal") {
        //@ts-ignore
        cytoscape.value.elements().kruskal().edges().addClass("searchpath");
    }

    cytoscape.value.on("tap", "node", (e) => {
        const ele = e.target;

        const search_algorithm = props.settings.search_algorithm;
        const traversal_type = props.settings.graph_traversal;

        if (cytoscape.value && search_algorithm) {
            runSearchAlgorithm(cytoscape.value, ele.id(), search_algorithm, searchState, props.settings.directed);
        } else if (cytoscape.value && traversal_type) {
            runTraversalType(cytoscape.value, ele.id(), traversal_type);
        }
    });
}

async function getDataset() {
    try {
        const datasetUrl = props.datasetId === "__test__" ? TEST_URL : props.datasetUrl;
        const response = await fetch(datasetUrl);
        if (response.ok) {
            const content = await response.json();
            if (content.file_ext === "sif") {
                dataset.value = parseSIF(content).content;
            } else {
                dataset.value = content.elements ?? content;
            }
        } else {
            console.error("Fetch failed", response);
        }
    } catch (err) {
        console.error("Dataset fetch error", err);
    }
}

watch(
    () => props,
    () => render(),
    { deep: true },
);

onMounted(async () => {
    await getDataset();
    await render();
    window.addEventListener("resize", onResize);
});

onUnmounted(() => {
    window.removeEventListener("resize", onResize);
    clearTimeout(searchState.timer);
    cytoscape.value?.destroy();
});
</script>

<template>
    <div class="h-screen overflow-hidden" ref="viewport"></div>
</template>
