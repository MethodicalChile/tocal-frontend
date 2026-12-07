<script setup>
// Tres rutas usan esta vista según meta.viewMode: 'empresa-equipos', 'terreno' o 'dossier'.
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import CompanyEquipmentPage from './CompanyEquipmentPage.vue';
import FieldLookupPage from './FieldLookupPage.vue';
import DossierPage from './DossierPage.vue';

const route = useRoute();
const PAGES = { 'empresa-equipos': CompanyEquipmentPage, terreno: FieldLookupPage, dossier: DossierPage };
const page = computed(() => PAGES[route.meta?.viewMode] || CompanyEquipmentPage);
</script>

<template>
  <component :is="page" :key="route.meta?.viewMode || 'empresa-equipos'" />
</template>
