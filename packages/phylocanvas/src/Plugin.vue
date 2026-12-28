<script setup>
import { ArrowPathIcon, ArrowLeftIcon, ArrowRightIcon } from "@heroicons/vue/24/outline";
import { NAlert, NButton, NIcon, NInputNumber, NTooltip } from "naive-ui";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

import phylocanvas from "@/phylocanvas.min.js";

const TEST_URL = "http://cdn.jsdelivr.net/gh/galaxyproject/galaxy-test-data/1.newick";

const props = defineProps({
    datasetId: String,
    datasetUrl: String,
    settings: Object,
});

let tree = null;

const container = ref(null);
const errorMessage = ref("");
const isLoading = ref(true);
const treeindex = ref(0);
const treeindexInput = ref(1);
const treelist = ref([]);
const viewport = ref(null);

function extract(content) {
    treelist.value = [];
    let depth = 0,
        start = 0;
    for (let i = 0; i < content.length; i++) {
        const char = content[i];
        if (char === "(") {
            depth++;
        } else if (char === ")") {
            depth--;
        } else if (char === ";" && depth === 0) {
            treelist.value.push(content.slice(start, i + 1).trim());
            start = i + 1;
        }
    }
    if (treelist.value.length === 0) {
        errorMessage.value = "No valid trees found.";
    }
}

function handleResize() {
    if (tree && viewport.value) {
        const bcr = viewport.value.getBoundingClientRect();
        tree.resize(bcr.width, bcr.height);
    }
}

async function load() {
    isLoading.value = true;
    const datasetUrl = props.datasetId === "__test__" ? TEST_URL : props.datasetUrl;
    const response = await fetch(datasetUrl);
    if (response.ok) {
        const content = await response.text();
        extract(content);
        render(0);
    } else {
        errorMessage.value = "Failed to load data.";
        console.error(response);
    }
    isLoading.value = false;
}

function onInputIndex(val) {
    if (val >= 1 && val <= treelist.value.length) {
        render(val - 1);
    }
}

function render(newIndex) {
    if (newIndex >= 0 && newIndex < treelist.value.length) {
        treeindex.value = newIndex;
        const source = treelist.value[newIndex];
        if (tree) {
            tree.destroy();
            tree = null;
        }
        try {
            tree = new phylocanvas(container.value, {
                source,
                alignLabels: props.settings.align_labels,
                fillColour: props.settings.node_color,
                highlightColour: props.settings.highlighted_color,
                interactive: true,
                nodeShape: props.settings.node_shape,
                showLabels: props.settings.show_labels,
                showLeafLabels: props.settings.show_labels,
                strokeColour: props.settings.edge_color,
                type: props.settings.tree_type,
            });
        } catch (e) {
            errorMessage.value = "Failed to render tree.";
            console.error(errorMessage.value, e);
        }
    } else {
        errorMessage.value = `Invalid tree index: ${newIndex}`;
        console.error(errorMessage.value);
    }
}

onMounted(() => {
    load();
    window.addEventListener("resize", handleResize);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", handleResize);
});

watch(
    () => props.settings,
    () => render(treeindex.value),
    { deep: true },
);

watch(treeindex, (newVal) => {
    treeindexInput.value = newVal + 1;
});
</script>

<template>
    <div v-if="errorMessage" class="absolute left-0 m-2 right-12 top-0 z-10">
        <n-alert type="error">
            {{ errorMessage }}
        </n-alert>
    </div>
    <div v-if="isLoading" class="absolute left-0 m-2 top-0 z-10">
        <ArrowPathIcon class="animate-spin size-4 inline mx-1" />
        <span class="text-xs">Please wait...</span>
    </div>
    <div ref="viewport" class="h-screen overflow-hidden">
        <div ref="container" class="h-screen"></div>
        <div
            v-if="treelist.length > 1"
            class="absolute bottom-2 left-1/2 transform -translate-x-1/2 bg-white opacity-[0.9] rounded px-3 py-2">
            <div class="flex items-center space-x-2">
                <n-tooltip trigger="hover" :to="false">
                    <template #trigger>
                        <n-button size="small" :disabled="treeindex === 0" @click="render(treeindex - 1)">
                            <template #icon>
                                <n-icon><ArrowLeftIcon /></n-icon>
                            </template>
                        </n-button>
                    </template>
                    <span class="text-xs">Previous</span>
                </n-tooltip>
                <n-input-number
                    v-model:value="treeindexInput"
                    :min="1"
                    :max="treelist.length"
                    :show-button="false"
                    placeholder="?"
                    size="small"
                    style="width: 4rem"
                    @update:value="onInputIndex" />
                <span class="text-sm">of {{ treelist.length }}</span>
                <n-tooltip trigger="hover" :to="false">
                    <template #trigger>
                        <n-button
                            size="small"
                            :disabled="treeindex === treelist.length - 1"
                            @click="render(treeindex + 1)">
                            <template #icon>
                                <n-icon><ArrowRightIcon /></n-icon>
                            </template>
                        </n-button>
                    </template>
                    <span class="text-xs">Next</span>
                </n-tooltip>
            </div>
        </div>
    </div>
</template>
