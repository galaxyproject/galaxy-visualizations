<script setup>
import * as ngl from "ngl";
import { onBeforeUnmount, onMounted } from "vue";
import { ref, watch } from "vue";
import { NAlert } from "naive-ui";

const props = defineProps({
    datasetUrl: String,
    settings: Object,
});

const viewport = ref(null);
const errorMessage = ref("");

let stage = null;
let component = null;

function onResize() {
    stage?.handleResize();
}

function applySettings() {
    stage.setParameters({ backgroundColor: props.settings.backcolor });
    stage.setQuality(props.settings.quality);
    stage.setSpin(String(props.settings.spin).toLowerCase() == "true");
    if (component) {
        component.removeAllRepresentations();
        component.addRepresentation(props.settings.mode, {
            radius: props.settings.radius,
            assembly: props.settings.assembly,
            color: props.settings.colorscheme,
            opacity: props.settings.opacity,
        });
    }
}

function load() {
    component = null;
    stage.removeAllComponents();
    errorMessage.value = "";
    const datasetUrl = props.datasetUrl;
    stage
        .loadFile(datasetUrl, { ext: "pdb" })
        .then(function (loaded) {
            if (datasetUrl === props.datasetUrl) {
                component = loaded;
                applySettings();
                component.autoView();
            }
        })
        .catch(function (e) {
            errorMessage.value = `Failed to render visualization: ${String(e)}`;
        });
}

onMounted(() => {
    // render molecule
    stage = new ngl.Stage(viewport.value);
    applySettings();
    load();

    // re-renders the molecule view when window is resized
    window.addEventListener("resize", onResize);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", onResize);
    stage?.dispose();
});

watch(
    () => props.settings,
    () => {
        applySettings();
    },
    { deep: true },
);

watch(
    () => props.datasetUrl,
    () => {
        load();
    },
);
</script>

<template>
    <n-alert v-if="errorMessage" title="Visualization Plugin Error!" type="error" class="m-2 mr-12">
        {{ errorMessage }}
    </n-alert>
    <div v-show="!errorMessage" ref="viewport" class="h-screen" />
</template>
