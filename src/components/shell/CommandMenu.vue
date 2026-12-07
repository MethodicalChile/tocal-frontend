<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useMagicKeys, useActiveElement, whenever } from '@vueuse/core';
import {
  Building2, FilePlus2, UsersRound, Sun, Moon, UserRound, Receipt, MessageSquareText, Camera,
  FileText, UserPlus, Siren, NotebookPen, FileSpreadsheet, Inbox, ScrollText,
} from '@lucide/vue';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { state, can, canAccessSales } from '../../lib/state';
import { api } from '../../lib/api';
import { obraPath, numeroAbbr } from '../../lib/format';
import { MAQUETAS } from '../../maquetas/flag';
import { useTheme } from '../../lib/theme';
import { workforceApi } from '../../modules/administration/services/workforceApi';
import { useShellNavigation, commandOpen } from './navigation';

const router = useRouter();
const { groups, obraModules, activeObra } = useShellNavigation();
const { isDark, toggleDark } = useTheme();

// Páginas generales visibles para el usuario (mismas reglas que el sidebar).
const pages = computed(() =>
  groups.value
    .filter(g => g.kind !== 'obra')
    .flatMap(g => g.items.filter(i => i.to).map(i => ({ ...i, group: g.label }))),
);

// Trabajadores: se cargan una vez por empresa y se filtran en el cliente. Sin RUT.
const workers = ref([]);
let workersCompany = '';

async function loadWorkers() {
  const empresaId = state.activeCompanyId;
  if (!empresaId || !can('empleados.ver')) {
    workers.value = [];
    workersCompany = '';
    return;
  }
  if (workersCompany === empresaId) return;
  workersCompany = empresaId;
  try {
    const list = await workforceApi.trabajadores(empresaId);
    if (state.activeCompanyId !== empresaId) return;
    workers.value = list
      .filter(w => w.activo !== false)
      .map(w => ({
        id: w.id,
        nombre: [w.nombres, w.apellido_paterno, w.apellido_materno].filter(Boolean).join(' ') || w.usuario_nombre || 'Sin nombre',
        cargo: typeof w.cargo === 'object' ? w.cargo?.nombre : w.cargo,
      }));
  } catch {
    workersCompany = '';
    workers.value = [];
  }
}

// Documentos de la obra activa: informes, EDP y RDI. Se cargan al abrir el menú.
const docs = ref([]);
let docsObra = '';
async function loadDocs() {
  const obra = activeObra.value;
  if (!obra) { docs.value = []; docsObra = ''; return; }
  if (docsObra === obra.id) return;
  docsObra = obra.id;
  const base = `/obras/${encodeURIComponent(obra.id)}`;
  const safe = p => api.get(p).catch(() => null);
  // Las minutas de las maquetas se importan al abrir el menú: sus datos no van en la carga inicial.
  const minutas = MAQUETAS ? import('../../maquetas/store').then(m => m.db.minutas).catch(() => []) : Promise.resolve([]);
  const [inf, edp, rdi, mins] = await Promise.all([safe(`${base}/informes`), safe(`${base}/registros/edp`), safe(`${base}/registros/rdi`), minutas]);
  if (activeObra.value?.id !== obra.id) return;
  docs.value = [
    ...(inf?.reports || []).map(r => ({ key: `inf-${r.id}`, icon: FileText, label: numeroAbbr(r.titulo), hint: 'Informe', to: `${obraPath(obra.id, 'informes')}/${r.id}` })),
    ...(edp?.results || []).map(r => ({ key: `edp-${r.id}`, icon: Receipt, label: `EDP N.º ${r.numero} · ${r.periodo || ''}`, hint: 'Estado de pago', to: `${obraPath(obra.id, 'edp')}?id=${r.id}` })),
    ...(rdi?.results || []).map(r => ({ key: `rdi-${r.id}`, icon: MessageSquareText, label: `RDI N.º ${r.numero} · ${r.materia || ''}`, hint: 'RDI', to: `${obraPath(obra.id, 'rdi')}?id=${r.id}` })),
    ...(mins.map(m => ({ key: `min-${m.id}`, icon: ScrollText, label: `Minuta N.º ${m.numero}`, hint: 'Gerencia', to: `/gerencia/minutas/${m.id}` }))),
  ];
}

// Acciones que se ejecutan: abren el formulario correspondiente con ?nuevo=1.
const actions = computed(() => {
  const list = [];
  const obra = activeObra.value;
  if (obra) {
    list.push(
      { key: 'nuevo-edp', icon: Receipt, label: 'Nuevo EDP', to: `${obraPath(obra.id, 'edp')}?nuevo=1`, hint: obra.nombre },
      { key: 'nuevo-informe', icon: FilePlus2, label: 'Nuevo informe', to: `${obraPath(obra.id, 'informes')}?nuevo=1`, hint: obra.nombre },
      { key: 'nueva-rdi', icon: MessageSquareText, label: 'Nueva RDI', to: `${obraPath(obra.id, 'rdi')}?nuevo=1`, hint: obra.nombre },
      { key: 'nuevo-adicional', icon: FilePlus2, label: 'Nuevo adicional', to: `${obraPath(obra.id, 'adicionales')}?nuevo=1`, hint: obra.nombre },
      { key: 'subir-fotos', icon: Camera, label: 'Subir fotografías', to: `${obraPath(obra.id, 'fotos')}?subir=1`, hint: obra.nombre },
      { key: 'dotacion', icon: UsersRound, label: 'Registrar dotación', to: obraPath(obra.id, 'pdr'), hint: obra.nombre },
    );
  }
  if (can('empleados.crear')) list.push({ key: 'nuevo-trabajador', icon: UserPlus, label: 'Nuevo trabajador', to: '/administracion/trabajadores?nuevo=1' });
  if (MAQUETAS) {
    list.push(
      { key: 'nueva-minuta', icon: NotebookPen, label: 'Nueva minuta de gerencia', to: '/gerencia/minutas?nueva=1' },
      { key: 'nuevo-accidente', icon: Siren, label: 'Registrar accidente', to: '/prevencion/accidentes?nuevo=1' },
    );
  }
  if (canAccessSales()) list.push({ key: 'importar-ventas', icon: FileSpreadsheet, label: 'Importar planilla de ventas', to: '/ventas/importar' });
  list.push({ key: 'pendientes', icon: Inbox, label: 'Ver mis pendientes', to: '/pendientes' });
  return list;
});

watch(commandOpen, open => { if (open) { loadWorkers(); loadDocs(); } });
watch(() => activeObra.value?.id, () => { docsObra = ''; });
watch(() => state.activeCompanyId, () => { workersCompany = ''; workers.value = []; });

function go(to) {
  commandOpen.value = false;
  router.push(to);
}

function run(action) {
  commandOpen.value = false;
  action();
}

// Atajos: ⌘K / Ctrl K abre el menú; "g p" va al panel y "g o" a la obra activa.
const activeElement = useActiveElement();
const typing = computed(() => {
  const el = activeElement.value;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
});

const keys = useMagicKeys({
  passive: false,
  onEventFired(event) {
    if (event.type === 'keydown' && (event.metaKey || event.ctrlKey) && event.key?.toLowerCase() === 'k') {
      event.preventDefault();
    }
  },
});

whenever(keys['Meta+K'], () => { commandOpen.value = !commandOpen.value; });
whenever(keys['Ctrl+K'], () => { commandOpen.value = !commandOpen.value; });

let gPressedAt = 0;
whenever(keys.g, () => {
  if (typing.value || commandOpen.value) return;
  gPressedAt = Date.now();
});
whenever(keys.p, () => {
  if (typing.value || commandOpen.value || Date.now() - gPressedAt > 1200) return;
  gPressedAt = 0;
  router.push('/');
});
whenever(keys.o, () => {
  if (typing.value || commandOpen.value || Date.now() - gPressedAt > 1200) return;
  gPressedAt = 0;
  if (activeObra.value) router.push(obraPath(activeObra.value.id));
});
</script>

<template>
  <CommandDialog
    v-model:open="commandOpen"
    title="Buscar"
    description="Busca obras, módulos, trabajadores y acciones."
  >
    <CommandInput placeholder="Buscar obras, módulos, trabajadores o acciones" aria-label="Buscar" />
    <CommandList class="max-h-[min(360px,60vh)]">
      <CommandEmpty class="text-muted-fg">Sin resultados.</CommandEmpty>

      <CommandGroup v-if="state.obras.length" heading="Obras">
        <CommandItem
          v-for="obra in state.obras"
          :key="`obra-${obra.id}`"
          :value="`obra-${obra.id}`"
          @select="go(obraPath(obra.id))"
        >
          <Building2 />
          <span class="truncate">{{ obra.nombre }}</span>
          <span v-if="obra.mandante" class="ml-auto truncate text-xs text-muted-fg">{{ obra.mandante }}</span>
        </CommandItem>
      </CommandGroup>

      <CommandGroup v-if="obraModules.length" :heading="`Módulos de ${activeObra?.nombre || 'la obra'}`">
        <CommandItem
          v-for="mod in obraModules"
          :key="mod.key"
          :value="mod.key"
          @select="go(mod.to)"
        >
          <component :is="mod.icon" />
          <span>{{ mod.label }}</span>
        </CommandItem>
      </CommandGroup>

      <CommandGroup heading="Páginas">
        <CommandItem
          v-for="page in pages"
          :key="`page-${page.key}`"
          :value="`page-${page.key}`"
          @select="go(page.to)"
        >
          <component :is="page.icon" />
          <span>{{ page.label }}</span>
          <span class="ml-auto text-xs text-muted-fg">{{ page.group }}</span>
        </CommandItem>
        <CommandItem value="page-privacidad" @select="go('/privacidad')">
          <UserRound />
          <span>Privacidad y datos personales</span>
        </CommandItem>
      </CommandGroup>

      <CommandGroup v-if="workers.length" heading="Trabajadores">
        <CommandItem
          v-for="worker in workers"
          :key="`trabajador-${worker.id}`"
          :value="`trabajador-${worker.id}`"
          @select="go({ name: 'trabajador-detalle', params: { trabajadorId: worker.id } })"
        >
          <UsersRound />
          <span class="truncate">{{ worker.nombre }}</span>
          <span v-if="worker.cargo" class="ml-auto truncate text-xs text-muted-fg">{{ worker.cargo }}</span>
        </CommandItem>
      </CommandGroup>

      <CommandGroup v-if="docs.length" heading="Documentos">
        <CommandItem
          v-for="doc in docs"
          :key="doc.key"
          :value="`${doc.label} ${doc.hint}`"
          @select="go(doc.to)"
        >
          <component :is="doc.icon" />
          <span class="truncate">{{ doc.label }}</span>
          <span class="ml-auto truncate text-xs text-muted-fg">{{ doc.hint }}</span>
        </CommandItem>
      </CommandGroup>

      <CommandSeparator />
      <CommandGroup heading="Acciones">
        <CommandItem
          v-for="a in actions"
          :key="a.key"
          :value="`accion ${a.label}`"
          :data-accion="a.key"
          @select="go(a.to)"
        >
          <component :is="a.icon" />
          <span>{{ a.label }}</span>
          <span v-if="a.hint" class="ml-auto truncate text-xs text-muted-fg">{{ a.hint }}</span>
        </CommandItem>
        <CommandItem value="accion-tema" @select="run(() => toggleDark())">
          <Sun v-if="isDark" />
          <Moon v-else />
          <span>{{ isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro' }}</span>
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </CommandDialog>
</template>
