<script setup lang="ts">
import Plotly from "plotly.js-dist";
import { onMounted, ref, watch } from "vue";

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

onMounted(() => {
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
