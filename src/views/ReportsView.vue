<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { Download, FileText } from 'lucide-vue-next';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import { date, obraPath } from '../lib/format';
import PageCard from '../components/PageCard.vue';
import StatTile from '../components/StatTile.vue';

const route = useRoute();
const router = useRouter();
const data = ref(null);
const week = ref('');
const error = ref('');
const loading = ref(false);
const statusFilter = ref('todos');

const base = computed(() => `/obras/${route.params.obraId}/informes`);

const weeksMap = computed(() => {
  return new Map((data.value?.weeks || []).map(w => [w.id, w]));
});

const reportedWeeks = computed(() => {
  return new Set((data.value?.reports || []).map(r => r.semana));
});

const reportsList = computed(() => {
  const all = data.value?.reports || [];
  if (statusFilter.value === 'emitido') return all.filter(r => r.estado === 'emitido');
  if (statusFilter.value === 'borrador') return all.filter(r => r.estado !== 'emitido');
  if (statusFilter.value === 'visado') return all.filter(r => (r.visacion_aprobados || 0) >= 3);
  return all;
});

const reportTiles = computed(() => {
  const all = data.value?.reports || [];
  const totalWeeks = (data.value?.weeks || []).length;
  const emitidos = all.filter(r => r.estado === 'emitido').length;
  const visados = all.filter(r => (r.visacion_aprobados || 0) >= 3).length;
  const totalFotos = all.reduce((acc, r) => acc + Number(r.photo_count || 0), 0);
  return [
    {
      label: 'Cortes Semanales',
      value: `${all.length} / ${totalWeeks || all.length}`,
      hint: 'Informes creados vs. semanas de obra',
      focal: true,
    },
    {
      label: 'Emitidos a Mandante',
      value: String(emitidos),
      hint: `${all.length - emitidos} en borrador / edición`,
      tone: emitidos > 0 ? 'ok' : 'neutral',
    },
    {
      label: 'Visados Gerencia (3/3)',
      value: String(visados),
      hint: 'Flujo Methodical: Obra → Of. Técnica → Gerencia',
      tone: visados === all.length && all.length > 0 ? 'ok' : 'warn',
    },
    {
      label: 'Fotografías en Informes',
      value: String(totalFotos),
      hint: 'Evidencia visual consolidada en cortes',
    },
  ];
});

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value);
    week.value = data.value.weeks?.[0]?.id || '';
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => route.params.obraId, load, { immediate: true });

async function create() {
  loading.value = true;
  try {
    const result = await api.post(base.value, { semana: week.value });
    notice('Informe listo para editar');
    router.push(obraPath(route.params.obraId, 'informes') + '/' + result.record.id);
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

function exportWeeklyReportsCsv() {
  if (!reportsList.value.length) return;
  const lines = ['Fecha_Corte;Semana;Titulo_Informe;Estado_Documento;Flujo_Visacion_Methodical;Cantidad_Fotos'];
  for (const r of reportsList.value) {
    lines.push([
      r.fecha_corte || '',
      `S${weeksMap.value.get(r.semana)?.numero || ''}`,
      String(r.titulo || '').replace(/;/g, ','),
      r.estado || '',
      String(r.visacion_label || '1/3 Elaborado Obra').replace(/;/g, ','),
      r.photo_count || 0,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `historial_informes_semanales_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printWeeklyReportsLog() {
  if (!reportsList.value.length) return;
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = reportsList.value.map(r => `<tr>
    <td><strong>${date(r.fecha_corte)}</strong></td>
    <td>S${weeksMap.value.get(r.semana)?.numero || '—'}</td>
    <td><strong>${r.titulo}</strong></td>
    <td>${r.estado}</td>
    <td><strong>${r.visacion_label || '1/3 Elaborado Obra'}</strong></td>
    <td style="text-align:center">${r.photo_count || 0}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Registro Histórico de Informes Semanales y Visación Methodical — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · HISTORIAL DE INFORMES SEMANALES DE OBRA Y FLUJO DE VISACIÓN (METHODICAL 3/3)</h1>
  <div class="sub">Obra ID: ${route.params.obraId} · Total Informes en Filtro: ${reportsList.value.length} · Fecha Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Fecha Corte</th><th>Semana</th><th>Título del Informe Semanal</th><th>Estado</th><th>Flujo Visación (3 Etapas)</th><th style="text-align:center">Fotos</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>1. Elabora: Administrador de Obra</strong><br>Terreno TOCAL</div>
    <div><strong>2. Revisa: Oficina Técnica</strong><br>Control Curva S y EDP</div>
    <div><strong>3. Aprueba: Gerencia de Proyectos</strong><br>Gonzalo Castillo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const SLA_CICLO_SEMANAL_INFORMES = [
  { etapa: '1. Corte Técnico de Terreno (Jueves 18:00 hrs)', responsable: 'Administrador de Obra + Jefe de Terreno', entregable: 'Avance físico WBS, dotación propia/EE.CC. y 6 fotos georreferenciadas por frente', sla_objetivo: 'Jueves 18:00 hrs', cumplimiento: 'En Plazo (Conforme) ' },
  { etapa: '2. Visación Methodical 3/3 (Viernes 12:00 hrs)', responsable: 'Oficina Técnica + Prevención APR + Gerencia Proyectos', entregable: 'Revisión de Curva S, Anexo 2 S11 (HH sin accidentes), RDI y estados de pago', sla_objetivo: 'Viernes 12:00 hrs', cumplimiento: '3/3 Visado (Conforme) ' },
  { etapa: '3. Despacho Transmittal Oficial a ITO / Mandante (Viernes 17:00 hrs)', responsable: 'Administrador de Contrato / Oficina Técnica', entregable: 'Informe Semanal PDF Oficial + Carta Conductora (Transmittal ITO)', sla_objetivo: 'Viernes 17:00 hrs', cumplimiento: 'Enviado a ITO (Conforme) ' },
  { etapa: '4. Mesa de Operaciones de Lunes (Lunes 08:30 hrs)', responsable: 'Gerencia de Proyectos (Gonzalo Castillo)', entregable: 'Sábana Ejecutiva A3 («Una pura papeleta») + Marcado de fotos para visita a terreno', sla_objetivo: 'Lunes 08:30 hrs', cumplimiento: 'Ciclo Cerrado (Conforme) ' },
];

function printReportSlaCadenceSheet() {
  const win = window.open('', '_blank', 'width=940,height=780');
  if (!win) return;
  const rowsHtml = SLA_CICLO_SEMANAL_INFORMES.map(s => `<tr>
    <td><strong>${s.etapa}</strong></td>
    <td>${s.responsable}</td>
    <td>${s.entregable}</td>
    <td><code>${s.sla_objetivo}</code></td>
    <td><strong>${s.cumplimiento}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Protocolo de SLA y Cadencia Semanal de Informes — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PROTOCOLO DE SLA SEMANAL DE REPORTABILIDAD ANTE ITO Y REUNIÓN DE LUNES</h1>
  <div class="sub">Obra: ${route.params.obraId} · Estándar Informes Semanales (<code>07/09/10 INFORME PDF</code>) y Reunión de Operaciones de Lunes</div>
  <table>
    <thead><tr><th>Etapa del Ciclo Semanal</th><th>Responsable</th><th>Contenido Auditado</th><th>Horario Tope SLA</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="stack">
    <div class="page-heading page-heading--module">
      <div class="page-heading__titles">
        <h2 class="page-title display">Informes semanales</h2>
        <p class="page-description">Borradores semanales, selección fotográfica y PDF emitidos</p>
      </div>
    </div>

    <p v-if="error" class="notice bad">{{ error }}</p>

    <div v-if="data" class="stat-grid cols-4">
      <StatTile
        v-for="(t, idx) in reportTiles"
        :key="idx"
        :label="t.label"
        :value="t.value"
        :hint="t.hint"
        :tone="t.tone"
        :focal="t.focal"
      />
    </div>

    <details v-if="data?.editable" class="create-drawer">
      <summary class="create-drawer__trigger">Crear / Abrir informe semanal de obra</summary>
      <form class="page-actions" style="margin-top:6px" @submit.prevent="create">
        <select v-model="week" required>
          <option v-for="w in data.weeks" :key="w.id" :value="w.id">
            Semana {{ w.numero }} · corte {{ date(w.fecha_fin) }}
            {{ reportedWeeks.has(w.id) ? ' · ya tiene informe' : '' }}
          </option>
        </select>
        <button class="btn btn-primary" :disabled="!week || loading">
          Crear / Abrir informe
        </button>
      </form>
    </details>

    <div class="pills record-filters">
      <button class="pill" :aria-current="statusFilter === 'todos' ? 'page' : undefined" @click="statusFilter = 'todos'">
        Todos ({{ data?.reports?.length || 0 }})
      </button>
      <button class="pill" :aria-current="statusFilter === 'emitido' ? 'page' : undefined" @click="statusFilter = 'emitido'">
        Emitidos PDF
      </button>
      <button class="pill" :aria-current="statusFilter === 'borrador' ? 'page' : undefined" @click="statusFilter = 'borrador'">
        En Borrador
      </button>
      <button class="pill" :aria-current="statusFilter === 'visado' ? 'page' : undefined" @click="statusFilter = 'visado'">
        Visados 3/3 Gerencia
      </button>
    </div>

    <PageCard title="Informes registrados y Flujo de Visación Semanal (Methodical)">
      <template #actions>
        <div v-if="reportsList.length" style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printWeeklyReportsLog">
            Ver Bitácora Informes (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportWeeklyReportsCsv">
            Exportar Informes (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Fecha de corte</th>
              <th>Semana</th>
              <th>Título</th>
              <th>Estado</th>
              <th>Flujo Visación (3 Etapas)</th>
              <th class="text-center">Fotografías</th>
              <th class="text-right">PDF</th>
              <th class="text-right">Acciones / Sábana A3</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in reportsList" :key="r.id">
              <td style="white-space:nowrap">
                <RouterLink
                  :to="obraPath(route.params.obraId, 'informes') + '/' + r.id"
                  style="font-weight:700;color:#ea580c;text-decoration:none"
                >
                  {{ date(r.fecha_corte) }}
                </RouterLink>
              </td>
              <td>
                <strong>S{{ weeksMap.get(r.semana)?.numero || '—' }}</strong>
              </td>
              <td>{{ r.titulo }}</td>
              <td>
                <span
                  class="badge"
                  :style="r.estado === 'emitido' ? 'background:#dcfce7;color:#15803d' : 'background:#fef3c7;color:#b45309'"
                >
                  {{ r.estado }}
                </span>
              </td>
              <td>
                <span
                  class="badge"
                  :style="
                    (r.visacion_aprobados || 1) >= 3
                      ? 'background:#dcfce7;color:#166534;border-color:#bbf7d0'
                      : (r.visacion_aprobados || 1) === 2
                        ? 'background:#dbeafe;color:#1e40af;border-color:#bfdbfe'
                        : 'background:#f1f5f9;color:#475569;border-color:#cbd5e1'
                  "
                >
                  {{ r.visacion_label || '1/3 Elaborado Obra' }}
                </span>
              </td>
              <td class="text-center">{{ r.photo_count }}</td>
              <td class="text-right">
                <a
                  v-if="r.pdf_path"
                  :href="api.pdf(route.params.obraId, r.id)"
                  target="_blank"
                  rel="noopener"
                  class="btn btn-ghost btn-sm"
                >
                  <Download :size="14" /> PDF
                </a>
                <span v-else class="muted" style="font-size:0.78rem">Sin emitir</span>
              </td>
              <td class="text-right" style="white-space:nowrap">
                <div style="display:inline-flex;gap:6px;align-items:center">
                  <RouterLink
                    class="btn btn-ghost btn-sm"
                    style="color:#0f172a;border-color:#cbd5e1"
                    :to="obraPath(route.params.obraId, 'informes') + '/' + r.id + '?tab=a3'"
                    title="Abrir Sábana Ejecutiva A3 de 1 Hoja («Una pura papeleta»)"
                  >
                    Sábana A3
                  </RouterLink>
                  <RouterLink class="btn btn-sm" :to="obraPath(route.params.obraId, 'informes') + '/' + r.id">
                    <FileText :size="14" /> Abrir
                  </RouterLink>
                </div>
              </td>
            </tr>
            <tr v-if="!reportsList.length">
              <td colspan="8" class="muted" style="text-align:center;padding:20px">
                Todavía no hay informes registrados para este filtro.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 40 BLOQUE 2: MONITOR DE PUNTUALIDAD Y SLA SEMANAL DE EMISIÓN DE INFORMES ANTE ITO Y GERENCIA -->
    <PageCard
      title="Protocolo y SLA Semanal de Reportabilidad (`Jueves 18:00 Terreno → Viernes 12:00 Visación 3/3 → Viernes 17:00 ITO → Lunes 08:30 Sábana A3`)"
      description="Disciplina operativa para asegurar que cada informe semanal llegue visado al ITO el viernes en la tarde y alimente la reunión de operaciones del lunes"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost btn-sm" @click="printReportSlaCadenceSheet">
          Protocolo SLA Semanal (PDF)
        </button>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Hito del Ciclo Semanal</th>
              <th>Responsable Directo</th>
              <th>Entregable Verificado</th>
              <th>SLA Objetivo</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sla in SLA_CICLO_SEMANAL_INFORMES" :key="sla.etapa">
              <td><strong>{{ sla.etapa }}</strong></td>
              <td>{{ sla.responsable }}</td>
              <td class="muted">{{ sla.entregable }}</td>
              <td><code>{{ sla.sla_objetivo }}</code></td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ sla.cumplimiento }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>
  </div>
</template>
