<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, ref, watch } from 'vue';
import { documentsApi } from '../services/documentsApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';

const props = defineProps({ empresaId: String, canCreate: Boolean, canEdit: Boolean });
const types = ref([]), cargos = ref([]), obras = ref([]), rules = ref([]);
const loading = ref(false), saving = ref(false), error = ref(''), message = ref('');
const empty = () => ({tipo_documento_id:'', cargo_id:'', obra_id:'', obligatorio:true, activo:true});
const form = ref(empty());
const filterCargoId = ref('');
const filterObraId = ref('');
let requestId = 0;

const KITS_DOCUMENTALES_TOCAL = [
  {
    key: 'base_hombre_nuevo',
    badge: 'Carpeta Base Obligatoria (Todos los Cargos)',
    titulo: 'Kit Hombre Nuevo / Defensa Art. 184 CT (5 Pilares)',
    cargosRef: 'Todos los trabajadores (Jornal, Maestro, Capataz, Administrativo)',
    documentos: [
      'Contrato de Trabajo / Anexo Vigente',
      'Cédula de Identidad / Permiso Trabajo',
      'Inducción ODI / Hombre Nuevo (DS 44)',
      'Recepción Reglamento Interno (RIOHS)',
      'Registro de Entrega de EPP (Certificado ISP)',
      'Certificado de Afiliación AFP y Salud',
    ],
  },
  {
    key: 'altura_estructura',
    badge: 'Trabajo en Altura / Canopy EDS',
    titulo: 'Kit Montaje Estructural, Marquesina y Andamios',
    cargosRef: 'Maestro Primera, Carpintero, Enfierrador, Montajista',
    documentos: [
      'Examen Ocupacional Altura Física ACHS (Vigencia 1 año)',
      'Difusión Firmada PTS Trabajo en Altura y Uso de Arnés',
      'Check-list Pre-Operacional de Arnés y Cabo de Vida',
    ],
  },
  {
    key: 'maquinaria_izaje',
    badge: 'Maquinaria Pesada / Izaje',
    titulo: 'Kit Operador de Retroexcavadora, Grúa y Rigger',
    cargosRef: 'Operador de Maquinaria, Chofer, Rigger',
    documentos: [
      'Licencia de Conducir Municipal Clase D / A4 Vigente',
      'Examen Psicosensotécnico Riguroso ACHS (Vigencia 1 año)',
      'Difusión PTS Excavaciones, Zanjas e Izaje de Estanques',
    ],
  },
  {
    key: 'especialistas_sec_soldador',
    badge: 'Especialistas SEC / Piping Combustibles',
    titulo: 'Kit Eléctrico Autorizado SEC y Soldador Calificado',
    cargosRef: 'Eléctrico de Obra, Soldador Piping, Gásfiter',
    documentos: [
      'Licencia Instalador Eléctrico SEC / Calificación Soldador API-ASME',
      'Difusión PTS Trabajos en Caliente y Riesgo Eléctrico Provisorio',
      'Examen Ocupacional Espacios Confinados / Humos Metálicos',
    ],
  },
];

const available = computed(() => types.value.filter(t => t.activo && t.categoria === 'trabajador'));
const typeName = id => types.value.find(t => t.id === id)?.nombre || 'Tipo no disponible';
const cargoName = id => id ? (cargos.value.find(c => String(c.id) === String(id))?.nombre || id) : 'Todos los cargos';
const obraName = id => id ? (obras.value.find(o => String(o.id) === String(id))?.nombre || id) : 'Todas las obras';
const ordered = computed(() =>
  rules.value.filter(r => {
    if (!types.value.some(t => t.id === r.tipo_documento_id && t.categoria === 'trabajador')) return false;
    if (filterCargoId.value && String(r.cargo_id || '') !== String(filterCargoId.value)) return false;
    if (filterObraId.value && String(r.obra_id || '') !== String(filterObraId.value)) return false;
    return true;
  })
);
async function load() {
  const company = props.empresaId, seq = ++requestId;
  types.value=[]; cargos.value=[]; obras.value=[]; rules.value=[];
  error.value=''; message.value=''; form.value=empty();
  if (!company) return;
  loading.value=true;
  const results = await Promise.allSettled([
    documentsApi.types(company), documentsApi.requirements(company),
    workforceApi.cargos(company), worksApi.list(),
  ]);
  if (seq !== requestId || company !== props.empresaId) return;
  if (results.some(r => r.status === 'rejected')) error.value = results.filter(r=>r.status==='rejected').map(r=>r.reason?.message||'Error de carga').join(' · ');
  if (results[0].status === 'fulfilled') types.value=results[0].value;
  if (results[1].status === 'fulfilled') rules.value=results[1].value;
  if (results[2].status === 'fulfilled') cargos.value=results[2].value;
  if (results[3].status === 'fulfilled') obras.value=results[3].value.results || [];
  loading.value=false;
}
watch(() => props.empresaId, load, {immediate:true});
async function create() {
  if (!props.canCreate || saving.value || !props.empresaId) return;
  const company=props.empresaId;
  saving.value=true; error.value=''; message.value='';
  try {
    if (rules.value.some(r => r.activo && r.tipo_documento_id === form.value.tipo_documento_id && String(r.cargo_id||'') === form.value.cargo_id && String(r.obra_id||'') === form.value.obra_id)) {
      throw new Error('Ya existe una regla activa para este tipo, cargo y obra.');
    }
    await documentsApi.createRequirement(company, {
      tipo_documento_id:form.value.tipo_documento_id,
      cargo_id:form.value.cargo_id || null,
      obra_id:form.value.obra_id || null,
      obligatorio:form.value.obligatorio,
      activo:true,
    });
    if (company !== props.empresaId) return;
    await load(); message.value='Requisito creado.';
  } catch(e) { if (company===props.empresaId) error.value=e.message; }
  finally { saving.value=false; }
}
async function update(rule, changes) {
  if (!props.canEdit || saving.value) return;
  const company=props.empresaId;
  saving.value=true; error.value=''; message.value='';
  try {
    await documentsApi.updateRequirement(company, rule.id, changes);
    if (company !== props.empresaId) return;
    await load(); message.value='Requisito actualizado.';
  } catch(e) { if (company===props.empresaId) error.value=e.message; }
  finally { saving.value=false; }
}

function exportRequirementsCsv() {
  if (!ordered.value.length) return;
  const lines = ['Documento_Exigido;Cargo_Objetivo;Obra_Objetivo;Exigencia;Estado'];
  for (const r of ordered.value) {
    lines.push([
      String(typeName(r.tipo_documento_id)).replace(/;/g, ','),
      String(cargoName(r.cargo_id)).replace(/;/g, ','),
      String(obraName(r.obra_id)).replace(/;/g, ','),
      r.obligatorio ? 'Obligatorio' : 'Opcional',
      r.activo ? 'Activo' : 'Inactivo',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `matriz_requisitos_documentales_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printRequirementsMatrixReport() {
  if (!ordered.value.length) return;
  const win = window.open('', '_blank', 'width=920,height=840');
  if (!win) return;
  const rowsHtml = ordered.value.map(r => `<tr>
    <td><strong>${typeName(r.tipo_documento_id)}</strong></td>
    <td>${cargoName(r.cargo_id)}</td>
    <td>${obraName(r.obra_id)}</td>
    <td><strong>${r.obligatorio ? 'Obligatorio' : 'Opcional'}</strong></td>
    <td>${r.activo ? 'Activo (Conforme) ' : 'Inactivo'}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Requisitos Documentales por Cargo y Obra — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE REQUISITOS DOCUMENTALES POR CARGO Y OBRA (${ordered.value.length} REGLAS)</h1>
  <div class="sub">Estándar S11 COPEC / Aramco · Descriptores Oficiales de Cargo TOCAL · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Documento Exigido</th><th>Cargo Objetivo</th><th>Obra / Faena</th><th>Carácter</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe de Recursos Humanos</strong><br>Iván Gajardo · Casa Matriz Linares</div>
    <div><strong>Jefe Depto. Prevención PDR</strong><br>Alejandro Nilo</div>
    <div><strong>Gerencia de Operaciones</strong><br>Mario Poblete Álvarez</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="stack" style="min-width:0">
    <details v-if="canCreate" class="create-drawer">
      <summary class="create-drawer__trigger">Crear nuevo requisito documental</summary>
      <form @submit.prevent="create">
        <div class="rules-grid">
          <label>Tipo documental
            <select v-model="form.tipo_documento_id" required><option value="">Selecciona un tipo</option><option v-for="t in available" :key="t.id" :value="t.id">{{ t.nombre }}</option></select>
          </label>
          <label>Cargo
            <select v-model="form.cargo_id"><option value="">Todos los cargos</option><option v-for="c in cargos" :key="c.id" :value="String(c.id)">{{ c.nombre }}</option></select>
          </label>
          <label>Obra
            <select v-model="form.obra_id"><option value="">Todas las obras</option><option v-for="o in obras" :key="o.id" :value="String(o.id)">{{ o.nombre }}</option></select>
          </label>
          <label class="rule-checkbox"><input v-model="form.obligatorio" type="checkbox" /> Obligatorio</label>
        </div>
        <p class="muted">Esta pantalla configura requisitos para trabajadores; los documentos de empresa y equipos tienen sus propios flujos.</p>
        <button class="btn" type="submit" :disabled="saving || !available.length">{{ saving ? 'Guardando…' : 'Crear requisito' }}</button>
      </form>
    </details>

    <section class="card rules-card">
      <h2>Perfiles y Kits de Exigencia Documental TOCAL (DS 44 / Estándar S11 COPEC-Aramco)</h2>
      <p class="muted">
        Referencia oficial de carpetas exigidas en terreno según los <strong>12 Descriptores de Cargo TOCAL</strong> y el protocolo de Prevención de Riesgos (Alejandro Nilo).
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:10px;margin-top:10px">
        <div
          v-for="kit in KITS_DOCUMENTALES_TOCAL"
          :key="kit.key"
          style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc"
        >
          <div style="font-size:11px;font-weight:700;color:#ea580c;margin-bottom:2px">{{ kit.badge }}</div>
          <strong style="font-size:13px;color:#0f172a;display:block">{{ kit.titulo }}</strong>
          <small class="muted" style="display:block;margin:3px 0 6px;font-size:11.5px">Aplica a: {{ kit.cargosRef }}</small>
          <ul style="margin:0;padding-left:16px;font-size:11.5px;color:#334155;line-height:1.45">
            <li v-for="doc in kit.documentos" :key="doc">{{ doc }}</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="card rules-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
        <div>
          <h2 style="margin:0">Requisitos documentales por cargo y obra ({{ ordered.length }})</h2>
          <p class="muted" style="margin:4px 0 0">Define qué evidencias se solicitan a los trabajadores. Una regla sin cargo aplica a todos los cargos; sin obra, a todas las obras.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <select v-model="filterCargoId" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:12.5px">
            <option value="">Filtrar cargo: Todos</option>
            <option v-for="c in cargos" :key="c.id" :value="String(c.id)">{{ c.nombre }}</option>
          </select>
          <select v-model="filterObraId" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:12.5px">
            <option value="">Filtrar obra: Todas</option>
            <option v-for="o in obras" :key="o.id" :value="String(o.id)">{{ o.nombre }}</option>
          </select>
          <button v-if="ordered.length" type="button" class="btn btn-ghost btn-sm" @click="printRequirementsMatrixReport">
            Ver Matriz (PDF)
          </button>
          <button v-if="ordered.length" type="button" class="btn btn-ghost btn-sm" @click="exportRequirementsCsv">
            Exportar CSV
          </button>
        </div>
      </div>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <p v-if="message" role="status" class="success">{{ message }}</p>
      <p v-if="loading">Cargando requisitos…</p>
      <template v-else>
        <p v-if="!ordered.length">Aún no hay requisitos configurados para trabajadores.</p>
        <div v-else class="rules-scroll"><table class="rules-table">
          <thead><tr><th>Documento</th><th>Cargo</th><th>Obra</th><th>Exigencia</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody><tr v-for="r in ordered" :key="r.id">
            <td>{{ typeName(r.tipo_documento_id) }}</td><td>{{ cargoName(r.cargo_id) }}</td><td>{{ obraName(r.obra_id) }}</td>
            <td>{{ r.obligatorio ? 'Obligatorio' : 'Opcional' }}</td><td>{{ r.activo ? 'Activo' : 'Inactivo' }}</td>
            <td><div v-if="canEdit" class="rule-actions">
              <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="update(r,{obligatorio:!r.obligatorio})">{{ r.obligatorio ? 'Hacer opcional' : 'Hacer obligatorio' }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="update(r,{activo:!r.activo})">{{ r.activo ? 'Desactivar' : 'Activar' }}</button>
            </div></td>
          </tr></tbody>
        </table></div>
      </template>
      <button type="button" class="btn btn-ghost" :disabled="loading" @click="load">Actualizar</button>
    </section>
  </div>
</template>

<style scoped>
.rules-card{padding:20px}.muted{color:#697386;font-size:13px}.error{color:#b91c1c}.success{color:#166534}.rules-scroll{overflow-x:auto}.rules-table{width:100%;border-collapse:collapse;font-size:13px}.rules-table th,.rules-table td{padding:10px 8px;text-align:left;border-bottom:1px solid #e1e4e8}.rule-actions{display:flex;gap:4px;flex-wrap:wrap}.rules-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}.rules-grid label{display:flex;flex-direction:column;gap:5px}.rules-grid select{width:100%;min-width:0;padding:9px}.rules-grid .rule-checkbox{flex-direction:row;align-items:center}@media(max-width:780px){.rules-grid{grid-template-columns:1fr}}
</style>
