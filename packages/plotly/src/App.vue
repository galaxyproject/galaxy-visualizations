<script setup lang="ts">
import { GalaxyCharts, type PluginIncomingType } from "galaxy-charts";
import Plugin from "./Plugin.vue";

const props = defineProps<{
    collapse?: boolean;
    container?: string;
    credentials?: RequestCredentials;
    incoming?: PluginIncomingType;
}>();

const inputs = props.incoming?.visualization_plugin?.tracks || [];
const isNew = !props.incoming?.visualization_id && !props.incoming?.visualization_config?.tracks?.length;
</script>

<template>
    <GalaxyCharts :collapse="collapse" :container="container" :credentials="credentials" :incoming="incoming">
        <template #default="{ datasetId, datasetUrl, root, save, settings, specs, tracks, transcripts, update }">
            <Plugin
                :dataset-id="datasetId"
                :dataset-url="datasetUrl"
                :inputs="inputs"
                :is-new="isNew"
                :root="root"
                :settings="settings"
                :specs="specs"
                :tracks="tracks"
                :transcripts="transcripts"
                @save="save"
                @update="update" />
        </template>
    </GalaxyCharts>
</template>
