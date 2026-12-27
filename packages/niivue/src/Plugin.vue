<script setup>
import { onMounted, ref, watch } from "vue";
import { GalaxyApi } from "galaxy-charts";
import { NAlert } from "naive-ui";
import { NiiVue } from "@niivue/niivue/webgl2";
import { debounce } from "lodash-es";

const DELAY = 200;

const props = defineProps({
    datasetId: String,
    datasetUrl: String,
    root: String,
    settings: Object,
    specs: Object,
    tracks: Array,
});

const errorMessage = ref("");
const busy = ref(true);
const viewport = ref();

let nv;

const mapExtension = {
    "nii1.gz": "nii1.gz",
    nii1: "nii1",
};

async function create() {
    let viewer;
    try {
        const { data } = await GalaxyApi().GET(`/api/datasets/${props.datasetId}`);
        const extension = mapExtension[data?.extension];
        const url = `${props.datasetUrl}?__filename=file.${extension}`;
        if (["nii1", "nii1.gz"].includes(extension)) {
            viewer = new NiiVue();
            await viewer.attachTo("niivue-viewport");
            await viewer.loadVolumes([{ url, name: "file.nii" }]);
            nv = viewer;
        } else {
            errorMessage.value = `Unsupported file format: ${data?.extension}.`;
        }
        render();
    } catch (e) {
        viewer?.destroy();
        errorMessage.value = `Failed to render: ${e}`;
        throw new Error(e);
    }
}

async function render() {
    if (nv) {
        nv.gamma = props.settings.gamma;
        nv.isColorbarVisible = props.settings.is_colorbar;
        await nv.setVolume(0, {
            colormap: props.settings.colormap,
            isNearestInterpolation: props.settings.interpolation,
            opacity: props.settings.opacity,
        });
        busy.value = false;
    }
}

const debouncedRender = debounce(render, DELAY);

onMounted(() => {
    create();
});

watch(
    () => props,
    () => debouncedRender(),
    { deep: true },
);
</script>

<template>
    <n-alert v-if="errorMessage" type="error" class="m-2">{{ errorMessage }}</n-alert>
    <canvas v-else id="niivue-viewport" class="block size-full" ref="viewport" :aria-busy="busy" />
</template>
