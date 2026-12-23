<script setup lang="ts">
import { getOptions } from "galaxy-charts";
import Plotly from "plotly.js-dist";
import { onMounted, ref, watch } from "vue";

import { initialValues } from "@/initialValues";
import plotlyBasics from "@/variants/basics";
import plotlyBox from "@/variants/box";
import plotlyGroups from "@/variants/groups";
import plotlyHeatmap from "@/variants/heatmap";
import plotlyHistogram from "@/variants/histogram";
import plotlyPie from "@/variants/pie";
import plotlySurface from "@/variants/surface";
import plotlyVolcano from "@/variants/volcano";

defineOptions({ inheritAttrs: false });

const props = defineProps({
    datasetId: String,
    inputs: Array,
    isNew: Boolean,
    root: String,
    settings: Object,
    specs: Object,
    tracks: Array,
});

const emit = defineEmits<{
    (event: "update", config: any): void;
}>();

const message = ref();
const viewport = ref(null);

let renderCount = 0;

async function initialize() {
    try {
        const inputs = (props.inputs || []).filter(
            (input) => input.type === "data_column" && String(input.optional) !== "true",
        );
        const optionsList = await Promise.all(inputs.map((input) => getOptions(input, { datasetId: props.datasetId })));
        const tracks = props.tracks.map((track) => initialValues(inputs, optionsList, track));
        if (tracks.some((values) => Object.keys(values).length > 0)) {
            emit("update", { tracks });
        }
    } catch (e) {
        console.debug("[plotly] Failed to initialize columns.", e);
    }
}

async function render() {
    const current = ++renderCount;
    let wrapper = null;
    switch (props.specs?.variant) {
        case "box":
            wrapper = plotlyBox;
            break;
        case "groups":
            wrapper = plotlyGroups;
            break;
        case "heatmap":
            wrapper = plotlyHeatmap;
            break;
        case "histogram":
            wrapper = plotlyHistogram;
            break;
        case "pie":
            wrapper = plotlyPie;
            break;
        case "surface":
            wrapper = plotlySurface;
            break;
        case "volcano":
            wrapper = plotlyVolcano;
            break;
        default:
            wrapper = plotlyBasics;
    }
    try {
        const { data, layout, config, warning } = await wrapper(props.datasetId, props.settings, props.tracks);
        if (current === renderCount) {
            message.value = warning || "";
            if (data?.length === 0) {
                emit("update", { collapse: false });
            } else {
                Plotly.newPlot(viewport.value, data, layout, { ...config, showSendToCloud: false });
            }
        }
    } catch (e) {
        if (current === renderCount) {
            message.value = `Failed to render: ${e}`;
        }
        console.error(e);
    }
}

onMounted(async () => {
    if (props.isNew) {
        await initialize();
    }
    render();
});

watch(
    () => props,
    () => render(),
    { deep: true },
);
</script>

<template>
    <div v-if="message" class="bg-sky-100 border border-sky-200 p-1 rounded text-sky-800 text-sm">
        {{ message }}
    </div>
    <div ref="viewport" class="h-screen" />
</template>
