<script setup lang="ts">
import { getOptions, useColumnsStore } from "galaxy-charts";
import Plotly from "plotly.js-dist";
import { onMounted, ref, watch } from "vue";

import { columnsWarning } from "@/columnsWarning";
import { initialValues } from "@/initialValues";
import * as plotlyBasics from "@/variants/basics";
import * as plotlyBox from "@/variants/box";
import * as plotlyGroups from "@/variants/groups";
import * as plotlyHeatmap from "@/variants/heatmap";
import * as plotlyHistogram from "@/variants/histogram";
import * as plotlyPie from "@/variants/pie";
import * as plotlySurface from "@/variants/surface";
import * as plotlyVolcano from "@/variants/volcano";

const VARIANTS = {
    box: plotlyBox,
    groups: plotlyGroups,
    heatmap: plotlyHeatmap,
    histogram: plotlyHistogram,
    pie: plotlyPie,
    surface: plotlySurface,
    volcano: plotlyVolcano,
};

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

const columnsStore = useColumnsStore();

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
            emit("update", { tracks, silent: true });
        }
    } catch (e) {
        console.debug("[plotly] Failed to initialize columns.", e);
    }
}

async function render() {
    const current = ++renderCount;
    const { default: wrapper, KEYS } = VARIANTS[props.specs?.variant] || plotlyBasics;
    const tracks = props.tracks || [];
    const positions = tracks.flatMap((track, index) =>
        !KEYS || columnsStore.checkColumns([track], KEYS) ? [index] : [],
    );
    const drawn = positions.map((index) => tracks[index]);
    try {
        const { data, layout, config, warning } = await wrapper(props.datasetId, props.settings, drawn, positions);
        if (current === renderCount) {
            message.value = (KEYS && columnsWarning(tracks, KEYS)) || warning || "";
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
