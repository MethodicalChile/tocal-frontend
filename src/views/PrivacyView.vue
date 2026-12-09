<script setup>
// Privacidad y datos personales (Ley 19.628 / 21.719): derechos, portabilidad, solicitudes y matriz de conservación.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { h, onMounted, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Download, Printer, ShieldCheck } from '@lucide/vue';
import PageHeader from '@/components/app/PageHeader.vue';
import { api } from '../lib/api';
import { daysFrom, fecha, fechaHoy } from '../lib/format';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { printLogoSvg, PRINT_LOGO_CSS } from '@/components/brand/printLogo';
import { renderInPdfViewer } from '@/lib/pdfViewer';

const rows = ref([]);
const adminRows = ref([]);
const canManage = ref(false);
const kind = ref('acceso');
const detail = ref('');
const error = ref('');
const busy = ref(false);
const loading = ref(true);

const KINDS = [
  ['acceso', 'Acceso'],
  ['rectificacion', 'Rectificación'],
  ['supresion', 'Supresión'],
  ['oposicion', 'Oposición'],
  ['portabilidad', 'Portabilidad'],
  ['bloqueo', 'Bloqueo'],
];
const kindLabel = v => Object.fromEntries(KINDS)[v] || v || '—';

const STATUS = {
  pendiente: ['Pendiente', 'warn'],
  recibida: ['Recibida', 'warn'],
  revision: ['En revisión', 'warn'],
  en_revision: ['En revisión', 'warn'],
  resuelta: ['Resuelta', 'ok'],
  cerrada: ['Cerrada', 'neutral'],
  rechazada: ['Rechazada con fundamento', 'bad'],
};
const statusPill = estado => h(StatusPill, { label: STATUS[estado]?.[0] || estado || 'Sin estado', tone: STATUS[estado]?.[1] || 'neutral' });

const PRESETS = [
  ['acceso', 'Carpeta laboral y preventiva', 'Solicito copia íntegra de mi carpeta laboral, contratos, anexos por hito, registros de inducción ODI/PTS y entregas de EPP.'],
  ['rectificacion', 'Domicilio o correo de notificación', 'Solicito rectificar mi domicilio particular, teléfono y correo electrónico de notificación DT (Ley N.º 21.327) en mi ficha Tocal.'],
  ['portabilidad', 'Acreditaciones y cursos', 'Solicito portabilidad electrónica de mis certificados de capacitación, charlas PTS y acreditaciones de obra.'],
];

// Texto fijo del frontend, no validado por asesoría legal: va con la etiqueta MATRIZ_ESTADO hasta que lo entregue el backend.
const MATRIZ_ESTADO = 'Criterio interno · pendiente de validación legal';
const MATRIZ = [
  {
    documento: 'Contrato de trabajo, anexos por hito (T.OBRA/TICM) y liquidaciones',
    plazo: '5 años desde término de relación laboral',
    fundamento: 'Art. 510 Código del Trabajo / Fiscalización Dirección del Trabajo',
    regla: 'Bloqueo de supresión mientras exista plazo de prescripción laboral vigente',
  },
  {
    documento: 'Finiquito ratificado y declaración Registro de Deudores de Pensión (Ley 21.389)',
    plazo: '5 años mínimo (respaldo de poder liberatorio)',
    fundamento: 'Art. 177 Código del Trabajo y Ley N.º 14.908 / N.º 21.389',
    regla: 'Conservación íntegra como prueba de pago de indemnización Ley 21.122',
  },
  {
    documento: 'Defensa judicial Art. 184 CT (ODI, RIOHS, PTS, EPP y exámenes)',
    plazo: '5 años (accidentes del trabajo) / hasta 15–30 años (enfermedades profesionales)',
    fundamento: 'Art. 184 Código del Trabajo · Art. 79 Ley N.º 16.744 · DS N.º 44',
    regla: 'Excepción legal de supresión: respaldo obligatorio de debida diligencia empresarial',
  },
  {
    documento: 'Vigilancia epidemiológica MINSAL (PLANESI, PREXOR, RUVS, TMERT)',
    plazo: '10 a 30 años según protocolo MINSAL / ACHS',
    fundamento: 'DS N.º 594 y protocolos de vigilancia epidemiológica MINSAL / SEREMI',
    regla: 'Conservación reservada con control de acceso estricto (dato sensible de salud)',
  },
  {
    documento: 'Certificados F30, F30-1 y respaldos de subcontratistas',
    plazo: '5 años desde cierre contractual de la obra',
    fundamento: 'Art. 183-A a 183-E Código del Trabajo (responsabilidad subsidiaria/solidaria)',
    regla: 'Respaldo obligatorio ante reclamaciones laborales de trabajadores de subcontratos',
  },
];

const ownColumns = [
  { accessorKey: 'created_at', header: 'Fecha', meta: { mono: true, csv: r => fecha(r.created_at) }, cell: ({ row }) => fecha(row.original.created_at) },
  { id: 'tipo', accessorFn: r => kindLabel(r.tipo), header: 'Derecho' },
  { accessorKey: 'detalle', header: 'Detalle', cell: ({ row }) => h('span', { class: 'line-clamp-2 min-w-48 whitespace-normal', title: row.original.detalle || '' }, row.original.detalle || '—') },
  { id: 'estado', accessorFn: r => STATUS[r.estado]?.[0] || r.estado, header: 'Estado', cell: ({ row }) => statusPill(row.original.estado) },
  { accessorKey: 'closed_at', header: 'Cierre', meta: { mono: true, csv: r => fecha(r.closed_at) }, cell: ({ row }) => (row.original.closed_at ? fecha(row.original.closed_at) : '—') },
];

// Plazo legal de respuesta: 30 días corridos desde la recepción (prorrogable una vez).
const PLAZO_DIAS = 30;
const OPEN = new Set(['pendiente', 'recibida', 'revision', 'en_revision']);
function plazoDe(r) {
  if (!r.created_at) return null;
  const d = new Date(r.created_at);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + PLAZO_DIAS);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dias = daysFrom(iso);
  return { iso, dias, abierta: OPEN.has(r.estado) };
}

async function load() {
  try {
    const res = await api.get('/privacidad/solicitudes');
    rows.value = res.results || [];
    canManage.value = Boolean(res.can_manage);
    adminRows.value = res.admin_results || [];
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await api.post('/privacidad/solicitudes', { tipo: kind.value, detalle: detail.value });
    detail.value = '';
    toast.success('Solicitud registrada. Se revisará tu identidad y el alcance antes de responder.');
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}

async function updateStatus(item, estado) {
  busy.value = true;
  error.value = '';
  try {
    await api.patch(`/privacidad/solicitudes/${encodeURIComponent(item.id)}`, { estado });
    toast.success(`Solicitud marcada como ${(STATUS[estado]?.[0] || estado).toLowerCase()}.`);
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}

function saveBlob(content, type, filename) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
const today = () => new Date().toISOString().slice(0, 10);

async function downloadPortability(format) {
  busy.value = true;
  error.value = '';
  try {
    const pkg = await api.get('/privacidad/portabilidad');
    if (format === 'json') {
      saveBlob(JSON.stringify(pkg, null, 2), 'application/json;charset=utf-8', `portabilidad_datos_tocal_${today()}.json`);
    } else {
      const lines = [
        'Seccion;Campo;Valor;Detalle;Fecha',
        `Titular;Nombre;${pkg.titular?.nombre || ''};${pkg.titular?.email || ''};${pkg.generado_en || ''}`,
      ];
      for (const f of pkg.fichas_laborales_y_prevencion || []) {
        lines.push(`Ficha Laboral;${f.empresa};${f.nombres} ${f.apellido_paterno};RUT: ${f.rut || 'Reservado'};Activo: ${f.activo ? 'Si' : 'No'}`);
        for (const a of f.asignaciones_obra || []) lines.push(`Asignacion Obra;${a.obra_nombre};${a.cargo};Obra ${a.obra_id};${a.fecha_inicio || ''}`);
        for (const d of f.documentos_laborales || []) lines.push(`Documento;${d.tipo_documento};${d.estado};Vence: ${d.fecha_vencimiento || '—'};${d.fecha_emision || ''}`);
        for (const c of f.capacitaciones_y_pts || []) lines.push(`Capacitacion / PTS;${c.curso_o_pts};${c.estado};Relator: ${c.relator || '—'};${c.fecha_realizacion || ''}`);
        for (const e of f.entregas_epp || []) lines.push(`Entrega EPP;${e.elemento};x${e.cantidad};Firmado: ${e.firmado_recepcion ? 'Si' : 'No'};${e.fecha_entrega || ''}`);
      }
      saveBlob('﻿' + lines.join('\n'), 'text/csv;charset=utf-8', `portabilidad_datos_tocal_${today()}.csv`);
    }
    toast.success(`Copia de tus datos descargada en ${format.toUpperCase()}.`);
  } catch (e) {
    error.value = e.message || 'No fue posible generar el archivo de portabilidad.';
  } finally {
    busy.value = false;
  }
}

function exportMatrixCsv() {
  const clean = s => String(s || '').replace(/;/g, ',');
  const lines = [clean(MATRIZ_ESTADO), 'Categoria_Documental;Plazo_Conservacion;Fundamento_Normativo;Criterio_Ante_Supresion'];
  for (const m of MATRIZ) lines.push([m.documento, m.plazo, m.fundamento, m.regla].map(clean).join(';'));
  saveBlob('﻿' + lines.join('\n'), 'text/csv;charset=utf-8', `matriz_conservacion_legal_tocal_${today()}.csv`);
}

function printMatrix() {
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const body = MATRIZ.map(m => `<tr><td>${esc(m.documento)}</td><td>${esc(m.plazo)}</td><td>${esc(m.fundamento)}</td><td>${esc(m.regla)}</td></tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Matriz de conservación legal</title>
<style>body{font-family:Arial,sans-serif;color:#1a1a1a;margin:28px;font-size:11.5px}h1{font-size:15px;margin:0 0 4px}p{color:#3a3936;margin:0 0 12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #8a877f;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f3f1ec}${PRINT_LOGO_CSS}\x3c/style>\x3c/head><body>
${printLogoSvg()}
<h1>Constructora Tocal Ltda. · Matriz de conservación documental y privacidad</h1>
<p>${MATRIZ_ESTADO}. Plazos de conservación frente a solicitudes de supresión. Emitida el ${fechaHoy()}.</p>
<table><thead><tr><th>Categoría documental</th><th>Plazo de conservación</th><th>Fundamento</th><th>Criterio ante supresión</th></tr></thead><tbody>${body}</tbody></table>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <article class="flex w-full max-w-[960px] flex-col gap-10 pb-12 text-sm leading-relaxed text-fg-2 [&_p]:max-w-[68ch]">
    <header class="flex flex-col gap-2">
      <PageHeader title="Privacidad y datos personales" :icon="ShieldCheck" domain="personas" />
      <p class="pt-2">
        Desde aquí puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo
        sobre los datos que Tocal trata de ti, según la Ley 19.628 reformada por la Ley 21.719.
      </p>
      <p class="text-muted-foreground">
        Una solicitud no se resuelve de forma automática. Se revisa tu identidad, el alcance de lo pedido y las
        obligaciones legales de conservación laboral y de seguridad (Código del Trabajo, Ley 16.744 y DS 44).
      </p>
    </header>

    <ErrorState v-if="error" :message="error" @retry="load" />

    <section aria-labelledby="priv-portabilidad" class="flex flex-col gap-3">
      <h2 id="priv-portabilidad" class="text-base font-semibold text-fg">Descargar una copia de tus datos</h2>
      <p>
        Incluye tu cuenta, fichas laborales, asignaciones de obra, documentos, capacitaciones y PTS, y entregas de EPP.
        El archivo JSON es estructurado; el CSV se abre en Excel.
      </p>
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" :disabled="busy" @click="downloadPortability('json')">
          <Download aria-hidden="true" />
          Descargar JSON
        </Button>
        <Button variant="outline" :disabled="busy" @click="downloadPortability('csv')">
          <Download aria-hidden="true" />
          Descargar CSV
        </Button>
      </div>
    </section>

    <section aria-labelledby="priv-solicitud" class="flex flex-col gap-3">
      <h2 id="priv-solicitud" class="text-base font-semibold text-fg">Registrar una solicitud</h2>
      <div class="flex flex-col gap-1.5">
        <span class="text-xs font-medium text-muted-foreground">Usar un texto de ejemplo</span>
        <div class="flex flex-wrap gap-2">
          <Button v-for="[tipo, label, texto] in PRESETS" :key="label" variant="outline" size="sm" @click="kind = tipo; detail = texto">
            {{ label }}
          </Button>
        </div>
      </div>
      <form class="flex flex-col gap-3" @submit.prevent="submit">
        <div class="flex flex-col gap-1.5">
          <Label for="priv-tipo">Tipo de solicitud</Label>
          <NativeSelect id="priv-tipo" v-model="kind" :options="KINDS" class="w-full sm:w-64" />
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="priv-detalle">Descripción</Label>
          <Textarea id="priv-detalle" v-model="detail" maxlength="1000" rows="5" placeholder="Describe la información involucrada" aria-describedby="priv-detalle-hint" />
          <span id="priv-detalle-hint" class="text-xs text-muted-foreground tabular-nums">{{ detail.length }} de 1.000 caracteres</span>
        </div>
        <div>
          <Button type="submit" :disabled="busy">Enviar solicitud</Button>
        </div>
      </form>
    </section>

    <section aria-labelledby="priv-mias" class="flex flex-col gap-3">
      <h2 id="priv-mias" class="text-base font-semibold text-fg">Tus solicitudes</h2>
      <DataTable
        :columns="ownColumns"
        :data="rows"
        :loading="loading"
        loading-text="Cargando tus solicitudes"
        :searchable="false"
        :column-toggle="false"
        :exportable="false"
        caption="Tus solicitudes de derechos"
        empty-title="No has registrado solicitudes"
      />
    </section>

    <section v-if="canManage" aria-labelledby="priv-admin" class="flex flex-col gap-3">
      <h2 id="priv-admin" class="text-base font-semibold text-fg">Solicitudes de titulares</h2>
      <p>
        Visible para el encargado de privacidad. El plazo de respuesta es de 30 días corridos, prorrogable una vez.
        Si rechazas, deja el fundamento de conservación legal en la respuesta al titular.
      </p>
      <!-- Lista de filas apiladas: titular, derecho, estado y plazo, con la resolución debajo. -->
      <ul v-if="adminRows.length" class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card" aria-label="Solicitudes de titulares">
        <li v-for="r in adminRows" :key="r.id" class="flex flex-col gap-2 px-4 py-3">
          <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div class="flex min-w-0 flex-col">
              <span class="font-medium text-fg">{{ r.usuario_nombre || '—' }}</span>
              <span class="text-xs text-muted-foreground">{{ r.usuario_email }}</span>
            </div>
            <component :is="statusPill(r.estado)" />
          </div>
          <dl class="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1">
            <dt class="text-xs leading-5 text-muted-foreground">Derecho</dt>
            <dd class="text-fg">{{ kindLabel(r.tipo) }}</dd>
            <dt class="text-xs leading-5 text-muted-foreground">Detalle</dt>
            <dd class="text-fg-2">{{ r.detalle || '—' }}</dd>
            <dt class="text-xs leading-5 text-muted-foreground">Recibida</dt>
            <dd class="font-mono tabular-nums text-fg">{{ fecha(r.created_at) }}</dd>
            <template v-if="plazoDe(r)">
              <dt class="text-xs leading-5 text-muted-foreground">Plazo</dt>
              <dd>
                <span class="font-mono tabular-nums text-fg">{{ fecha(plazoDe(r).iso) }}</span>
                <span
                  v-if="plazoDe(r).abierta"
                  :class="['ml-2 text-xs', plazoDe(r).dias < 0 ? 'text-bad' : plazoDe(r).dias <= 5 ? 'text-warn' : 'text-muted-foreground']"
                >
                  {{ plazoDe(r).dias < 0 ? `vencido hace ${-plazoDe(r).dias} días` : plazoDe(r).dias === 0 ? 'vence hoy' : `quedan ${plazoDe(r).dias} días` }}
                </span>
              </dd>
            </template>
          </dl>
          <div class="flex flex-wrap gap-1">
            <Button v-if="r.estado !== 'revision' && r.estado !== 'en_revision'" size="xs" variant="ghost" :disabled="busy" @click="updateStatus(r, 'revision')">En revisión</Button>
            <Button v-if="r.estado !== 'resuelta'" size="xs" variant="outline" :disabled="busy" @click="updateStatus(r, 'resuelta')">Resuelta</Button>
            <Button v-if="r.estado !== 'rechazada'" size="xs" variant="ghost" class="text-bad hover:text-bad" :disabled="busy" @click="updateStatus(r, 'rechazada')">Rechazar</Button>
          </div>
        </li>
      </ul>
      <TocalLoader v-else-if="loading" variante="bloque" texto="Cargando solicitudes de titulares" />
      <p v-else class="rounded-lg border border-border bg-card px-4 py-6 text-center text-muted-foreground">No hay solicitudes de titulares.</p>
    </section>

    <section aria-labelledby="priv-matriz" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="priv-matriz" class="text-base font-semibold text-fg">Plazos de conservación</h2>
          <StatusPill tone="warn" :label="MATRIZ_ESTADO" />
        </div>
        <div class="flex gap-2">
          <Button variant="ghost" size="sm" @click="printMatrix">
            <Printer aria-hidden="true" />
            Imprimir PDF
          </Button>
          <Button variant="ghost" size="sm" @click="exportMatrixCsv">
            <Download aria-hidden="true" />
            Exportar CSV
          </Button>
        </div>
      </div>
      <p>
        Criterios internos levantados con Prevención de Riesgos y RR.HH. sobre cuánto tiempo conservar la evidencia
        ante fiscalizaciones de la DT, SEREMI, ACHS o tribunales cuando el titular pide su supresión. Los plazos y normas
        citados aún no han sido revisados por asesoría legal: no los uses como único fundamento para rechazar una solicitud.
      </p>
      <dl class="flex flex-col">
        <div v-for="m in MATRIZ" :key="m.documento" class="flex flex-col gap-1 border-t border-border py-3">
          <dt class="font-medium text-fg">{{ m.documento }}</dt>
          <dd class="flex flex-col gap-0.5">
            <span><span class="text-muted-foreground">Plazo:</span> {{ m.plazo }}</span>
            <span><span class="text-muted-foreground">Fundamento:</span> {{ m.fundamento }}</span>
            <span><span class="text-muted-foreground">Ante supresión:</span> {{ m.regla }}</span>
          </dd>
        </div>
      </dl>
    </section>
  </article>
</template>
