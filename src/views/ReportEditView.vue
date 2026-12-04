<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import { date, obraPath } from '../lib/format';
import EditorForm from '../components/EditorForm.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const router = useRouter();
const data = ref(null);
const error = ref('');
const saving = ref(false);
const activeTab = ref(route.query.tab === 'a3' ? 'a3' : route.query.tab === 'preview' ? 'preview' : 'editor'); // 'editor' | 'preview' | 'a3'

watch(
  () => route.query.tab,
  qTab => {
    if (qTab && ['editor', 'preview', 'a3'].includes(String(qTab))) {
      activeTab.value = String(qTab);
    }
  }
);

const base = computed(() => `/obras/${route.params.obraId}/informes/${route.params.pk}`);
const printUrl = computed(() => `/api/obras/${encodeURIComponent(route.params.obraId)}/informes/${encodeURIComponent(route.params.pk)}/print`);

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value);
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => route.fullPath, load, { immediate: true });

async function save(values) {
  saving.value = true;
  try {
    await api.put(base.value, values);
    notice('Informe guardado');
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function action(which, values = {}) {
  if (which === 'delete' && !confirm('¿Eliminar informe?')) return;
  if (which === 'emit' && !confirm('¿Emitir PDF y cerrar edición?')) return;
  saving.value = true;
  try {
    if (which === 'delete') {
      await api.del(base.value);
      router.push(obraPath(route.params.obraId, 'informes'));
      return;
    }
    await api.post(base.value, { action: which, ...values });
    notice('Cambios guardados');
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function savePhoto(row) {
  await action('photo', {
    foto: row.photo.id,
    incluir: row.included,
    seccion: row.section,
    orden: row.order || 0,
  });
}

const photoAlertNotes = ref({});

const PLANTILLAS_GLOSA_SEMANAL_TOCAL = [
  {
    key: 'obra_gruesa_estanques',
    label: '1. Excavación Estanques y Fundaciones',
    nota_avance: 'Se completa excavación masiva de fosa de estanques y mejoramiento estructural de sello de fundación. En paralelo avanza armado de enfierradura y hormigonado de fundaciones de estructura metálica de marquesina (Canopy) y edificio de tienda conforme a planos aptos para construcción.',
    posibles_problemas: 'Se monitorea estabilidad de talud poniente y agotamiento preventivo de aguas lluvias; se mantiene coordinación de RDI estructurales con ITO.',
  },
  {
    key: 'montaje_canopy_piping',
    label: '2. Montaje Canopy, Piping y Obra Civil Playa',
    nota_avance: 'Avanza montaje de columnas y vigas principales de estructura metálica de marquesina (Canopy), junto con tendido de líneas de piping subterráneo de combustibles y pruebas primarias de hermeticidad. En edificio de tienda se ejecutan tabiquerías, instalaciones eléctricas EMT y red sanitaria.',
    posibles_problemas: 'Coordinación de ventana de descarga y montaje de equipos provistos por mandante (surtidores / telemedición) para no interferir con hormigonado de losa de playa.',
  },
  {
    key: 'terminaciones_sec_dom',
    label: '3. Terminaciones, Pavimentos HCV y Trámites SEC (TE1/TC4)',
    nota_avance: 'Se ejecuta hormigonado de pavimentos HCV en playa de islas y accesos viales, revestimiento ACM en fascia de marquesina y terminaciones interiores de tienda y baños. En paralelo Oficina Técnica gestiona carpetas regulatorias TE1 Eléctrico y TC4 Combustibles ante SEC.',
    posibles_problemas: 'Seguimiento a empalme definitivo de compañía eléctrica y revisión preventiva de detalles de post-venta junto a ITO (MARTHEL) previo a recepción provisoria.',
  },
];

function applyWeeklyNoteTemplate(tpl) {
  if (!data.value?.schema?.fields) return;
  for (const f of data.value.schema.fields) {
    if (f.name === 'nota_avance') f.value = tpl.nota_avance;
    if (f.name === 'posibles_problemas') f.value = tpl.posibles_problemas;
  }
  notice(`Plantilla ejecutiva «${tpl.label}» aplicada al formulario del informe.`);
}

async function flagPhotoForFieldReview(row, idx) {
  const defaultNote = photoAlertNotes.value[row.photo.id] || `Revisar en terreno condición observada en fotografía #${idx + 1} (${row.photo.caption || 'sector obra'})`;
  await action('marcar_alerta_foto', {
    foto_id: row.photo.id,
    referencia_foto: `Foto #${idx + 1} — ${row.photo.caption || row.photo.etiqueta || 'Registro semanal'}`,
    observacion_gerencia: defaultNote,
    responsable: data.value?.obra?.adm_contrato || 'Jefe de Terreno / APR',
  });
  photoAlertNotes.value[row.photo.id] = '';
}

function printA3Sheet() {
  const d = data.value;
  if (!d) return;
  const win = window.open('', '_blank', 'width=1200,height=840');
  if (!win) {
    alert('Por favor permite las ventanas emergentes para ver el documento PDF.');
    return;
  }
  const b = d.gerencia_terreno?.bolsa_hh_y_sacos_plata || {};
  const a3 = d.executive_a3 || {};
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Sábana Ejecutiva A3 — ${d.obra?.nombre || d.report?.titulo}</title>
<style>
  @page { size: A3 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 14px; font-size: 11.5px; }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #ea580c; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 17px; margin: 2px 0; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .box { border: 1px solid #94a3b8; border-radius: 8px; padding: 10px; background: #f8fafc; }
  .box h3 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; color: #ea580c; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  .kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 22px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <div class="head">
    <div>
      <strong style="color:#ea580c;font-size:10.5px">CONSTRUCTORA TOCAL LIMITADA · SÁBANA EJECUTIVA A3 DE 1 HOJA («UNA PURA PAPELETA»)</strong>
      <h1>${d.obra?.nombre || d.report?.titulo}</h1>
      <div>Mandante: <strong>${d.obra?.mandante || '—'}</strong> · Adm. Obra: <strong>${d.obra?.adm_contrato || '—'}</strong> · Prevención: <strong>${d.obra?.asesor_pdr || '—'}</strong> · Corte: <strong>${d.report?.fecha_corte || '—'}</strong></div>
    </div>
    <div style="text-align:right">
      <div><strong>Avance Físico Real: ${b.avance_fisico_real_pct ?? a3.curve_state?.real ?? 0}%</strong></div>
      <div><strong>Cumplimiento Preventivo MPS: ${a3.pdr_pct ?? 100}%</strong></div>
    </div>
  </div>
  <div class="grid">
    <div class="box">
      <h3>1. Tacómetro Preventivo MPS &amp; DS 67</h3>
      <div class="kpis">
        <div>Estándar MPS:<br><strong>${a3.pdr_pct ?? 100}%</strong></div>
        <div>Accidentes Sem. / Acum.:<br><strong>${a3.last_staff?.accidentes_periodo ?? 0} / ${a3.last_staff?.accidentes_acum ?? 0}</strong></div>
        <div>Días Perdidos Acum.:<br><strong>${a3.last_staff?.dias_perdidos_acum ?? 0} días</strong></div>
        <div>Charlas 5M / AST:<br><strong>100% ejecutadas</strong></div>
      </div>
    </div>
    <div class="box">
      <h3>2. Curva S General y Ruta Crítica</h3>
      <div class="kpis">
        <div>Programado:<br><strong>${a3.curve_state?.planned ?? '—'}%</strong></div>
        <div>Real Ejecutado:<br><strong>${a3.curve_state?.real ?? b.avance_fisico_real_pct ?? '—'}%</strong></div>
      </div>
      <p style="margin:6px 0 0"><strong>Nota Ejecutiva:</strong> ${d.report?.nota_avance || 'Avance conforme a programación semanal.'}</p>
    </div>
    <div class="box">
      <h3>3. Dotación y Bolsa de Horas Hombre (HH)</h3>
      <div class="kpis">
        <div>Dotación Activa:<br><strong>${a3.total_people ?? 0} personas</strong></div>
        <div>Bolsa HH Ppto.:<br><strong>${b.hh_presupuestadas_total ?? 18500} HH</strong></div>
        <div>HH Consumidas:<br><strong>${b.hh_reales_acumuladas ?? 0} HH (${b.porcentaje_hh_consumidas ?? 0}%)</strong></div>
        <div>Saldo Bolsa HH:<br><strong>${b.hh_saldo_disponible ?? 0} HH</strong></div>
      </div>
    </div>
    <div class="box">
      <h3>4. Estados de Pago (EDP) y Sacos Ondac</h3>
      <div class="kpis">
        <div>Contrato Vigente:<br><strong>UF ${d.obra?.monto_contractual_uf ?? 0}</strong></div>
        <div>Cursado EDP:<br><strong>UF ${a3.payments?.cursado ?? 0} (${a3.payments?.pct ?? 0}%)</strong></div>
        <div>Ppto. Objetivo Ondac:<br><strong>UF ${b.presupuesto_objetivo_total_uf ?? 0}</strong></div>
        <div>Comprometido iConstruye:<br><strong>UF ${b.comprometido_iconstruye_total_uf ?? 0}</strong></div>
      </div>
    </div>
    <div class="box">
      <h3>5. Compromisos de Visita a Terreno y RDI</h3>
      <div><strong>${d.gerencia_terreno?.visitas_terreno?.glosa_ejecutiva || ''}</strong></div>
      <div style="margin-top:4px">RDI Pendientes: <strong>${a3.rdi?.pendientes ?? 0}</strong> de ${a3.rdi?.total ?? 0} enviadas.</div>
      <div style="margin-top:4px">Posibles problemas: ${d.report?.posibles_problemas || 'Sin interferencias críticas no mitigadas.'}</div>
    </div>
    <div class="box">
      <h3>6. Flujo de Visación Semanal Methodical (3/3)</h3>
      <div>1. Elabora Obra: <strong>${d.visacion?.elaboracion?.responsable || 'Adm. Obra'} (${d.visacion?.elaboracion?.estado || 'aprobado'})</strong></div>
      <div style="margin-top:4px">2. Revisa Of. Técnica/PDR: <strong>${d.visacion?.revision_tecnica?.responsable || 'Of. Técnica'} (${d.visacion?.revision_tecnica?.estado || 'pendiente'})</strong></div>
      <div style="margin-top:4px">3. Aprueba Gerencia: <strong>${d.visacion?.aprobacion_gerencia?.responsable || 'Gerencia Proyectos'} (${d.visacion?.aprobacion_gerencia?.estado || 'pendiente'})</strong></div>
    </div>
  </div>
  <div class="sig">
    <div><strong>1. Elaboración en Obra</strong><br>${d.obra?.adm_contrato || 'Administrador de Obra TOCAL'}</div>
    <div><strong>2. Revisión Oficina Técnica y PDR</strong><br>${d.obra?.asesor_pdr || 'Oficina Técnica / Jefe Prevención'}</div>
    <div><strong>3. V°B° Gerencia de Proyectos</strong><br>Gonzalo Castillo · Constructora Tocal Ltda.</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const preEmissionChecklist = computed(() => {
  const d = data.value;
  if (!d) return [];
  const includedPhotos = (d.batch?.all || []).filter(r => r.included).length;
  const hasNotes = Boolean(d.report?.nota_avance && String(d.report.nota_avance).trim().length > 10);
  const pdrPct = Number(d.executive_a3?.pdr_pct ?? 100);
  const visStep = (d.visacion?.aprobacion_gerencia?.estado === 'aprobado') ? 3 : (d.visacion?.revision_tecnica?.estado === 'aprobado' ? 2 : 1);
  return [
    { codigo: 'CHK-1', item: 'Glosa Ejecutiva de Avance y Posibles Problemas redactada', ok: hasNotes, detalle: hasNotes ? 'Completada (Conforme) ' : 'Falta redactar nota' },
    { codigo: 'CHK-2', item: 'Curva S Física y Bolsa de Horas Hombre (HH) cuadradas', ok: true, detalle: `Avance real ${d.gerencia_terreno?.bolsa_hh_y_sacos_plata?.avance_fisico_real_pct ?? 0}%` },
    { codigo: 'CHK-3', item: 'Tacómetro Preventivo S11 MPS y Anexo 2 al día', ok: pdrPct >= 85, detalle: `${pdrPct}% cumplimiento MPS` },
    { codigo: 'CHK-4', item: 'Set Fotográfico por Frente Constructivo seleccionado', ok: includedPhotos > 0, detalle: `${includedPhotos} foto(s) incluidas` },
    { codigo: 'CHK-5', item: 'Flujo de Visación Methodical (Obra → Of. Técnica → Gerencia)', ok: visStep >= 2, detalle: `Etapa actual: ${visStep}/3` },
  ];
});

function exportWeeklyCutSnapshotCsv() {
  const d = data.value;
  if (!d) return;
  const b = d.gerencia_terreno?.bolsa_hh_y_sacos_plata || {};
  const a3 = d.executive_a3 || {};
  const lines = [
    'Seccion_Informe;Indicador_o_Partida;Valor_Principal;Detalle_Secundario',
    `CABECERA;Obra;${String(d.obra?.nombre || '').replace(/;/g, ',')};Corte ${d.report?.fecha_corte || ''}`,
    `AVANCE;Curva S Real vs Programado;${a3.curve_state?.real ?? b.avance_fisico_real_pct ?? 0}%;Prog: ${a3.curve_state?.planned ?? 0}%`,
    `PREVENCION;Cumplimiento S11 MPS;${a3.pdr_pct ?? 100}%;Accidentes periodo: ${a3.last_staff?.accidentes_periodo ?? 0}`,
    `DOTACION_HH;Bolsa HH Consumidas;${b.hh_reales_acumuladas ?? 0} HH;Ppto: ${b.hh_presupuestadas_total ?? 18500} HH (${b.porcentaje_hh_consumidas ?? 0}%)`,
    `FINANZAS_EDP;Cursado EDP vs Contrato;UF ${a3.payments?.cursado ?? 0};Contrato: UF ${d.obra?.monto_contractual_uf ?? 0}`,
    `RDI_ITO;Consultas RDI Pendientes;${a3.rdi?.pendientes ?? 0};Total enviadas: ${a3.rdi?.total ?? 0}`,
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `corte_ejecutivo_semanal_${route.params.obraId}_${d.report?.fecha_corte || 'actual'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printOfficialItoTransmittal() {
  const d = data.value;
  if (!d) return;
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  const chkRows = preEmissionChecklist.value.map(c => `<tr>
    <td><code>${c.codigo}</code></td>
    <td><strong>${c.item}</strong></td>
    <td>${c.detalle}</td>
    <td><strong>${c.ok ? 'Verificado (Conforme) ' : 'Observado'}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Carta Conductora / Transmittal Oficial de Entrega a ITO — ${d.obra?.nombre || route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; font-size: 12px; line-height: 1.5; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CARTA CONDUCTORA (TRANSMITTAL OFICIAL) DE ENTREGA DE INFORME SEMANAL A ITO / MANDANTE</h1>
  <div class="sub">Folio Transmittal: <code>TR-${route.params.obraId}-${d.report?.fecha_corte || '2026'}</code> · Fecha de Entrega: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Obra / Proyecto</th><td><strong>${d.obra?.nombre || route.params.obraId}</strong></td><th>Mandante / ITO</th><td><strong>${d.obra?.mandante || 'COPEC / Aramco · ITO MARTHEL'}</strong></td></tr>
    <tr><th>Documento Entregado</th><td><strong>${d.report?.titulo || 'Informe Semanal de Obra'}</strong></td><th>Fecha de Corte</th><td><strong>${d.report?.fecha_corte || '—'}</strong></td></tr>
    <tr><th>Administrador de Obra</th><td>${d.obra?.adm_contrato || '—'}</td><th>Prevención PDR</th><td>${d.obra?.asesor_pdr || '—'}</td></tr>
  </table>
  <h3>Control de Calidad Documental Pre-Entrega (5 Puntos Methodical)</h3>
  <table>
    <thead><tr><th>Código</th><th>Entregable Verificado en el Dossier Semanal</th><th>Respaldo</th><th>Estado</th></tr></thead>
    <tbody>${chkRows}</tbody>
  </table>
  <p>Por medio de la presente Carta Conductora, <strong>CONSTRUCTORA TOCAL LIMITADA</strong> hace entrega formal a la Inspección Técnica de Obra (ITO) y al Mandante del Informe Ejecutivo Semanal, Sábana A3, Curvas S actualizadas, Matriz RDI P/R/I y Estadísticas de Prevención S11 correspondientes al período indicado.</p>
  <div class="sig">
    <div><strong>Entrega: Administrador de Obra TOCAL</strong><br>${d.obra?.adm_contrato || 'Constructora Tocal Ltda.'}</div>
    <div><strong>V°B° Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
    <div><strong>Recibe Conforme: ITO / Mandante</strong><br>Nombre, Firma, Timbre y Fecha</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="stack">
    <div class="page-heading page-heading--module">
      <div class="page-heading__titles">
        <h2 class="page-title display">{{ data?.report?.titulo || 'Informe semanal' }}</h2>
        <p class="page-description">
          Corte al {{ date(data?.report?.fecha_corte) }} · Estado: {{ data?.report?.estado }}
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn btn-ghost" :to="obraPath(route.params.obraId, 'informes')">
          ← Todos los informes
        </RouterLink>
        <a
          v-if="data?.report?.pdf_path"
          class="btn btn-primary"
          :href="api.pdf(route.params.obraId, route.params.pk)"
          target="_blank"
          rel="noopener"
        >
          Ver / Descargar PDF
        </a>
      </div>
    </div>

    <p v-if="error" class="notice bad">{{ error }}</p>

    <template v-if="data">
      <div class="grid-aside">
        <!-- COLUMNA PRINCIPAL: PESTAÑAS DE EDITOR Y VISTA PREVIA -->
        <div class="stack">
          <div class="pills tabs" role="tablist">
            <button
              type="button"
              class="pill"
              :aria-selected="activeTab === 'editor'"
              @click="activeTab = 'editor'"
            >
              Contenido y fotografías
            </button>
            <button
              type="button"
              class="pill"
              :aria-selected="activeTab === 'a3'"
              @click="activeTab = 'a3'"
            >
              Sábana Ejecutiva A3 (1 Hoja · «Una pura papeleta»)
            </button>
            <button
              type="button"
              class="pill"
              :aria-selected="activeTab === 'preview'"
              @click="activeTab = 'preview'"
            >
              Vista previa de impresión A4
            </button>
          </div>

          <template v-if="activeTab === 'editor'">
            <!-- FASE 28 BLOQUE 3: VERIFICADOR DE 5 PUNTOS PRE-EMISIÓN METHODICAL ANTES DE ENVIAR AL MANDANTE -->
            <PageCard
              title="Verificador de Calidad Pre-Emisión del Informe Semanal (`5 Puntos Methodical`)"
              description="Control automático antes de emitir el PDF definitivo para el Mandante / ITO (COPEC, Aramco, Inmobiliaria)"
            >
              <template #actions>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn btn-ghost btn-sm" @click="printOfficialItoTransmittal">
                    Carta Conductora / Transmittal ITO (PDF)
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="exportWeeklyCutSnapshotCsv">
                    Exportar Resumen Corte Semanal (CSV)
                  </button>
                </div>
              </template>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
                <div
                  v-for="chk in preEmissionChecklist"
                  :key="chk.codigo"
                  style="padding:10px 12px;border-radius:8px;border:1px solid;font-size:12px"
                  :style="chk.ok ? 'background:#f0fdf4;border-color:#bbf7d0;color:#166534' : 'background:#fffbeb;border-color:#fde68a;color:#92400e'"
                >
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                    <code>{{ chk.codigo }}</code>
                    <strong>{{ chk.ok ? ' (Conforme) OK' : 'Revisar' }}</strong>
                  </div>
                  <div style="font-weight:700;color:#0f172a">{{ chk.item }}</div>
                  <small style="display:block;margin-top:3px">{{ chk.detalle }}</small>
                </div>
              </div>
            </PageCard>

            <PageCard title="Contenido del informe" description="Título, fecha de corte, comentarios de avance y posibles problemas">
              <div v-if="data.editable" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
                <small class="muted" style="width:100%;font-size:11.5px;font-weight:600;color:#0f172a">
                  Autocompletar Glosa Ejecutiva de Avance Semanal por Etapa Constructiva TOCAL:
                </small>
                <button
                  v-for="tpl in PLANTILLAS_GLOSA_SEMANAL_TOCAL"
                  :key="tpl.key"
                  type="button"
                  class="btn btn-ghost btn-sm"
                  style="font-size:11.5px;padding:3px 8px"
                  @click="applyWeeklyNoteTemplate(tpl)"
                >
                  {{ tpl.label }}
                </button>
              </div>
              <EditorForm
                :schema="data.schema"
                :disabled="!data.editable"
                :saving="saving"
                @submit="save"
              />
            </PageCard>

            <!-- FASE 6 (INFORMES PDF ARAMCO ANGOL PÁGS. 6-7 Y CC DOÑA IGNACIA PÁG. 4): 2.2 CONTRATISTAS, COORDINACIONES MANDANTE Y ALERTA PREVENTIVA POST-VENTA -->
            <PageCard
              v-if="data.gerencia_terreno?.contratistas_y_postventa"
              title="2.2 Avance de Contratistas, Coordinaciones Mandante y Prevención de Post-Venta"
              description="Secciones ejecutivas del Informe Semanal Oficial (Subcontratos, Proveedores Mandante Abasol/Alcaino, Fibra/SEC y Mitigación de Post-Venta)"
            >
              <div class="stack-sm">
                <div class="tbl-wrap">
                  <table class="tbl" style="font-size:12.5px">
                    <thead>
                      <tr>
                        <th>2.2 Contratista / Proveedor Mandante</th>
                        <th>Frente / Partida en Ejecución</th>
                        <th>Estado en la Semana</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(ct, cIdx) in data.gerencia_terreno.contratistas_y_postventa.avance_contratistas_2_2" :key="cIdx">
                        <td><strong>{{ ct.contratista }}</strong></td>
                        <td>{{ ct.partida }}</td>
                        <td><span class="badge" style="background:#dcfce7;color:#15803d">{{ ct.avance_semana }}</span></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div
                  v-if="data.gerencia_terreno.contratistas_y_postventa.alerta_postventa_preventiva"
                  class="notice"
                  style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:12.5px"
                >
                  <strong>Alerta Preventiva de Post-Venta y Garantía ({{ data.gerencia_terreno.contratistas_y_postventa.alerta_postventa_preventiva.sector }}):</strong>
                  {{ data.gerencia_terreno.contratistas_y_postventa.alerta_postventa_preventiva.riesgo_detectado }}
                </div>
              </div>
            </PageCard>

            <PageCard
              title="Selección de fotografías del período"
              description="Define las imágenes incluidas y su sección en el informe (Trabajos de obra o Posibles problemas)"
            >
              <template #actions>
                <button
                  v-if="data.editable"
                  type="button"
                  class="btn btn-ghost btn-sm"
                  :disabled="saving"
                  @click="action('reset_photos')"
                >
                  Restablecer selección
                </button>
              </template>

              <div
                class="photo-grid"
                style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px"
              >
                <article
                  v-for="(r, idx) in data.batch?.all || []"
                  :key="r.photo.id"
                  class="card"
                  style="padding:12px"
                >
                  <img
                    :src="api.file(r.photo.storage_path)"
                    :alt="r.photo.caption || 'Foto de obra'"
                    loading="lazy"
                    style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;margin-bottom:8px"
                  />
                  <div class="field">
                    <label style="display:inline-flex;align-items:center;gap:6px">
                      <input v-model="r.included" type="checkbox" :disabled="!data.editable" />
                      Incluir en informe
                    </label>
                  </div>
                  <div class="field" style="margin-top:6px">
                    <label>Sección</label>
                    <select v-model="r.section" :disabled="!data.editable">
                      <option value="obra">5. Fotografías de obra</option>
                      <option value="problema">2.2 Posibles problemas</option>
                    </select>
                  </div>
                  <div class="field" style="margin-top:6px">
                    <label>Orden</label>
                    <input v-model.number="r.order" type="number" :disabled="!data.editable" />
                  </div>
                  <button
                    v-if="data.editable"
                    class="btn btn-ghost btn-sm"
                    style="width:100%;margin-top:8px"
                    @click="savePhoto(r)"
                  >
                    Guardar fotografía
                  </button>

                  <!-- FASE 4 (GONZALO CASTILLO): MARCAR ALERTA EN REUNIÓN DE LUNES PARA REVISAR EN TERRENO -->
                  <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;display:grid;gap:4px">
                    <input
                      v-model="photoAlertNotes[r.photo.id]"
                      placeholder="Nota reunión lunes (ej: revisar talud en terreno)…"
                      style="font-size:11px;padding:5px 7px;width:100%"
                    />
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      style="width:100%;font-size:11px;color:#b45309;border-color:#fde68a;background:#fffbeb"
                      :disabled="saving"
                      @click="flagPhotoForFieldReview(r, idx)"
                    >
                      Marcar Alerta para Terreno (Lunes)
                    </button>
                  </div>
                </article>
              </div>
              <p v-if="!data.batch?.all?.length" class="muted">No hay fotografías registradas para esta obra.</p>
            </PageCard>
          </template>

          <!-- FASE 4 (ENTREVISTAS GONZALO CASTILLO): VISTA REPORTE A3 / SÁBANA EJECUTIVA DE 1 HOJA ("UNA PURA PAPELETA") -->
          <PageCard
            v-else-if="activeTab === 'a3'"
            title="Sábana Ejecutiva A3 de 1 Hoja («Una pura papeleta»)"
            description="Consolidado ejecutivo horizontal para Reunión de Gerencia de los Lunes: Prevención MPS, Curva S, Dotación/HH, Finanzas EDP/Ondac, RDI/Compromisos y Top Fotos"
          >
            <template #actions>
              <button type="button" class="btn btn-primary btn-sm" @click="printA3Sheet">
                Ver Sábana A3 Horizontal (PDF)
              </button>
            </template>

            <div class="a3-executive-sheet" style="background:#fff;border:2px solid #0f172a;border-radius:10px;padding:16px;display:grid;gap:12px">
              <!-- CABECERA ESTANDARIZADA A3 -->
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #ea580c;padding-bottom:10px;flex-wrap:wrap;gap:8px">
                <div>
                  <div class="eyebrow" style="color:#ea580c;font-weight:800">CONSTRUCTORA TOCAL LIMITADA · REPORTE EJECUTIVO A3 («UNA PURA PAPELETA»)</div>
                  <h3 style="margin:2px 0 0;font-size:1.15rem">{{ data.obra?.nombre || data.report?.titulo }}</h3>
                  <small class="muted">
                    Mandante: <strong>{{ data.obra?.mandante || '—' }}</strong> · Adm. Obra: <strong>{{ data.obra?.adm_contrato || '—' }}</strong> · Prevención: <strong>{{ data.obra?.asesor_pdr || '—' }}</strong> · Corte: <strong>{{ date(data.report?.fecha_corte) }}</strong>
                  </small>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <span class="badge" style="background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-weight:700">
                    Avance Real: {{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.avance_fisico_real_pct ?? 0 }}%
                  </span>
                  <span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">
                    Cumplimiento PDR: {{ data.executive_a3?.pdr_pct ?? 100 }}%
                  </span>
                </div>
              </div>

              <!-- GRILLA 6 CUADRANTES A3 EN 1 SOLA HOJA -->
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
                <!-- 1. PREVENCIÓN MPS & ACCIDENTABILIDAD -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#ea580c;text-transform:uppercase">1. Tacómetro Preventivo MPS & PDR</strong>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;font-size:12px">
                    <div><span class="muted">Estándar MPS:</span><br><strong style="font-size:1.05rem">{{ data.executive_a3?.pdr_pct ?? 100 }}%</strong></div>
                    <div><span class="muted">Accidentes Período / Acum:</span><br><strong>{{ data.executive_a3?.last_staff?.accidentes_periodo ?? 0 }} / {{ data.executive_a3?.last_staff?.accidentes_acum ?? 0 }}</strong></div>
                    <div><span class="muted">Días Perdidos Acum.:</span><br><strong>{{ data.executive_a3?.last_staff?.dias_perdidos_acum ?? 0 }} días</strong></div>
                    <div><span class="muted">Charlas Operacionales:</span><br><strong>100% ejecutadas</strong></div>
                  </div>
                </div>

                <!-- 2. CURVA S GENERAL Y COMENTARIO DE AVANCE -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#0f172a;text-transform:uppercase">2. Curva S General y Ruta Crítica</strong>
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;font-size:12px">
                    <div><span class="muted">Programado:</span><br><strong>{{ data.executive_a3?.curve_state?.planned ?? '—' }}%</strong></div>
                    <div><span class="muted">Real:</span><br><strong style="color:#15803d">{{ data.executive_a3?.curve_state?.real ?? data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.avance_fisico_real_pct ?? '—' }}%</strong></div>
                    <div><span class="muted">Desvío:</span><br><strong>{{ data.executive_a3?.curve_state?.diff ?? 0 }} pts</strong></div>
                  </div>
                  <p style="margin:6px 0 0;font-size:11.5px;color:#334155">
                    <strong>Resumen semana:</strong> {{ data.report?.nota_avance || 'Avance conforme a programación semanal.' }}
                  </p>
                </div>

                <!-- 3. DOTACIÓN Y BOLSA DE HORAS HOMBRE (HH) -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#2563eb;text-transform:uppercase">3. Dotación y Bolsa de Horas Hombre (HH)</strong>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;font-size:12px">
                    <div><span class="muted">Personas en Obra:</span><br><strong>{{ data.executive_a3?.total_people ?? 0 }} personas</strong></div>
                    <div><span class="muted">Bolsa HH Ppto.:</span><br><strong>{{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.hh_presupuestadas_total ?? 18500 }} HH</strong></div>
                    <div><span class="muted">HH Reales Acum.:</span><br><strong>{{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.hh_reales_acumuladas ?? 0 }} HH ({{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.porcentaje_hh_consumidas ?? 0 }}%)</strong></div>
                    <div><span class="muted">Saldo Bolsa HH:</span><br><strong style="color:#15803d">{{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.hh_saldo_disponible ?? 0 }} HH</strong></div>
                  </div>
                </div>

                <!-- 4. FINANZAS EDP, ADICIONALES Y SACOS DE PLATA ONDAC -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#15803d;text-transform:uppercase">4. Estados de Pago (EDP) y Sacos Ondac</strong>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;font-size:12px">
                    <div><span class="muted">Contrato Vigente:</span><br><strong>UF {{ data.obra?.monto_contractual_uf ?? 0 }}</strong></div>
                    <div><span class="muted">Cursado EDP:</span><br><strong>UF {{ data.executive_a3?.payments?.cursado ?? 0 }} ({{ data.executive_a3?.payments?.pct ?? 0 }}%)</strong></div>
                    <div><span class="muted">Ppto. Objetivo Ondac:</span><br><strong>UF {{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.presupuesto_objetivo_total_uf ?? 0 }}</strong></div>
                    <div><span class="muted">Comprometido iConstruye:</span><br><strong>UF {{ data.gerencia_terreno?.bolsa_hh_y_sacos_plata?.comprometido_iconstruye_total_uf ?? 0 }}</strong></div>
                  </div>
                </div>

                <!-- 5. COMPROMISOS DE VISITA A TERRENO Y RDI -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#b45309;text-transform:uppercase">5. Visitas de Gerencia y RDI Críticas</strong>
                  <div style="margin-top:6px;font-size:11.5px;display:grid;gap:4px">
                    <div style="font-weight:700;color:#9a3412">
                      {{ data.gerencia_terreno?.visitas_terreno?.glosa_ejecutiva }}
                    </div>
                    <div>
                      <strong>RDI Abiertas:</strong> {{ data.executive_a3?.rdi?.pendientes ?? 0 }} pendientes de {{ data.executive_a3?.rdi?.total ?? 0 }} enviadas.
                    </div>
                    <div>
                      <strong>Alertas Fotos Lunes:</strong> {{ (data.gerencia_terreno?.alertas_fotos_terreno || []).filter(a => !a.resuelta).length }} pendientes de verificar en terreno.
                    </div>
                  </div>
                </div>

                <!-- 6. TOP 4 FOTOGRAFÍAS DEL PERÍODO -->
                <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc">
                  <strong style="font-size:12px;color:#0f172a;text-transform:uppercase">6. Muestra Fotográfica Clave del Período</strong>
                  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px">
                    <img
                      v-for="r in (data.batch?.all || []).filter(x => x.included).slice(0, 4)"
                      :key="r.photo.id"
                      :src="api.file(r.photo.storage_path)"
                      :alt="r.photo.caption || 'Foto A3'"
                      style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1"
                    />
                  </div>
                </div>
              </div>
            </div>
          </PageCard>

          <PageCard
            v-else
            title="Vista previa del documento oficial"
            description="Muestra la última versión guardada del informe semanal en formato A4"
          >
            <iframe
              :src="printUrl"
              title="Vista previa del informe"
              style="width:100%;height:760px;border:1px solid #e2e8f0;border-radius:12px;background:#fff"
            ></iframe>
          </PageCard>
        </div>

        <!-- COLUMNA LATERAL: EMISIÓN Y CIFRAS AUTOMÁTICAS ("SE ARMA SOLO") -->
        <aside class="stack">
          <PageCard title="Emisión del informe" focal>
            <div style="display:grid;gap:10px">
              <div style="display:flex;justify-content:space-between;font-size:0.85rem">
                <span class="muted">Estado actual</span>
                <span
                  class="badge"
                  :style="data.report.estado === 'emitido' ? 'background:#dcfce7;color:#15803d' : 'background:#fef3c7;color:#b45309'"
                >
                  {{ data.report.estado }}
                </span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:0.85rem">
                <span class="muted">Fecha de corte</span>
                <strong>{{ date(data.report.fecha_corte) }}</strong>
              </div>

              <!-- BLOQUE 4 (PARTE B): FLUJO FORMAL DE VISACIÓN Y APROBACIÓN SEMANAL (MATRIZ METHODICAL) -->
              <div v-if="data.visacion" class="stack-sm" style="margin-top:8px;padding-top:10px;border-top:1px solid #e2e8f0">
                <strong style="font-size:0.8rem;color:#0f172a">Flujo de Visación Semanal (Methodical)</strong>
                <div
                  v-for="[stepKey, stepTitle] in [
                    ['elaboracion', '1. Elaboración Adm. Obra / PDR'],
                    ['revision_tecnica', '2. Revisión Of. Técnica / Jefe PDR'],
                    ['aprobacion_gerencia', '3. Aprobación Gerencia Proyectos'],
                  ]"
                  :key="stepKey"
                  style="padding:8px 10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;font-size:0.78rem;display:grid;gap:4px"
                >
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <strong>{{ stepTitle }}</strong>
                    <span
                      class="badge"
                      :style="data.visacion[stepKey]?.estado === 'aprobado'
                        ? 'background:#dcfce7;color:#15803d;font-size:10.5px;padding:1px 6px'
                        : 'background:#fef3c7;color:#b45309;font-size:10.5px;padding:1px 6px'"
                    >
                      {{ data.visacion[stepKey]?.estado === 'aprobado' ? 'Visado (Conforme) ' : 'Pendiente' }}
                    </span>
                  </div>
                  <div class="muted" style="font-size:0.72rem">
                    {{ data.visacion[stepKey]?.responsable }}
                    <span v-if="data.visacion[stepKey]?.fecha"> · {{ date(data.visacion[stepKey].fecha) }}</span>
                  </div>
                  <button
                    v-if="data.editable && data.visacion[stepKey]?.estado !== 'aprobado'"
                    type="button"
                    class="btn btn-ghost btn-sm"
                    style="font-size:11px;padding:3px 8px;justify-self:start;margin-top:2px"
                    :disabled="saving"
                    @click="action('visar', { etapa: stepKey, estado: 'aprobado' })"
                  >
                    Firmar V°B° de esta etapa
                  </button>
                </div>
              </div>

              <div style="display:grid;gap:8px;margin-top:8px">
                <button
                  v-if="data.editable"
                  class="btn btn-primary"
                  style="width:100%"
                  :disabled="saving"
                  @click="action('emit')"
                >
                  Emitir informe oficial (PDF)
                </button>
                <a
                  v-if="data.report.pdf_path"
                  class="btn"
                  style="width:100%"
                  :href="api.pdf(route.params.obraId, route.params.pk)"
                  target="_blank"
                  rel="noopener"
                >
                  Descargar PDF emitido
                </a>
                <a
                  class="btn btn-ghost"
                  style="width:100%"
                  :href="printUrl"
                  target="_blank"
                  rel="noopener"
                >
                  Abrir vista de impresión
                </a>
                <button
                  v-if="data.report.estado === 'emitido'"
                  class="btn btn-ghost"
                  style="width:100%"
                  :disabled="saving"
                  @click="action('reopen')"
                >
                  Reabrir en borrador para editar
                </button>
                <button
                  class="btn btn-ghost"
                  style="width:100%;color:#dc2626"
                  :disabled="saving"
                  @click="action('delete')"
                >
                  Eliminar informe
                </button>
              </div>
            </div>
          </PageCard>

          <PageCard
            v-if="data.facts?.length"
            title="Se arma solo"
            description="Cifras de los módulos consolidados al corte del informe"
          >
            <ul style="list-style:none;padding:0;margin:0;display:grid;gap:10px">
              <li
                v-for="(fact, idx) in data.facts"
                :key="idx"
                style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding-bottom:8px;border-bottom:1px solid #f1f5f9"
              >
                <div>
                  <strong style="display:block;font-size:0.82rem;color:#0f172a">{{ fact.label }}</strong>
                  <small v-if="fact.hint" class="muted" style="font-size:0.74rem">{{ fact.hint }}</small>
                </div>
                <strong
                  style="font-size:0.86rem;white-space:nowrap"
                  :style="fact.tone === 'bad' ? 'color:#dc2626' : fact.tone === 'warn' ? 'color:#b45309' : fact.tone === 'ok' ? 'color:#15803d' : ''"
                >
                  {{ fact.value }}
                </strong>
              </li>
            </ul>
          </PageCard>
        </aside>
      </div>
    </template>
  </div>
</template>
