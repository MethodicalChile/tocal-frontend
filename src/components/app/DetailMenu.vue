<script setup>
// Menú "⋯" de las vistas de detalle: exportar, imprimir, duplicar y archivar (con deshacer).
import { ref } from 'vue';
import { Archive, Copy, Download, Ellipsis, Printer } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { archivar, descargarJson, estaArchivado, desarchivar } from '@/maquetas/flujos';

const props = defineProps({
  // Nombre en singular, con mayúscula inicial: "Informe", "Minuta N.º 47".
  label: { type: String, required: true },
  // Clave única para archivar (p. ej. "informe:41").
  archiveKey: { type: String, default: '' },
  // Datos que se exportan como JSON y nombre del archivo.
  exportData: { type: [Object, Function], default: null },
  exportName: { type: String, default: 'registro' },
  // Duplicar: función de la vista. Sin ella, el ítem no aparece.
  duplicate: { type: Function, default: null },
  print: { type: Function, default: null },
  // Acciones extra: [{ label, icon, action }]
  extra: { type: Array, default: () => [] },
});

const confirmOpen = ref(false);

function doExport() {
  const data = typeof props.exportData === 'function' ? props.exportData() : props.exportData;
  descargarJson(props.exportName, data || {});
}

function doPrint() {
  if (props.print) props.print();
  else window.print();
}

function doArchive() {
  archivar(props.archiveKey, props.label);
  confirmOpen.value = false;
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="outline" size="icon" :aria-label="`Más acciones: ${label}`" data-testid="detail-menu">
        <Ellipsis aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-52">
      <DropdownMenuItem v-for="item in extra" :key="item.label" @select="item.action()">
        <component :is="item.icon" v-if="item.icon" />
        {{ item.label }}
      </DropdownMenuItem>
      <DropdownMenuSeparator v-if="extra.length" />
      <DropdownMenuItem v-if="exportData" @select="doExport">
        <Download />
        Exportar
      </DropdownMenuItem>
      <DropdownMenuItem @select="doPrint">
        <Printer />
        Imprimir
      </DropdownMenuItem>
      <DropdownMenuItem v-if="duplicate" @select="duplicate()">
        <Copy />
        Duplicar
      </DropdownMenuItem>
      <template v-if="archiveKey">
        <DropdownMenuSeparator />
        <DropdownMenuItem v-if="estaArchivado(archiveKey)" @select="desarchivar(archiveKey)">
          <Archive />
          Restaurar
        </DropdownMenuItem>
        <DropdownMenuItem v-else @select="confirmOpen = true">
          <Archive />
          Archivar
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>

  <Dialog v-model:open="confirmOpen">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Archivar {{ label.charAt(0).toLowerCase() + label.slice(1) }}</DialogTitle>
        <DialogDescription>Deja de aparecer en las listas de trabajo. Puedes restaurarlo desde este mismo menú o deshacerlo en el aviso.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="ghost" @click="confirmOpen = false">Cancelar</Button>
        <Button @click="doArchive">Archivar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
