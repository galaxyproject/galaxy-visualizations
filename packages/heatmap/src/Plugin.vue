<script setup>
import { computed, onMounted, ref, watch } from "vue";

import { useColumnsStore } from "galaxy-charts";
import Heatmap from "./heatmap/heatmap";
import { ArrowPathIcon, PlayIcon } from "@heroicons/vue/24/solid";
import { NAlert, NButton, NIcon } from "naive-ui";
import { buildJobDict, jobsCreate } from "@/heatmap/jobs";
import { waitForDataset } from "@/heatmap/datasets";

const store = useColumnsStore();

const props = defineProps({
    datasetId: String,
    datasetUrl: String,
    root: String,
    settings: Object,
    specs: Object,
    tracks: Array,
});

const emit = defineEmits(["save", "update"]);

const viewport = ref(null);

const errorMessage = ref("");

const isRunning = ref(false);

const jobDatasetId = computed(() => props.settings?.job_dataset_id);

/* Prepare containers */
function createContainers(n) {
    const containers = [];
    if (viewport.value) {
        viewport.value.innerHTML = "";
        for (var i = 0; i < n; i++) {
            const panel = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            panel.style.float = "left";
            panel.style.height = "100%";
            panel.style.width = 100 / n + "%";
            viewport.value.appendChild(panel);
            containers.push(panel);
        }
    }
    return containers;
}

async function render() {
    errorMessage.value = "";

    // collect source and track data
    let datasetId = null;
    let tracks = [];
    if (jobDatasetId.value) {
        isRunning.value = true;
        try {
            await waitForDataset(jobDatasetId.value);
            isRunning.value = false;
            datasetId = jobDatasetId.value;
            let counter = 0;
            props.tracks.forEach((track) => {
                tracks.push({
                    x: String(counter++),
                    y: String(counter++),
                    z: String(counter++),
                    key: track.key,
                });
            });
        } catch (e) {
            isRunning.value = false;
            errorMessage.value = "Job request failed. Please check the Galaxy history for more details.";
            console.error("[heatmap] Clustered dataset is not available.", e);
        }
    } else {
        datasetId = props.datasetId;
        tracks = props.tracks;
    }

    // render heatmap
    if (datasetId && tracks.length > 0) {
        const containers = createContainers(tracks.length);
        if (containers.length > 0) {
            try {
                const columnsList = await store.fetchColumns(datasetId, tracks, ["x", "y", "z"]);
                if (columnsList.length > 0 && Object.keys(columnsList[0]).length === 3) {
                    columnsList.forEach((trackData, index) => {
                        new Heatmap(containers[index], props.settings, tracks[index], trackData);
                    });
                }
            } catch (e) {
                errorMessage.value = `Failed to render: ${e.message || e}`;
                console.error("[heatmap] Failed to render.", e);
            }
        }
    }
}

async function onCluster() {
    isRunning.value = true;
    try {
        const toolDict = buildJobDict("heatmap", props.datasetId, props.tracks, ["x", "y", "z"]);
        const jobDatasetId = await jobsCreate(toolDict);
        emit("save", { settings: { job_dataset_id: jobDatasetId } });
    } catch (e) {
        errorMessage.value = "Job submission failed. Please check the Galaxy history for more details.";
        console.error("[heatmap] Failed to submit the clustering job.", e);
    } finally {
        isRunning.value = false;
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

watch(
    () => props.tracks,
    () => emit("update", { settings: { job_dataset_id: undefined } }),
    { deep: true },
);
</script>

<template>
    <div class="h-screen">
        <div v-if="errorMessage" class="absolute left-0 m-2 right-12 top-0 z-10">
            <n-alert closable type="error" @close="errorMessage = ''">
                {{ errorMessage }}
            </n-alert>
        </div>
        <div v-else-if="isRunning" class="m-2 absolute">
            <n-icon class="mr-1">
                <ArrowPathIcon class="animate-spin" />
            </n-icon>
            <span>Please wait...</span>
        </div>
        <div v-else class="m-2 absolute">
            <n-button type="primary" size="small" @click="onCluster">
                <n-icon class="mr-1">
                    <PlayIcon />
                </n-icon>
                <span>Cluster Data</span>
            </n-button>
        </div>
        <div ref="viewport" class="h-screen" />
    </div>
</template>

<style>
.heatmap-box-item:hover {
    stroke: rgba(0, 0, 0, 0.5);
    stroke-dasharray: 4, 4;
    cursor: pointer;
}
</style>
