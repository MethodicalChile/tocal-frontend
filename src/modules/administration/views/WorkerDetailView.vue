<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, UserRound, Building2, BriefcaseBusiness, ShieldCheck } from 'lucide-vue-next';
import { state } from '../../../lib/state';
import { authorizationApi } from '../services/authorizationApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';
import { documentsApi } from '../services/documentsApi';
import WorkerDocumentsPanel from './WorkerDocumentsPanel.vue';

const route = useRoute();
const empresaId = computed(() => state.activeCompanyId);
const trabajadorId = computed(() => String(route.params.trabajadorId || ''));
const record = ref(null);
const assignments = ref([]);
const permissions = ref([]);
const loading = ref(false);
const error = ref('');

// Prevención: Habilitación, Capacitaciones y EPP (Etapa 9)
const habPreventiva = ref(null);
const trainings = ref([]);
const trainingTypes = ref([]);
const eppDeliveries = ref([]);
const eppCategories = ref([]);
const prevSaving = ref(false);
const prevFeedback = ref('');
const prevError = ref('');
const trainingForm = ref({ tipo_capacitacion_id: '', obra_id: '', fecha_realizacion: '', relator: '', calificacion: 100, aprobado: true, firmado_asistencia: true, estado: 'vigente', observaciones: '' });
const showQuizModal = ref(false);
const quizAnswers = ref([0, 0, 0]);

const activeQuizQuestions = computed(() => {
  const selected = trainingTypes.value.find(t => String(t.id) === String(trainingForm.value.tipo_capacitacion_id));
  const name = (selected?.nombre || '').toLowerCase();
  if (name.includes('altura') || name.includes('andamio')) {
    return [
      { q: '1. ¿A partir de qué altura se exige uso obligatorio de arnés de cuerpo completo con doble cabo de vida?', opts: ['Sobre 1,8 metros de altura (Correcta)', 'Solo sobre 5 metros', 'Solo cuando no hay casco'], correct: 0 },
      { q: '2. ¿Qué se debe verificar antes de subir a un andamio o plataforma de trabajo?', opts: ['Que tenga tarjeta verde de habilitación, barandas perimetrales y puntos de anclaje firmes (Correcta)', 'Que esté recién pintado', 'No requiere revisión previa'], correct: 0 },
      { q: '3. ¿Qué examen médico de mutualidad debe estar vigente para trabajar en altura física?', opts: ['Certificado de Aptitud para Altura Física vigente (Correcta)', 'Licencia clase D', 'Ninguno'], correct: 0 },
    ];
  }
  if (name.includes('eléctric') || name.includes('electric') || name.includes('tablero')) {
    return [
      { q: '1. ¿Qué debe hacer un trabajador si detecta una extensión eléctrica con cables expuestos o sin enchufe industrial?', opts: ['Retirarla de inmediato, informar al supervisor y verificar el código de colores del mes (Correcta)', 'Repararla con cinta adhesiva común', 'Seguir usándola con cuidado'], correct: 0 },
      { q: '2. ¿Quién está autorizado para intervenir tableros eléctricos provisorios en obra?', opts: ['Únicamente personal eléctrico autorizado SEC con bloqueo de energía (Correcta)', 'Cualquier jornal o maestro', 'El bodeguero'], correct: 0 },
      { q: '3. ¿Qué protección debe tener todo tablero eléctrico provisional en terreno?', opts: ['Protector diferencial, puesta a tierra, tapa cerrada y señalización de riesgo eléctrico (Correcta)', 'Solo un candado', 'Ninguna si es de baja tensión'], correct: 0 },
    ];
  }
  if (name.includes('caliente') || name.includes('soldadura') || name.includes('extintor')) {
    return [
      { q: '1. ¿Qué elemento de emergencia debe estar siempre presente en el punto de trabajo en caliente o soldadura?', opts: ['Extintor portátil operativo y certificado, más biombo o carpa ignífuga (Correcta)', 'Un balde con arena a 50 metros', 'Solo guantes de hilo'], correct: 0 },
      { q: '2. ¿Qué se debe despejar antes de usar esmeril angular o máquina de soldar?', opts: ['Todo material inflamable o combustible en el radio de proyección de chispas (Correcta)', 'Solo las herramientas manuales', 'Nada si es al aire libre'], correct: 0 },
      { q: '3. ¿Qué EPP específicos requiere el soldador además del kit básico?', opts: ['Careta de soldador, coleto/chaqueta de cuero, guantes mosqueteros y respirador para humos metálicos (Correcta)', 'Solo lentes transparentes', 'Tapones auditivos únicamente'], correct: 0 },
    ];
  }
  if (name.includes('minsal') || name.includes('sílice') || name.includes('silice') || name.includes('ruido')) {
    return [
      { q: '1. ¿Cómo se previene la exposición a polvo con sílice (Protocolo PLANESI) en corte o demolición?', opts: ['Humectación de la tarea, aspiración en origen y uso de respirador medio rostro con filtro P100 (Correcta)', 'Usando mascarilla de género o papel', 'Soplando el polvo con aire comprimido'], correct: 0 },
      { q: '2. ¿Cuándo es obligatorio usar protección auditiva según el protocolo PREXOR?', opts: ['Siempre que se operen o transite cerca de fuentes de ruido sobre 80 dB(A) (Correcta)', 'Solo cuando duele el oído', 'Nunca en exteriores'], correct: 0 },
      { q: '3. ¿Qué medidas exige el protocolo RUVS ante exposición solar directa?', opts: ['Uso de bloqueador solar FPS 50+, legionario/cubrenuca, manga larga, lentes UV e hidratación (Correcta)', 'Trabajar sin camisa', 'Solo usar casco'], correct: 0 },
    ];
  }
  return [
    { q: '1. ¿Qué debe hacer el trabajador antes de iniciar cualquier tarea crítica en terreno (DS 44)?', opts: ['Participar en la Charla de 5 Minutos / AST, conocer el PTS y verificar sus 5 EPP básicos (Correcta)', 'Empezar de inmediato sin avisar al capataz', 'Pedir permiso al bodeguero'], correct: 0 },
    { q: '2. ¿Qué derecho y obligación tiene el trabajador si detecta un riesgo grave e inminente para su vida?', opts: ['Detener la tarea e informar de inmediato a su supervisor directo y Prevención de Riesgos (Correcta)', 'Ocultar la condición para no atrasar la obra', 'Continuar trabajando sin EPP'], correct: 0 },
    { q: '3. ¿A quién debe informar de inmediato cualquier incidente o accidente del trabajo (Ley 16.744)?', opts: ['A su jefatura directa y al Experto en Prevención de Riesgos en la misma jornada (Correcta)', 'Avisar una semana después', 'No informarlo si parece leve'], correct: 0 },
  ];
});

function evaluateQuiz() {
  const qs = activeQuizQuestions.value;
  let hits = 0;
  qs.forEach((item, idx) => {
    if (Number(quizAnswers.value[idx]) === item.correct) hits++;
  });
  const score = Math.round((hits / qs.length) * 100);
  trainingForm.value.calificacion = score;
  trainingForm.value.aprobado = hits >= 2;
  const tag = `Prueba DS 44 (3 preguntas): ${hits}/${qs.length} correctas (${score}%)`;
  if (!trainingForm.value.observaciones.includes('Prueba DS 44')) {
    trainingForm.value.observaciones = trainingForm.value.observaciones
      ? `${trainingForm.value.observaciones} | ${tag}`
      : tag;
  } else {
    trainingForm.value.observaciones = tag;
  }
  showQuizModal.value = false;
}
const eppForm = ref({ categoria_id: '', descripcion_elemento: '', talla: '', cantidad: 1, fecha_entrega: '', firmado_recepcion: true });
const showQrCredential = ref(false);
const showPrintableActa = ref(false);
const showPrintableContract = ref(false);
const showPrintableFiniquito = ref(false);
const showPrintableLegalDefense = ref(false);
const showSignaturePad = ref(false);
const signatureCanvas = ref(null);
const workerSignatureDataUrl = ref('');
const signatureTimestamp = ref('');
let isDrawingSignature = false;

// Bloque 1: Ciclo Laboral, Contratos de Trabajo por Cargo, Descriptor de Cargo (2.2) y Finiquito Legal
const laborCycle = ref(null);
const companyCargos = ref([]);
const companyObras = ref([]);
const showCreateContractModal = ref(false);
const newContractForm = ref({
  cargo_id: '',
  cargo_nombre: '',
  obra_id: '',
  obra_nombre: '',
  tipo_contrato: 'por_obra',
  codigo_hito_obra: 'T.OBRA (Término de Obra)',
  fecha_ingreso: '',
  fecha_vencimiento_contrato: '',
  sueldo_base_clp: 780000,
  gratificacion_mensual_clp: 195000,
  colacion_clp: 65000,
  movilizacion_clp: 65000,
  afp: 'AFP Modelo',
  salud: 'FONASA',
  jornada: '44 horas semanales (Lunes a Viernes, Art. 22 Código del Trabajo / Ley 21.561)',
  banco: 'BancoEstado',
  tipo_cuenta: 'CuentaRUT / Vista',
  numero_cuenta: '',
  talla_calzado: '42',
  talla_camisa_geologo: 'L',
  talla_pantalon: '46',
  talla_guantes: 'L (9)',
  emergencia_nombre: '',
  emergencia_parentesco: '',
  emergencia_telefono: '',
});
const contractForm = ref({
  tipo_contrato: 'por_obra',
  cargo_nombre: '',
  obra_nombre: '',
  fecha_ingreso: '',
  fecha_vencimiento_contrato: '',
  sueldo_base_clp: 780000,
  gratificacion_mensual_clp: 195000,
  colacion_clp: 65000,
  movilizacion_clp: 65000,
  afp: 'AFP Modelo',
  salud: 'FONASA',
  jornada: '44 horas semanales (Lunes a Viernes, Art. 22 Código del Trabajo / Ley 21.561)',
  codigo_hito_obra: 'T.OBRA (Término de Obra)',
  emergencia_nombre: '',
  emergencia_parentesco: '',
  emergencia_telefono: '',
  banco: 'BancoEstado',
  tipo_cuenta: 'CuentaRUT / Vista',
  numero_cuenta: '',
  talla_calzado: '42',
  talla_camisa_geologo: 'L',
  talla_pantalon: '46',
  talla_guantes: 'L (9)',
  elegible_recontratacion: true,
});
const annexForm = ref({
  fecha_anexo: '',
  glosa_anexo: 'Prórroga de plazo y actualización de faena',
  nuevo_vencimiento: '',
});
const finiquitoForm = ref({
  causal: '159_5',
  fecha_termino: '',
  dias_vacaciones_tomados: 0,
  dias_trabajados_mes: 30,
  descuento_afc_clp: 0,
  otros_descuentos_clp: 0,
});

function formatClp(val) {
  const n = Math.round(Number(val || 0));
  return '$ ' + n.toLocaleString('es-CL');
}

function printAnexoCambioHito() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const win = window.open('', '_blank', 'width=860,height=880');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Anexo de Contrato / Cambio de Hito — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; font-size: 12.5px; line-height: 1.55; }
  h1 { font-size: 16px; text-align: center; text-transform: uppercase; margin-bottom: 18px; }
  .clause { margin-bottom: 12px; text-align: justify; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 56px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11.5px; }
\x3c/style>\x3c/head><body>
  <h1>ANEXO DE CONTRATO DE TRABAJO · MODIFICACIÓN DE HITO / PRÓRROGA DE FAENA</h1>
  <div class="clause">En <strong>Linares</strong>, a <strong>${new Date().toLocaleDateString('es-CL')}</strong>, entre <strong>CONSTRUCTORA TOCAL LTDA.</strong>, RUT N° <strong>76.022.955-5</strong>, representada legalmente por don <strong>JULIO ROBERT MATURANA</strong>, RUT N° <strong>10.210.758-6</strong>, ambos con domicilio en Fundo La Granja, Lote 10, Oficina B, comuna de Linares (correo electrónico: <code>constructora@tocal.cl</code>), en adelante "el Empleador", y don(ña) <strong>${nombre.value}</strong>, RUT N° <strong>${record.value?.rut || '—'}</strong>, en adelante "el Trabajador", se ha convenido el siguiente Anexo de Contrato de Trabajo:</div>
  <div class="clause"><strong>PRIMERO (Actualización de Hito Constructivo / Plazo):</strong> Las partes acuerdan modificar y/o prorrogar la vigencia del contrato vinculada a la obra <strong>${c.obra_nombre || 'Obra en Ejecución'}</strong>, pasando al hito constructivo <strong>${c.codigo_hito_obra || 'T.OBRA / TICM'}</strong> (${annexForm.value.glosa_anexo || 'Prórroga de plazo y actualización de faena'}), hasta el cumplimiento efectivo de dicha partida o el día <strong>${annexForm.value.nuevo_vencimiento || c.fecha_vencimiento_contrato || 'Término del Hito'}</strong>.</div>
  <div class="clause"><strong>SEGUNDO (Cargo y Remuneración):</strong> El Trabajador continuará desempeñando la función de <strong>${c.cargo_nombre || 'Maestro'}</strong>, percibiendo un sueldo base mensual de <strong>${formatClp(c.sueldo_base_clp)}</strong> más gratificación legal mensual con tope de 4,75 IMM, manteniéndose la regla de corte mensual de remuneraciones el <strong>día 25 de cada mes</strong>.</div>
  <div class="clause"><strong>TERCERO (Vigencia e Integridad):</strong> En todo lo no modificado por el presente instrumento, se mantienen plenamente vigentes las estipulaciones del contrato original, el Descriptor de Cargo (Ítem 2.2) y el Reglamento Interno de Orden, Higiene y Seguridad (RIOHS).</div>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>RUT: ${record.value?.rut || '—'}<br>Firma del Trabajador</div>
    <div><strong>p.p. CONSTRUCTORA TOCAL LTDA.</strong><br>RUT: 76.022.955-5<br>Don Julio Robert Maturana · Representante Legal</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printPazYSalvoBodega() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const win = window.open('', '_blank', 'width=860,height=840');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado Paz y Salvo de Bodega — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; font-size: 12px; }
  h1 { font-size: 15.5px; text-transform: uppercase; margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 48px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CERTIFICADO DE PAZ Y SALVO DE BODEGA DE OBRA (HERRAMIENTAS Y EPP)</h1>
  <div>Respaldo Cláusula de Custodia de Herramientas (<code>CONTRATO DE TRABAJO.doc</code>) y Descriptor Oficial <code>BODEGUERO DE OBRA.doc</code> previo a emisión de Finiquito.</div>
  <table>
    <tr><th>Trabajador</th><td><strong>${nombre.value}</strong></td><th>RUT</th><td>${record.value?.rut || '—'}</td></tr>
    <tr><th>Cargo en Obra</th><td>${c.cargo_nombre || '—'}</td><th>Obra / Faena</th><td><strong>${c.obra_nombre || '—'}</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>Ítem Verificado por Bodega de Obra</th><th>Condición de Recepción</th><th>Cargo Pendiente</th></tr></thead>
    <tbody>
      <tr><td>1. Herramientas eléctricas de cargo (Esmeril, Taladro, Extensiones con código color)</td><td>Devueltas conformes a Bodega</td><td>$ 0 (Sin deuda)</td></tr>
      <tr><td>2. Herramientas manuales y niveles / instrumentos asignados</td><td>Devueltos conformes a Bodega</td><td>$ 0 (Sin deuda)</td></tr>
      <tr><td>3. Arnés de seguridad, doble cabo de vida y accesorios de altura</td><td>Recepcionados en Bodega</td><td>$ 0 (Sin deuda)</td></tr>
      <tr><td>4. Candado de casillero vestidor DS 594 y credencial QR de obra</td><td>Entregados al cierre de faena</td><td>$ 0 (Sin deuda)</td></tr>
    </tbody>
  </table>
  <p>Por medio del presente certificado, Bodega de Obra acredita que el trabajador individualizado <strong>NO registra cargos ni deudas pendientes por pérdida o deterioro culpable de herramientas o equipos</strong>, quedando habilitado ante RR.HH. Casa Matriz Linares para la suscripción de su Finiquito Legal.</p>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>Firma del Trabajador</div>
    <div><strong>Bodeguero de Obra TOCAL</strong><br>Timbre y V°B° Paz y Salvo Bodega</div>
    <div><strong>Administrador de Obra / RR.HH.</strong><br>Autorización Cierre y Finiquito</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printExclusiveEppForm28() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  const rowsHtml = eppDeliveries.value.map((e, idx) => `<tr>
    <td style="text-align:center">${idx + 1}</td>
    <td><strong>${e.categoria_epp_nombre || e.categoria_nombre || e.elemento}</strong></td>
    <td>${e.talla || c.talla_calzado || 'Estándar'}</td>
    <td style="text-align:center"><strong>${e.cantidad || 1}</strong></td>
    <td>Certificado Calidad ISP Vigente (DS N° 18)</td>
    <td>${e.fecha_entrega || '—'}</td>
    <td>${e.firmado_recepcion ? ' (Conforme) Firmado Conforme' : 'Pendiente'}</td>
  </tr>`).join('') || '<tr><td colspan="7">Sin entregas registradas aún</td></tr>';
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Formulario Exclusivo de Entrega de EPP (Ítem 2.8 S11) — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · FORMULARIO EXCLUSIVO DE ENTREGA Y REPOSICIÓN DE EPP (ÍTEMS 2.8 Y 2.10 S11 MPS)</h1>
  <div class="sub">Art. 68 Ley N° 16.744 · Art. 53 DS N° 594 · Certificación de Calidad ISP DS N° 18 (<code>Hoja Respuestas a consultas S11</code>)</div>
  <table>
    <tr><th>Trabajador</th><td><strong>${nombre.value}</strong></td><th>RUT</th><td>${record.value?.rut || '—'}</td></tr>
    <tr><th>Cargo Oficial</th><td>${c.cargo_nombre || '—'}</td><th>Obra / Centro de Trabajo</th><td><strong>${c.obra_nombre || '—'}</strong></td></tr>
    <tr><th>Tallas Registradas (<code>Ficha Tocal</code>)</th><td colspan="3">Calzado Seguridad: <strong>${c.talla_calzado || '42'}</strong> · Camisa/Geólogo: <strong>${c.talla_camisa_geologo || 'L'}</strong> · Pantalón: <strong>${c.talla_pantalon || '46'}</strong> · Guantes: <strong>${c.talla_guantes || 'L'}</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>N°</th><th>Elemento de Protección Personal (EPP)</th><th>Talla / Serie</th><th>Cant.</th><th>Certificación ISP (Ítem 2.10)</th><th>Fecha Entrega</th><th>Recepción Trabajador</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>RUT: ${record.value?.rut || '—'} · Firma Recepción Gratuita EPP</div>
    <div><strong>Bodeguero de Obra TOCAL</strong><br>Entrega Física y Control de Stock</div>
    <div><strong>Experto en Prevención de Riesgos (APR)</strong><br>Verificación Sello ISP (Ítem 2.10 S11)</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportWorkerPreventionCsv() {
  const lines = ['Categoria_Registro;Nombre_Elemento_o_Curso;Fecha;Vencimiento_o_Talla;Cantidad_o_Nota;Estado'];
  for (const t of trainings.value) {
    lines.push([
      'CAPACITACION / PTS',
      String(t.tipo_capacitacion_nombre || '').replace(/;/g, ','),
      t.fecha_realizacion || '',
      t.fecha_vencimiento || '—',
      `${t.calificacion ?? 100}%`,
      t.estado || '',
    ].join(';'));
  }
  for (const e of eppDeliveries.value) {
    lines.push([
      'ENTREGA EPP (ITEM 2.8)',
      String(e.categoria_epp_nombre || e.categoria_nombre || e.elemento || '').replace(/;/g, ','),
      e.fecha_entrega || '',
      e.talla || '',
      `x${e.cantidad || 1}`,
      e.firmado_recepcion ? 'Firmado' : 'Pendiente',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `historial_cursos_y_epp_${trabajadorId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printDedicatedArt184DefenseDossier() {
  const d = laborCycle.value?.dossier_defensa_judicial_art184;
  if (!d) return;
  const c = laborCycle.value?.contrato || contractForm.value;
  const win = window.open('', '_blank', 'width=940,height=880');
  if (!win) return;
  const rowsHtml = (d.pilares || []).map(p => `<tr>
    <td><strong>${p.exigencia_judicial}</strong></td>
    <td><em>${p.pregunta_juez}</em></td>
    <td>${p.evidencia_respaldo}</td>
    <td><strong>${p.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Dossier de Defensa Judicial Art. 184 CT — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; color: #166534; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f0fdf4; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · EXPEDIENTE DE DEFENSA JUDICIAL Y DEBIDA DILIGENCIA (ART. 184 CÓDIGO DEL TRABAJO)</h1>
  <div class="sub">${d.norma_base} · Estado Blindaje: <strong>${d.estado_blindaje}</strong> · Fecha Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Trabajador</th><td><strong>${nombre.value}</strong></td><th>RUT</th><td>${record.value?.rut || '—'}</td></tr>
    <tr><th>Cargo Oficial</th><td>${c.cargo_nombre || '—'}</td><th>Obra / Faena</th><td><strong>${c.obra_nombre || '—'}</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>Pilar de Debida Diligencia (Art. 184 CT / DS 44)</th><th>Exigencia Probatoria en Juicio / Fiscalización</th><th>Evidencia Trazable en Plataforma TOCAL</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Riesgos (APR)</strong><br>Certificación Documental en Terreno</div>
    <div><strong>Jefe Depto. Prevención Corporativo</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Gerencia General / Representante Legal</strong><br>Don Julio Robert Maturana · Respaldo Judicial</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDedicatedContractAndDescriptor() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const desc = laborCycle.value?.descriptor_cargo || {};
  const win = window.open('', '_blank', 'width=920,height=900');
  if (!win) return;
  const fnList = (desc.funciones || []).map(f => `<li>${f}</li>`).join('');
  const rkList = (desc.riesgos_criticos || []).map(r => `<li>${r}</li>`).join('');
  const epList = (desc.epp_obligatorios || []).map(e => `<li><strong>EPP:</strong> ${e}</li>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Contrato Individual de Trabajo y Descriptor 2.2 — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; line-height: 1.5; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  p { margin: 0 0 8px; text-align: justify; }
  .box { border: 1px solid #94a3b8; padding: 10px 12px; background: #f8fafc; margin-top: 12px; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTRATO INDIVIDUAL DE TRABAJO Y ANEXO DESCRIPTOR DE CARGO (ÍTEM 2.2 MPS)</h1>
  <div class="sub">RUT Empleador: 76.022.955-5 · Representante Legal: Don Julio Robert Maturana (RUT 10.210.758-6) · Domicilio: Fundo La Granja, Lote 10, Oficina B, Linares</div>
  <p>En Terreno de Obra / Linares, a <strong>${c.fecha_ingreso || today()}</strong>, entre <strong>CONSTRUCTORA TOCAL LTDA.</strong> y don(ña) <strong>${nombre.value}</strong>, RUT <strong>${record.value?.rut || '—'}</strong>, correo electrónico para notificaciones DT (Ley N° 21.327) <code>${c.correo_electronico_dt || 'registrado@tocal.cl'}</code>, se conviene el siguiente Contrato Individual de Trabajo:</p>
  <p><strong>PRIMERO (Cargo y Obra):</strong> El TRABAJADOR desempeñará el cargo de <strong>${c.cargo_nombre || 'Maestro'}</strong> en la obra <strong>«${c.obra_nombre || 'Faena en Ejecución'}»</strong> (Hito constructivo: <strong>${c.codigo_hito_obra || 'T.OBRA'}</strong>).</p>
  <p><strong>SEGUNDO (Obligaciones de Seguridad, Asistencia y Bodega):</strong> El TRABAJADOR se obliga a firmar diariamente el Libro de Asistencia, cumplir los Procedimientos de Trabajo Seguro (PTS), usar permanentemente sus EPP certificados ISP y restituir en buen estado las herramientas entregadas a su cargo por Bodega de Obra.</p>
  <p><strong>TERCERO (Jornada y Remuneraciones):</strong> Jornada de <strong>${c.jornada || '44 horas semanales'}</strong>. Sueldo Base mensual de <strong>${formatClp(c.sueldo_base_clp)}</strong> + Gratificación Legal mensual de <strong>${formatClp(c.gratificacion_mensual_clp)}</strong> + Colación <strong>${formatClp(c.colacion_clp)}</strong> y Movilización <strong>${formatClp(c.movilizacion_clp)}</strong> (Líquido pactado ref.: <strong>${formatClp(c.sueldo_liquido_pactado_clp)}</strong> · Corte remuneraciones día 25). Previsión: <strong>${c.afp}</strong> · Salud: <strong>${c.salud}</strong>.</p>
  <div class="box">
    <strong>ANEXO DESCRIPTOR DE CARGO OFICIAL (${desc.codigo_mps || 'Ítem 2.2 S11'} — ${desc.cargo || c.cargo_nombre})</strong>
    <p style="margin-top:4px"><strong>Objetivo:</strong> ${desc.objetivo || 'Ejecución segura y de calidad en frente de trabajo.'}</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div><strong>Funciones obligatorias:</strong><ul style="margin:4px 0 0;padding-left:18px">${fnList}</ul></div>
      <div><strong>Riesgos críticos y EPP:</strong><ul style="margin:4px 0 0;padding-left:18px">${rkList}${epList}</ul></div>
    </div>
  </div>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>RUT: ${record.value?.rut || '—'} · Firma Recepción Trabajador</div>
    <div><strong>p.p. CONSTRUCTORA TOCAL LTDA.</strong><br>RUT: 76.022.955-5 · Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDedicatedOfficialFiniquito() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const f = laborCycle.value?.simulacion_finiquito || {};
  const win = window.open('', '_blank', 'width=920,height=920');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Finiquito de Contrato de Trabajo — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; line-height: 1.5; }
  h1 { font-size: 15.5px; margin: 0 0 6px; text-align: center; text-transform: uppercase; }
  p { margin: 0 0 8px; text-align: justify; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 12px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>FINIQUITO DE CONTRATO DE TRABAJO · CONSTRUCTORA TOCAL LIMITADA (ART. 177 CÓDIGO DEL TRABAJO)</h1>
  <p><strong>PRIMERO:</strong> Don(ña) <strong>${nombre.value}</strong>, RUT <strong>${record.value?.rut || '—'}</strong>, declara haber prestado servicios a <strong>CONSTRUCTORA TOCAL LTDA.</strong>, RUT <strong>76.022.955-5</strong>, representada legalmente por don <strong>JULIO ROBERT MATURANA</strong>, en calidad de <strong>${c.cargo_nombre || 'Maestro'}</strong> en la Obra <strong>«${c.obra_nombre || 'Obra'}»</strong>, desde el <strong>${f.fecha_inicio || c.fecha_ingreso}</strong> hasta el <strong>${f.fecha_termino || today()}</strong> (${f.dias_corridos || 0} días corridos · ${f.meses_trabajados || 0} meses), terminando por la causal: <strong>${f.causal_glosa || 'Art. 159 N° 5 Conclusión de la obra o faena'}</strong>.</p>
  <p><strong>SEGUNDO (Liquidación de Haberes):</strong> El Trabajador recibe conforme el siguiente desglose calculado según planilla oficial TOCAL (<code>Calculo Finiquito.xls</code>):</p>
  <table>
    <thead><tr><th>Concepto / Haber del Finiquito</th><th>Base de Cálculo</th><th style="text-align:right">Monto ($ CLP)</th></tr></thead>
    <tbody>
      <tr><td><strong>1. Feriado Proporcional / Vacaciones Pendientes</strong></td><td>${f.dias_habiles_pendientes || 0} hábiles + ${f.dias_inhabiles || 0} inhábiles = <strong>${f.total_dias_feriado || 0} días</strong> × ${formatClp(f.valor_dia_feriado_clp)}/día</td><td style="text-align:right"><strong>${formatClp(f.monto_feriado_proporcional_clp)}</strong></td></tr>
      <tr><td><strong>2. Remuneración y Gratificación Días Trabajados del Mes</strong></td><td>${f.dias_trabajados_mes || 0} días trabajados</td><td style="text-align:right">${formatClp(f.remuneracion_pendiente_clp)}</td></tr>
      <tr><td><strong>3. Asignaciones No Imponibles Proporcionales (Colación / Movilización)</strong></td><td>Proporcional ${f.dias_trabajados_mes || 0} días</td><td style="text-align:right">${formatClp(f.asignaciones_no_imponibles_clp)}</td></tr>
      <tr><td><strong>4. Indemnización Legal por Término de Obra (Ley N° 21.122 · 2,5 días/mes)</strong></td><td>${f.dias_indemnizacion_obra_ley21122 || 0} días × ${formatClp(f.valor_dia_feriado_clp)}/día</td><td style="text-align:right"><strong>${formatClp(f.indemnizacion_termino_obra_clp)}</strong></td></tr>
      <tr><td colspan="2"><strong>TOTAL LÍQUIDO A PAGAR EN FINIQUITO</strong></td><td style="text-align:right"><strong style="font-size:13.5px">${formatClp(f.total_liquido_pagar_clp)}</strong></td></tr>
    </tbody>
  </table>
  <p><strong>TERCERO (Transferencia Bancaria):</strong> Se paga mediante transferencia electrónica a <strong>${c.banco || 'BancoEstado'}</strong> (${c.tipo_cuenta || 'Vista'} N° <code>${c.numero_cuenta || '—'}</code>).</p>
  <p><strong>CUARTO A OCTAVO (Cotizaciones Previsionales, Paz y Salvo, Acreditación Ley N° 21.389 Deudores de Alimentos y Finiquito Total):</strong> El Empleador exhibe planillas de cotizaciones previsionales (AFP, Salud, AFC y Ley 16.744) íntegramente pagadas y declara bajo juramento haber consultado el Registro Nacional de Deudores de Pensiones de Alimentos (Ley N° 21.389), otorgándose las partes el más amplio, completo y total finiquito.</p>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>RUT: ${record.value?.rut || '—'} · Firma y Huella Trabajador</div>
    <div><strong>p.p. CONSTRUCTORA TOCAL LTDA.</strong><br>RUT: 76.022.955-5 · Don Julio Robert Maturana</div>
    <div><strong>MINISTRO DE FE (Notario / Inspector DT)</strong><br>Ratificación Art. 177 Código del Trabajo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDedicatedQrCredentialPass() {
  const win = window.open('', '_blank', 'width=640,height=720');
  if (!win) return;
  const cellsSvg = qrMatrix.value.map(cell => `<rect x="${cell.c}" y="${cell.r}" width="1" height="1" fill="#171716" />`).join('');
  const asig = sortedAssignments.value[0];
  const semLabel = habPreventiva.value?.estado_habilitacion === 'habilitado' ? 'VERDE · HABILITADO EN OBRA' : habPreventiva.value?.estado_habilitacion === 'condicionado' ? 'AMARILLO · OBSERVADO' : 'ROJO · NO HABILITADO';
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Credencial QR de Obra (RF-15) — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
  .card { border: 2px solid #0f172a; border-radius: 12px; padding: 20px; max-width: 440px; margin: 0 auto; background: #faf9f6; }
  .hdr { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; color: #ea580c; text-transform: uppercase; }
  h1 { font-size: 18px; margin: 4px 0 8px; }
  .meta { font-size: 13px; margin: 4px 0; }
  .badge { display: inline-block; margin-top: 10px; padding: 6px 12px; border-radius: 999px; font-weight: 800; font-size: 12px; background: #dcfce7; border: 1px solid #166534; color: #166534; }
\x3c/style>\x3c/head><body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px">
      <div>
        <div class="hdr">CONSTRUCTORA TOCAL LTDA. · PASE DE OBRA RF-15</div>
        <h1>${nombre.value}</h1>
        <div class="meta"><strong>RUT:</strong> ${record.value?.rut || '—'}</div>
        <div class="meta"><strong>Cargo:</strong> ${asig?.cargo_nombre || laborCycle.value?.contrato?.cargo_nombre || 'Operativo'}</div>
        <div class="meta"><strong>Obra:</strong> ${asig?.obra_nombre || laborCycle.value?.contrato?.obra_nombre || 'General'}</div>
        <div class="badge">${semLabel}</div>
      </div>
      <div style="text-align:center;background:#fff;padding:10px;border-radius:10px;border:1px solid #cbd5e1">
        <svg width="110" height="110" viewBox="0 0 15 15" shape-rendering="crispEdges"><rect width="15" height="15" fill="#ffffff" />${cellsSvg}</svg>
        <div style="font-size:10px;margin-top:4px"><code>TOCAL-${String(record.value?.id || '0001').padStart(4, '0')}</code></div>
      </div>
    </div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDedicatedHombreNuevoActa() {
  const win = window.open('', '_blank', 'width=900,height=880');
  if (!win) return;
  const trRows = trainings.value.map(t => `<li><strong>${t.tipo_capacitacion_nombre}</strong> — ${fecha(t.fecha_realizacion)} (${t.estado})</li>`).join('') || '<li>Sin registros de capacitación</li>';
  const epRows = eppDeliveries.value.map(e => `<li><strong>${e.categoria_epp_nombre || e.categoria_nombre || e.elemento}</strong> (x${e.cantidad}) — ${fecha(e.fecha_entrega)}</li>`).join('') || '<li>Sin entregas de EPP</li>';
  const sigImg = workerSignatureDataUrl.value ? `<img src="${workerSignatureDataUrl.value}" style="max-height:65px;display:block;margin:0 auto 4px" /><small style="color:#166534;font-size:10px">Firmado digitalmente (${signatureTimestamp.value})</small>` : '';
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta Inducción Hombre Nuevo, PTS y EPP — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; line-height: 1.5; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin: 14px 0; border: 1px solid #94a3b8; padding: 12px; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 48px; text-align: center; align-items: end; }
  .sig-line { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE INDUCCIÓN «HOMBRE NUEVO», DIFUSIÓN DE PTS Y ENTREGA DE EPP</h1>
  <div class="sub">Decreto Supremo N° 44 · Art. 184 Código del Trabajo · Ley N° 16.744 · Trabajador: <strong>${nombre.value}</strong> (RUT: ${record.value?.rut || '—'}) · Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <p>En cumplimiento del Decreto Supremo N° 44, Art. 184 del Código del Trabajo y Ley N° 16.744, se deja constancia de que el trabajador individualizado ha recibido la Obligación de Informar los Riesgos Laborales (ODI / IRL), ejemplar del Reglamento Interno (RIOHS), difusión de Procedimientos de Trabajo Seguro (PTS) y los Elementos de Protección Personal (EPP) detallados a continuación:</p>
  <div class="grid">
    <div><strong>1. Inducciones, Charlas y PTS Registrados (${trainings.value.length})</strong><ul>${trRows}</ul></div>
    <div><strong>2. Elementos de Protección Personal Entregados (${eppDeliveries.value.length})</strong><ul>${epRows}</ul></div>
  </div>
  <div class="sig">
    <div>${sigImg}<div class="sig-line"><strong>${nombre.value}</strong><br>RUT: ${record.value?.rut || '—'} · Firma Recepción Conforme Trabajador</div></div>
    <div><div class="sig-line"><strong>Departamento de Prevención de Riesgos / Jefatura</strong><br>Constructora Tocal Limitada · Relator / APR Responsable</div></div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const overtimeHours50 = ref(12);
const daysWorkedMonth25 = ref(30);

const attendance23AndOvertime = computed(() => {
  const c = laborCycle.value?.contrato || contractForm.value;
  const sueldoBase = Number(c.sueldo_base_clp || 780000);
  // Factor legal jornada 44 hrs semanales con recargo 50%: (1 / 30) * (7 / 44) * 1.5 = 0.0079545
  const valorHoraExtra50Clp = Math.round(sueldoBase * 0.0079545);
  const totalHorasExtraClp = valorHoraExtra50Clp * Number(overtimeHours50.value || 0);
  return {
    sueldoBase,
    valorHoraExtra50Clp,
    totalHorasExtraClp,
    horarioContractual: 'Lunes a Jueves 08:00–13:00 y 14:00–18:00 · Viernes 08:00–14:00 (44 hrs semanales)',
  };
});

function printAttendance23AndOvertimeSheet() {
  const c = laborCycle.value?.contrato || contractForm.value;
  const a = attendance23AndOvertime.value;
  const win = window.open('', '_blank', 'width=880,height=840');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado Libro de Asistencia (Ítem 2.3 S11) y Horas Extra 50% — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · RESUMEN DE LIBRO DE ASISTENCIA (ÍTEM 2.3 S11) Y HORAS EXTRAORDINARIAS (50%)</h1>
  <div class="sub">Cláusulas 2ª, 3ª y 4ª Contrato Oficial TOCAL (<code>CONTRATO DE TRABAJO.doc</code>) · Cierre Mensual Día 25 (<code>Ficha Tocal.xls</code>)</div>
  <table>
    <tr><th>Trabajador</th><td><strong>${nombre.value}</strong></td><th>RUT</th><td>${record.value?.rut || '—'}</td></tr>
    <tr><th>Cargo Oficial</th><td>${c.cargo_nombre || '—'}</td><th>Obra / Faena</th><td><strong>${c.obra_nombre || '—'}</strong></td></tr>
    <tr><th>Jornada Ordinaria</th><td colspan="3">${a.horarioContractual}</td></tr>
  </table>
  <table>
    <thead><tr><th>Concepto de Asistencia y Sobretiempo (Corte Día 25)</th><th>Base de Cálculo Legal</th><th style="text-align:right">Monto / Valor</th></tr></thead>
    <tbody>
      <tr><td><strong>1. Días Trabajados en el Período (Libro de Asistencia Ítem 2.3)</strong></td><td>Registro cronológico de entrada, colación y salida firmado</td><td style="text-align:right"><strong>${daysWorkedMonth25.value} días</strong></td></tr>
      <tr><td><strong>2. Valor Hora Extraordinaria con Recargo Legal del 50%</strong></td><td>Sueldo Base ${formatClp(a.sueldoBase)} × Factor 0,0079545 (44 hrs)</td><td style="text-align:right">${formatClp(a.valorHoraExtra50Clp)} / hr</td></tr>
      <tr><td><strong>3. Total Horas Extraordinarias Autorizadas del Período</strong></td><td><strong>${overtimeHours50.value} hrs extra al 50%</strong></td><td style="text-align:right"><strong>${formatClp(a.totalHorasExtraClp)}</strong></td></tr>
    </tbody>
  </table>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>Firma Conformidad Trabajador</div>
    <div><strong>Administrativo / Jefe de Terreno</strong><br>Cierre Libro Asistencia Día 25</div>
    <div><strong>RR.HH. Casa Matriz Linares</strong><br>Proceso Liquidación de Sueldo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const monthlyPayslipDay25 = computed(() => {
  const c = laborCycle.value?.contrato || {};
  const a = attendanceAndOvertimeCalc.value;
  const sueldoBaseProp = Math.round(((Number(c.sueldo_base_clp || 650000)) / 30) * daysWorkedMonth25.value);
  const gratificacionArt50 = Math.min(198000, Math.round(sueldoBaseProp * 0.25)); // 25% con tope legal 4,75 IMM / 12
  const horasExtraClp = a.totalHorasExtraClp || 0;
  const totalImponible = sueldoBaseProp + gratificacionArt50 + horasExtraClp;
  const colacionClp = Number(c.colacion_clp || 65000);
  const movilizacionClp = Number(c.movilizacion_clp || 65000);
  const totalNoImponible = colacionClp + movilizacionClp;
  const descuentoAfp = Math.round(totalImponible * 0.1144); // ~11.44% AFP promedio
  const descuentoSalud7 = Math.round(totalImponible * 0.07); // 7% FONASA / ISAPRE
  const descuentoAfc = c.modalidad === 'Indefinido' ? Math.round(totalImponible * 0.006) : 0; // 0% trabajador en contrato por obra/faena (3% cargo empleador)
  const totalDescuentosLegales = descuentoAfp + descuentoSalud7 + descuentoAfc;
  const alcanceLiquidoPagar = totalImponible + totalNoImponible - totalDescuentosLegales;
  return {
    sueldoBaseProp,
    gratificacionArt50,
    horasExtraClp,
    totalImponible,
    colacionClp,
    movilizacionClp,
    totalNoImponible,
    descuentoAfp,
    descuentoSalud7,
    descuentoAfc,
    totalDescuentosLegales,
    alcanceLiquidoPagar,
  };
});

function printMonthlyPayslipDay25() {
  const c = laborCycle.value?.contrato || {};
  const p = monthlyPayslipDay25.value;
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Liquidación Mensual de Remuneraciones (Corte Día 25) — ${nombre.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(2, 1fr); gap: 36px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · LIQUIDACIÓN MENSUAL DE REMUNERACIONES (CORTE DÍA 25 — ÍTEM 2.4 S11)</h1>
  <div class="sub">Empleador: Constructora Tocal Limitada · RUT: 76.022.955-5 · Trabajador: <strong>${nombre.value}</strong> (${record.value?.rut || '—'}) · Obra: ${c.obra_nombre || '—'} · Días Trabajados: ${daysWorkedMonth25.value}</div>
  <table>
    <thead><tr><th>I. Haberes Imponibles y No Imponibles</th><th style="text-align:right">Monto ($ CLP)</th><th>II. Descuentos Previsionales Legales</th><th style="text-align:right">Monto ($ CLP)</th></tr></thead>
    <tbody>
      <tr><td>Sueldo Base Proporcional (${daysWorkedMonth25.value} días)</td><td style="text-align:right">${formatClp(p.sueldoBaseProp)}</td><td>Cotización Previsional (${c.afp || 'AFP'} ~11,44%)</td><td style="text-align:right">- ${formatClp(p.descuentoAfp)}</td></tr>
      <tr><td>Gratificación Legal Art. 50 CT (25% tope 4,75 IMM)</td><td style="text-align:right">${formatClp(p.gratificacionArt50)}</td><td>Cotización Salud Legal (${c.salud || 'FONASA'} 7,0%)</td><td style="text-align:right">- ${formatClp(p.descuentoSalud7)}</td></tr>
      <tr><td>Horas Extraordinarias 50% (${overtimeHours50.value} hrs)</td><td style="text-align:right">${formatClp(p.horasExtraClp)}</td><td>Seguro de Cesantía AFC Trabajador</td><td style="text-align:right">- ${formatClp(p.descuentoAfc)}</td></tr>
      <tr style="background:#f8fafc"><td><strong>Total Haberes Imponibles</strong></td><td style="text-align:right"><strong>${formatClp(p.totalImponible)}</strong></td><td><strong>Total Descuentos Previsionales</strong></td><td style="text-align:right"><strong>- ${formatClp(p.totalDescuentosLegales)}</strong></td></tr>
      <tr><td>Asignación Colación y Movilización (Art. 41 inc. 2° CT)</td><td style="text-align:right">${formatClp(p.totalNoImponible)}</td><td style="background:#f0fdf4"><strong>ALCANCE LÍQUIDO A PAGAR (${c.banco || 'BancoEstado'})</strong></td><td style="text-align:right;background:#f0fdf4;font-size:13.5px;color:#166534"><strong>${formatClp(p.alcanceLiquidoPagar)}</strong></td></tr>
    </tbody>
  </table>
  <p style="font-size:11px;color:#334155">Certifico que he recibido de Constructora Tocal Limitada, a mi entera satisfacción, el saldo líquido indicado en la presente liquidación de remuneraciones, sin tener cargo ni cobro ulterior por los días y horas detallados.</p>
  <div class="sig">
    <div><strong>${nombre.value}</strong><br>RUT ${record.value?.rut || '—'} · Recibí Conforme</div>
    <div><strong>p.p. CONSTRUCTORA TOCAL LTDA.</strong><br>RR.HH. Casa Matriz Linares (Ítem 2.4 S11)</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function loadStoredSignature() {
  try {
    const raw = localStorage.getItem(`tocal.firma.${trabajadorId.value}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      workerSignatureDataUrl.value = parsed.dataUrl || '';
      signatureTimestamp.value = parsed.timestamp || '';
    } else {
      workerSignatureDataUrl.value = '';
      signatureTimestamp.value = '';
    }
  } catch {
    workerSignatureDataUrl.value = '';
    signatureTimestamp.value = '';
  }
}

function getCanvasPoint(e, canvas) {
  const rect = canvas.getBoundingClientRect();
  const touch = e.touches?.[0] || e.changedTouches?.[0];
  const clientX = touch ? touch.clientX : e.clientX;
  const clientY = touch ? touch.clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height),
  };
}

function startDrawingSignature(e) {
  const canvas = signatureCanvas.value;
  if (!canvas) return;
  isDrawingSignature = true;
  const ctx = canvas.getContext('2d');
  const pt = getCanvasPoint(e, canvas);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pt.x, pt.y);
}

function drawSignature(e) {
  if (!isDrawingSignature) return;
  const canvas = signatureCanvas.value;
  if (!canvas) return;
  if (e.cancelable) e.preventDefault();
  const ctx = canvas.getContext('2d');
  const pt = getCanvasPoint(e, canvas);
  ctx.lineTo(pt.x, pt.y);
  ctx.stroke();
}

function stopDrawingSignature() {
  isDrawingSignature = false;
}

function clearSignatureCanvas() {
  const canvas = signatureCanvas.value;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  workerSignatureDataUrl.value = '';
  signatureTimestamp.value = '';
  try {
    localStorage.removeItem(`tocal.firma.${trabajadorId.value}`);
  } catch {
    // ignore
  }
}

function saveSignatureFromCanvas() {
  const canvas = signatureCanvas.value;
  if (!canvas) return;
  const dataUrl = canvas.toDataURL('image/png');
  const ts = new Date().toLocaleString('es-CL');
  workerSignatureDataUrl.value = dataUrl;
  signatureTimestamp.value = ts;
  try {
    localStorage.setItem(`tocal.firma.${trabajadorId.value}`, JSON.stringify({ dataUrl, timestamp: ts }));
  } catch {
    // ignore
  }
  showSignaturePad.value = false;
  prevFeedback.value = 'Firma digital en pantalla capturada y estampada en el Acta de Recepción.';
}

const qrMatrix = computed(() => {
  // Genera una matriz visual determinista 15x15 estilo QR con los 3 patrones de posición (finder patterns)
  // basada en el identificador único del trabajador para su credencial de terreno.
  const seedStr = `${trabajadorId.value}-${record.value?.rut || ''}-${nombre.value}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const size = 15;
  const cells = [];
  const isFinder = (r, c) => {
    const inTL = r < 5 && c < 5;
    const inTR = r < 5 && c >= size - 5;
    const inBL = r >= size - 5 && c < 5;
    if (!inTL && !inTR && !inBL) return null;
    const lr = inBL ? r - (size - 5) : r;
    const lc = inTR ? c - (size - 5) : c;
    if (lr === 0 || lr === 4 || lc === 0 || lc === 4) return true;
    if (lr === 2 && lc === 2) return true;
    return false;
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const f = isFinder(r, c);
      if (f !== null) {
        if (f) cells.push({ r, c });
      } else {
        h ^= (r * 31 + c * 17) & 0xff;
        h = Math.imul(h, 16777619);
        if ((Math.abs(h) % 10) < 5) cells.push({ r, c });
      }
    }
  }
  return cells;
});


let sequence = 0;

const canRead = computed(() => permissions.value.includes('empleados.ver'));
const canReadSensitive = computed(() => permissions.value.includes('empleados.ver_sensibles'));
const canManagePrev = computed(() => permissions.value.includes('documentos.crear') || permissions.value.includes('empleados.editar'));
const nombre = computed(() => record.value ? [record.value.nombres, record.value.apellido_paterno, record.value.apellido_materno].filter(Boolean).join(' ') : 'Ficha del trabajador');
const sortedAssignments = computed(() => [...assignments.value].sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || ''))));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const vigente = a => Boolean(a.fecha_inicio) && a.fecha_inicio <= today() && (!a.fecha_fin || a.fecha_fin >= today());
const countVigentes = computed(() => sortedAssignments.value.filter(vigente).length);
function fecha(value) {
  if (!value) return '—';
  const parts = String(value).slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : String(value);
}

async function loadPrevention(company, worker, contratoId = null) {
  try {
    const [hab, trs, tTypes, epps, eCats, cycle] = await Promise.all([
      documentsApi.preventiveQualification(company, worker).catch(() => null),
      documentsApi.workerTrainings(company, worker).catch(() => []),
      documentsApi.trainingTypes(company).catch(() => []),
      documentsApi.workerEpp(company, worker).catch(() => []),
      documentsApi.eppCategories(company).catch(() => []),
      documentsApi.workerLaborCycle(company, worker, contratoId ? { contrato_id: contratoId } : {}).catch(() => null),
    ]);
    habPreventiva.value = hab;
    trainings.value = trs;
    trainingTypes.value = tTypes;
    eppDeliveries.value = epps;
    eppCategories.value = eCats;
    if (cycle) {
      laborCycle.value = cycle;
      if (cycle.contrato) {
        contractForm.value = {
          tipo_contrato: cycle.contrato.tipo_contrato || 'por_obra',
          cargo_nombre: cycle.contrato.cargo_nombre || '',
          obra_nombre: cycle.contrato.obra_nombre || '',
          fecha_ingreso: cycle.contrato.fecha_ingreso || today(),
          fecha_vencimiento_contrato: cycle.contrato.fecha_vencimiento_contrato || '',
          sueldo_base_clp: cycle.contrato.sueldo_base_clp || 780000,
          gratificacion_mensual_clp: cycle.contrato.gratificacion_mensual_clp || 195000,
          colacion_clp: cycle.contrato.colacion_clp || 65000,
          movilizacion_clp: cycle.contrato.movilizacion_clp || 65000,
          afp: cycle.contrato.afp || 'AFP Modelo',
          salud: cycle.contrato.salud || 'FONASA',
          jornada: cycle.contrato.jornada || '44 horas semanales (Lunes a Viernes)',
          codigo_hito_obra: cycle.contrato.codigo_hito_obra || 'T.OBRA (Término de Obra)',
          emergencia_nombre: cycle.contrato.emergencia_nombre || '',
          emergencia_parentesco: cycle.contrato.emergencia_parentesco || '',
          emergencia_telefono: cycle.contrato.emergencia_telefono || '',
          banco: cycle.contrato.banco || 'BancoEstado',
          tipo_cuenta: cycle.contrato.tipo_cuenta || 'CuentaRUT / Vista',
          numero_cuenta: cycle.contrato.numero_cuenta || '',
          talla_calzado: cycle.contrato.talla_calzado || '42',
          talla_camisa_geologo: cycle.contrato.talla_camisa_geologo || 'L',
          talla_pantalon: cycle.contrato.talla_pantalon || '46',
          talla_guantes: cycle.contrato.talla_guantes || 'L (9)',
          elegible_recontratacion: cycle.contrato.elegible_recontratacion !== false,
        };
      }
      if (cycle.simulacion_finiquito) {
        finiquitoForm.value.causal = cycle.simulacion_finiquito.causal || '159_5';
        finiquitoForm.value.fecha_termino = cycle.simulacion_finiquito.fecha_termino || today();
        finiquitoForm.value.dias_vacaciones_tomados = cycle.simulacion_finiquito.dias_vacaciones_tomados || 0;
        finiquitoForm.value.dias_trabajados_mes = cycle.simulacion_finiquito.dias_trabajados_mes || 30;
      }
    }
    if (!annexForm.value.fecha_anexo) annexForm.value.fecha_anexo = today();
    if (!trainingForm.value.fecha_realizacion) trainingForm.value.fecha_realizacion = today();
    if (!eppForm.value.fecha_entrega) eppForm.value.fecha_entrega = today();
  } catch (_) {
    // Non-fatal if user only has worker read access
  }
}

async function loadCatalogsForContract() {
  if (!empresaId.value) return;
  try {
    const [cargosData, obrasData] = await Promise.all([
      workforceApi.cargos(empresaId.value).catch(() => []),
      worksApi.list().catch(() => ({ results: [] })),
    ]);
    companyCargos.value = Array.isArray(cargosData) ? cargosData : [];
    companyObras.value = Array.isArray(obrasData?.results) ? obrasData.results : (Array.isArray(obrasData) ? obrasData : []);
  } catch {
    // Non-fatal
  }
}

function openCreateContractModal() {
  const currentContract = laborCycle.value?.contrato || {};
  newContractForm.value = {
    cargo_id: '',
    cargo_nombre: '',
    obra_id: '',
    obra_nombre: '',
    tipo_contrato: 'por_obra',
    codigo_hito_obra: 'T.OBRA (Término de Obra)',
    fecha_ingreso: today(),
    fecha_vencimiento_contrato: '',
    sueldo_base_clp: currentContract.sueldo_base_clp || 780000,
    gratificacion_mensual_clp: currentContract.gratificacion_mensual_clp || 195000,
    colacion_clp: currentContract.colacion_clp || 65000,
    movilizacion_clp: currentContract.movilizacion_clp || 65000,
    afp: currentContract.afp || 'AFP Modelo',
    salud: currentContract.salud || 'FONASA',
    jornada: currentContract.jornada || '44 horas semanales (Lunes a Viernes, Art. 22 Código del Trabajo / Ley 21.561)',
    banco: currentContract.banco || 'BancoEstado',
    tipo_cuenta: currentContract.tipo_cuenta || 'CuentaRUT / Vista',
    numero_cuenta: currentContract.numero_cuenta || '',
    talla_calzado: currentContract.talla_calzado || '42',
    talla_camisa_geologo: currentContract.talla_camisa_geologo || 'L',
    talla_pantalon: currentContract.talla_pantalon || '46',
    talla_guantes: currentContract.talla_guantes || 'L (9)',
    emergencia_nombre: currentContract.emergencia_nombre || '',
    emergencia_parentesco: currentContract.emergencia_parentesco || '',
    emergencia_telefono: currentContract.emergencia_telefono || '',
  };
  showCreateContractModal.value = true;
}

async function selectContract(contratoId) {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true;
  try {
    await loadPrevention(empresaId.value, trabajadorId.value, contratoId);
    prevFeedback.value = 'Contrato seleccionado cargado exitosamente.';
  } catch (e) {
    prevError.value = e.message || 'No fue posible cambiar de contrato.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitCreateContract() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    const selectedCargo = companyCargos.value.find(c => String(c.id) === String(newContractForm.value.cargo_id));
    const selectedObra = companyObras.value.find(o => String(o.id) === String(newContractForm.value.obra_id));
    const payload = {
      operacion: 'crear_contrato',
      ...newContractForm.value,
      cargo_nombre: selectedCargo?.nombre || newContractForm.value.cargo_nombre || 'Cargo Operativo',
      obra_nombre: selectedObra?.nombre || newContractForm.value.obra_nombre || 'Obra en Ejecución',
    };
    await documentsApi.saveWorkerLaborCycle(empresaId.value, trabajadorId.value, payload);
    showCreateContractModal.value = false;
    await loadPrevention(empresaId.value, trabajadorId.value);
    prevFeedback.value = `Nuevo contrato de trabajo para el cargo «${payload.cargo_nombre}» creado con éxito.`;
  } catch (e) {
    prevError.value = e.message || 'No fue posible crear el contrato.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitUpdateContract() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    await documentsApi.saveWorkerLaborCycle(empresaId.value, trabajadorId.value, {
      operacion: 'actualizar_contrato',
      contrato_id: laborCycle.value?.contrato?.id,
      ...contractForm.value,
    });
    await loadPrevention(empresaId.value, trabajadorId.value, laborCycle.value?.contrato?.id);
    prevFeedback.value = 'Condiciones contractuales y Descriptor de Cargo (Ítem 2.2) actualizados.';
  } catch (e) {
    prevError.value = e.message || 'No fue posible actualizar el contrato.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitAddAnnex() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    await documentsApi.saveWorkerLaborCycle(empresaId.value, trabajadorId.value, {
      operacion: 'agregar_anexo',
      contrato_id: laborCycle.value?.contrato?.id,
      ...annexForm.value,
    });
    await loadPrevention(empresaId.value, trabajadorId.value, laborCycle.value?.contrato?.id);
    prevFeedback.value = 'Anexo de contrato registrado con control legal de prórrogas (Art. 159 N° 4).';
  } catch (e) {
    prevError.value = e.message || 'No fue posible registrar el anexo.';
  } finally {
    prevSaving.value = false;
  }
}

async function recalculateFiniquito() {
  if (!empresaId.value || !trabajadorId.value) return;
  try {
    const cycle = await documentsApi.workerLaborCycle(empresaId.value, trabajadorId.value, {
      contrato_id: laborCycle.value?.contrato?.id,
      causal: finiquitoForm.value.causal,
      fecha_termino: finiquitoForm.value.fecha_termino,
      dias_vacaciones_tomados: finiquitoForm.value.dias_vacaciones_tomados,
    });
    if (cycle) laborCycle.value = cycle;
  } catch (e) {
    prevError.value = e.message;
  }
}

async function submitEmitFiniquito() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    await documentsApi.saveWorkerLaborCycle(empresaId.value, trabajadorId.value, {
      operacion: 'emitir_finiquito',
      contrato_id: laborCycle.value?.contrato?.id,
      ...finiquitoForm.value,
    });
    await loadPrevention(empresaId.value, trabajadorId.value, laborCycle.value?.contrato?.id);
    showPrintableFiniquito.value = true;
    prevFeedback.value = 'Liquidación de Finiquito Laboral emitida y lista para impresión / firma ante Ministro de Fe.';
  } catch (e) {
    prevError.value = e.message || 'No fue posible emitir el finiquito.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitTraining() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    await documentsApi.createWorkerTraining(empresaId.value, trabajadorId.value, {
      tipo_capacitacion_id: trainingForm.value.tipo_capacitacion_id,
      obra_id: trainingForm.value.obra_id || null,
      fecha_realizacion: trainingForm.value.fecha_realizacion,
      relator: trainingForm.value.relator,
      calificacion: trainingForm.value.calificacion,
      aprobado: trainingForm.value.aprobado,
      firmado_asistencia: trainingForm.value.firmado_asistencia,
      estado: trainingForm.value.aprobado ? trainingForm.value.estado : 'observada',
      observaciones: trainingForm.value.observaciones,
    });
    trainingForm.value = { tipo_capacitacion_id: '', obra_id: '', fecha_realizacion: today(), relator: '', calificacion: 100, aprobado: true, firmado_asistencia: true, estado: 'vigente', observaciones: '' };
    await loadPrevention(empresaId.value, trabajadorId.value);
    prevFeedback.value = 'Capacitación y evaluación registradas correctamente.';
  } catch (e) {
    prevError.value = e.message || 'No fue posible registrar la capacitación.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitHombreNuevo() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    const activeObra = sortedAssignments.value.find(vigente)?.obra_id || null;
    const res = await documentsApi.registerHombreNuevo(empresaId.value, trabajadorId.value, {
      obra_id: activeObra,
      fecha_ingreso: today(),
      calificacion: 100,
    });
    await load();
    prevFeedback.value = `Carpeta de Ingreso «Hombre Nuevo» registrada: +${res.documentos_inicializados || 0} documentos base, +${res.induccion_registrada || 0} inducción ODI/IRL y +${res.epp_entregados || 0} EPP básicos entregados.`;
  } catch (e) {
    prevError.value = e.message || 'No fue posible inicializar la carpeta Hombre Nuevo.';
  } finally {
    prevSaving.value = false;
  }
}

async function submitEpp() {
  if (!empresaId.value || !trabajadorId.value || prevSaving.value) return;
  prevSaving.value = true; prevError.value = ''; prevFeedback.value = '';
  try {
    await documentsApi.createWorkerEpp(empresaId.value, trabajadorId.value, {
      categoria_id: eppForm.value.categoria_id,
      descripcion_elemento: eppForm.value.descripcion_elemento,
      talla: eppForm.value.talla,
      cantidad: Number(eppForm.value.cantidad) || 1,
      fecha_entrega: eppForm.value.fecha_entrega,
      firmado_recepcion: eppForm.value.firmado_recepcion,
    });
    eppForm.value = { categoria_id: '', descripcion_elemento: '', talla: '', cantidad: 1, fecha_entrega: today(), firmado_recepcion: true };
    await loadPrevention(empresaId.value, trabajadorId.value);
    prevFeedback.value = 'Entrega de EPP registrada correctamente.';
  } catch (e) {
    prevError.value = e.message || 'No fue posible registrar la entrega de EPP.';
  } finally {
    prevSaving.value = false;
  }
}

async function load() {
  const current = ++sequence;
  record.value = null;
  assignments.value = [];
  permissions.value = [];
  error.value = '';
  if (!empresaId.value || !trabajadorId.value) { loading.value = false; return; }
  loading.value = true;
  const company = empresaId.value;
  const worker = trabajadorId.value;
  try {
    const access = await authorizationApi.myPermissions(company);
    if (current !== sequence || company !== empresaId.value) return;
    permissions.value = Array.isArray(access.permissions) ? access.permissions : [];
    if (!canRead.value) { error.value = 'No tienes permiso para ver trabajadores de esta empresa.'; return; }
    const response = await workforceApi.detalleTrabajador(company, worker);
    if (current !== sequence || company !== empresaId.value || worker !== trabajadorId.value) return;
    record.value = response.record || null;
    assignments.value = Array.isArray(response.asignaciones) ? response.asignaciones : [];
    if (!record.value) error.value = 'No se encontró la ficha solicitada.';
    else {
      loadStoredSignature();
      await Promise.all([
        loadPrevention(company, worker),
        loadCatalogsForContract(),
      ]);
    }
  } catch (e) {
    if (current !== sequence) return;
    error.value = e?.message || 'No fue posible cargar la ficha del trabajador.';
  } finally {
    if (current === sequence) loading.value = false;
  }
}
watch(() => [empresaId.value, trabajadorId.value], load, { immediate: true });
onBeforeUnmount(() => { sequence++; });
</script>

<template>
  <section class="stack" style="max-width:1200px">
    <header class="stack-sm">
      <RouterLink class="btn btn-ghost btn-sm" to="/administracion/trabajadores" style="align-self:flex-start">
        <ArrowLeft :size="16" /> Volver a trabajadores
      </RouterLink>
      <h1>Ficha del trabajador</h1>
      <p>Identificación, trayectoria laboral, expediente documental y prevención en la empresa seleccionada.</p>
    </header>

    <p v-if="!empresaId" role="alert" class="notice bad">Selecciona una empresa activa para consultar esta ficha.</p>
    <p v-else-if="loading" role="status">Cargando ficha del trabajador…</p>
    <p v-else-if="error" role="alert" class="notice bad">{{ error }}</p>

    <template v-else-if="record && canRead">
      <div class="card stack-sm" style="padding:24px">
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:space-between">
          <div style="display:flex;align-items:center;gap:14px">
            <UserRound :size="32" aria-hidden="true" />
            <div>
              <h2 style="margin:0">{{ nombre }}</h2>
              <p style="margin:4px 0 0">{{ record.activo ? 'Trabajador activo' : 'Trabajador inactivo' }}</p>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="showQrCredential = !showQrCredential; showPrintableActa = false">
              {{ showQrCredential ? 'Ocultar Credencial QR' : 'Credencial QR Terreno (RF-15)' }}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="showPrintableActa = !showPrintableActa; showQrCredential = false">
              {{ showPrintableActa ? 'Ocultar Acta Imprimible' : 'Acta recepción EPP / Inducción (PDF)' }}
            </button>
            <div v-if="habPreventiva" class="card" style="padding:10px 16px">
              <small class="muted">Habilitación preventiva</small>
              <div>
                <strong>{{ habPreventiva.estado_habilitacion === 'habilitado' ? 'Habilitado' : habPreventiva.estado_habilitacion === 'condicionado' ? 'Condicionado' : 'No habilitado' }}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- CREDENCIAL DIGITAL QR DE TERRENO (PASE DE OBRA RF-15) -->
        <div v-if="showQrCredential" class="card" style="padding:20px;background:var(--surface-subtle,#faf9f6);border:2px solid var(--border-strong,#d4cfc3);max-width:520px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
            <div style="flex:1;min-width:200px">
              <div class="eyebrow">PASE DE HABILITACIÓN EN OBRA · TOCAL</div>
              <h3 style="margin:4px 0">{{ nombre }}</h3>
              <p style="margin:2px 0;font-size:13px"><strong>RUT:</strong> {{ record.rut || 'No informado' }}</p>
              <p style="margin:2px 0;font-size:13px">
                <strong>Cargo / Obra actual:</strong>
                {{ sortedAssignments[0] ? `${sortedAssignments[0].cargo_nombre} · ${sortedAssignments[0].obra_nombre}` : 'Sin asignación vigente' }}
              </p>
              <div style="margin-top:10px">
                <span
                  class="badge"
                  :style="{
                    background: habPreventiva?.estado_habilitacion === 'habilitado' ? '#dcfce7' : habPreventiva?.estado_habilitacion === 'condicionado' ? '#fef3c7' : '#fee2e2',
                    color: '#111827',
                    fontWeight: 700,
                    padding: '4px 12px'
                  }"
                >
                  Semáforo Terreno: {{ habPreventiva?.estado_habilitacion === 'habilitado' ? 'VERDE · HABILITADO' : habPreventiva?.estado_habilitacion === 'condicionado' ? 'AMARILLO · OBSERVADO' : 'ROJO · NO HABILITADO' }}
                </span>
              </div>
              <div style="margin-top:12px;display:flex;gap:8px">
                <button type="button" class="btn btn-primary btn-sm" @click="printDedicatedQrCredentialPass">Ver Credencial QR (PDF)</button>
                <button type="button" class="btn btn-ghost btn-sm" @click="showQrCredential = false">Cerrar</button>
              </div>
            </div>
            <div style="text-align:center;background:#fff;padding:10px;border-radius:12px;border:1px solid #e2ded5">
              <svg width="120" height="120" viewBox="0 0 15 15" shape-rendering="crispEdges" aria-label="Código QR de verificación en terreno">
                <rect width="15" height="15" fill="#ffffff" />
                <rect v-for="(cell, i) in qrMatrix" :key="i" :x="cell.c" :y="cell.r" width="1" height="1" fill="#171716" />
              </svg>
              <div style="font-size:10px;color:#6f6d68;margin-top:4px">ID: <code>{{ String(record.id).slice(0, 8) }}</code></div>
            </div>
          </div>
        </div>

        <!-- ACTA OFICIAL IMPRIMIBLE HOMBRE NUEVO / EPP / PTS (RF-06 / RF-09) -->
        <div v-if="showPrintableActa" class="card stack-sm" style="padding:24px;background:#fff;border:2px solid #171716">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #171716;padding-bottom:12px;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONSTRUCTORA TOCAL LIMITADA · PREVENCIÓN DE RIESGOS (DS 44 / LEY 16.744)</div>
              <h3 style="margin:4px 0">ACTA DE INDUCCIÓN «HOMBRE NUEVO», DIFUSIÓN DE PTS Y ENTREGA DE EPP</h3>
              <small class="muted">Fecha de emisión: {{ new Date().toLocaleDateString('es-CL') }} · Trabajador: <strong>{{ nombre }}</strong> (RUT: {{ record.rut || '—' }})</small>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="showSignaturePad = !showSignaturePad">
                {{ showSignaturePad ? 'Ocultar Pizarra de Firma' : (workerSignatureDataUrl ? 'Actualizar Firma en Pantalla' : 'Firmar en Pantalla (Táctil / Mouse)') }}
              </button>
              <button type="button" class="btn btn-primary btn-sm" @click="printDedicatedHombreNuevoActa">Ver Acta A4 Dedicada (PDF)</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="showPrintableActa = false">Cerrar</button>
            </div>
          </div>

          <!-- PIZARRA DE FIRMA DIGITAL TÁCTIL / MOUSE EN TERRENO -->
          <div v-if="showSignaturePad" class="card stack-sm" style="padding:16px;background:#faf9f6;border:1px dashed #171716">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <div>
                <strong>Firma digital de recepción en pantalla (Táctil o Mouse)</strong>
                <div class="muted" style="font-size:12px">El trabajador puede firmar con el dedo (teléfono/tablet) o mouse para dejar constancia inmediata en el Acta.</div>
              </div>
              <div style="display:flex;gap:8px">
                <button type="button" class="btn btn-ghost btn-sm" @click="clearSignatureCanvas">Limpiar trazo</button>
                <button type="button" class="btn btn-primary btn-sm" @click="saveSignatureFromCanvas">Estampar firma en Acta</button>
              </div>
            </div>
            <canvas
              ref="signatureCanvas"
              width="520"
              height="140"
              style="width:100%;max-width:520px;height:140px;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;touch-action:none;cursor:crosshair"
              @mousedown="startDrawingSignature"
              @mousemove="drawSignature"
              @mouseup="stopDrawingSignature"
              @mouseleave="stopDrawingSignature"
              @touchstart="startDrawingSignature"
              @touchmove="drawSignature"
              @touchend="stopDrawingSignature"
            />
          </div>

          <p style="font-size:12px;line-height:1.5;margin:4px 0">
            En cumplimiento del Decreto Supremo N° 44, Art. 184 del Código del Trabajo y Ley N° 16.744, se deja constancia de que el trabajador individualizado ha recibido la Obligación de Informar los Riesgos Laborales (ODI / IRL), ejemplar del Reglamento Interno de Orden, Higiene y Seguridad (RIOHS), difusión de Procedimientos de Trabajo Seguro (PTS) y los Elementos de Protección Personal (EPP) detallados a continuación:
          </p>

          <div class="form-row-grid" style="gap:16px">
            <div>
              <h4 style="margin:0 0 6px;font-size:13px">1. Inducciones, Charlas y PTS Registrados ({{ trainings.length }})</h4>
              <ul v-if="trainings.length" style="margin:0;padding-left:18px;font-size:12px">
                <li v-for="t in trainings" :key="t.id">
                  <strong>{{ t.tipo_capacitacion_nombre }}</strong> — {{ fecha(t.fecha_realizacion) }} ({{ t.estado }})
                </li>
              </ul>
              <p v-else class="muted" style="font-size:12px">Sin registros de capacitación aún.</p>
            </div>
            <div>
              <h4 style="margin:0 0 6px;font-size:13px">2. Elementos de Protección Personal Entregados ({{ eppDeliveries.length }})</h4>
              <ul v-if="eppDeliveries.length" style="margin:0;padding-left:18px;font-size:12px">
                <li v-for="e in eppDeliveries" :key="e.id">
                  <strong>{{ e.categoria_epp_nombre || e.categoria_nombre || e.elemento }}</strong> (x{{ e.cantidad }}) — {{ fecha(e.fecha_entrega) }}
                </li>
              </ul>
              <p v-else class="muted" style="font-size:12px">Sin entregas de EPP registradas aún.</p>
            </div>
          </div>

          <div class="form-row-grid" style="gap:32px;margin-top:28px;padding-top:20px;text-align:center;font-size:12px;align-items:end">
            <div>
              <div v-if="workerSignatureDataUrl" style="margin-bottom:6px">
                <img :src="workerSignatureDataUrl" alt="Firma digital del trabajador" style="max-height:70px;max-width:220px;object-fit:contain;margin:0 auto;display:block" />
                <small style="font-size:10px;color:#166534;display:block">Firmado digitalmente en terreno ({{ signatureTimestamp }})</small>
              </div>
              <div style="border-top:1px solid #171716;padding-top:8px">
                <strong>{{ nombre }}</strong><br>
                <span>RUT: {{ record.rut || '________________' }}</span><br>
                <small class="muted">Firma y huella de recepción conforme del Trabajador</small>
              </div>
            </div>
            <div style="border-top:1px solid #171716;padding-top:8px">
              <strong>Departamento de Prevención de Riesgos / Jefatura</strong><br>
              <span>Constructora Tocal Limitada</span><br>
              <small class="muted">Firma del Relator / Prevencionista Responsable</small>
            </div>
          </div>
        </div>
        <dl class="facts facts--grid">
          <div><dt>Nombres</dt><dd>{{ record.nombres }}</dd></div>
          <div><dt>Apellido paterno</dt><dd>{{ record.apellido_paterno }}</dd></div>
          <div><dt>Apellido materno</dt><dd>{{ record.apellido_materno || '—' }}</dd></div>
          <div><dt>Cuenta de acceso web</dt><dd>{{ record.usuario_nombre || record.usuario_email || 'Sin cuenta web (solo ficha terreno)' }}</dd></div>
          <div v-if="canReadSensitive && Object.prototype.hasOwnProperty.call(record, 'rut')">
            <dt>RUT (dato restringido)</dt><dd>{{ record.rut || '—' }}</dd>
          </div>
        </dl>
      </div>

      <div class="stat-grid cols-3">
        <div class="card" style="padding:18px"><Building2 :size="18"/><p>Obras registradas</p><h2>{{ new Set(assignments.map(a => a.obra_id)).size }}</h2></div>
        <div class="card" style="padding:18px"><ShieldCheck :size="18"/><p>Asignaciones vigentes</p><h2>{{ countVigentes }}</h2></div>
        <div class="card" style="padding:18px"><BriefcaseBusiness :size="18"/><p>Cargos históricos</p><h2>{{ new Set(assignments.map(a => a.cargo_id)).size }}</h2></div>
      </div>

      <div class="card stack-sm" style="padding:24px">
        <h2>Historial laboral</h2>
        <p v-if="!sortedAssignments.length">Este trabajador todavía no tiene asignaciones registradas en la empresa.</p>
        <div v-else style="overflow-x:auto">
          <table style="width:100%;text-align:left;border-collapse:collapse">
            <thead><tr><th scope="col">Obra</th><th scope="col">Cargo</th><th scope="col">Inicio</th><th scope="col">Término</th><th scope="col">Estado</th></tr></thead>
            <tbody>
              <tr v-for="assignment in sortedAssignments" :key="assignment.id">
                <td>{{ assignment.obra_nombre || assignment.obra_id }}</td>
                <td>{{ assignment.cargo_nombre || assignment.cargo_id }}</td>
                <td>{{ fecha(assignment.fecha_inicio) }}</td>
                <td>{{ fecha(assignment.fecha_fin) }}</td>
                <td>{{ vigente(assignment) ? 'Vigente' : 'No vigente' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- BLOQUE 1: CICLO LABORAL, CONTRATO DE TRABAJO, DESCRIPTOR DE CARGO (2.2) Y SIMULADOR DE FINIQUITO -->
      <div v-if="laborCycle" class="card stack-sm" style="padding:24px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">RECURSOS HUMANOS · CICLO LABORAL COMPLETO Y AUDITORÍA MPS</div>
            <h2 style="margin:4px 0 0">Contrato de Trabajo, Anexos, Descriptor de Cargo (Ítem 2.2) y Finiquito Legal</h2>
            <p class="muted" style="margin:4px 0 0">Control de modalidad contractual, alerta automática Art. 159 N° 4 y simulador de finiquito conforme a formato oficial TOCAL.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button
              v-if="canManagePrev"
              type="button"
              class="btn btn-primary btn-sm"
              @click="openCreateContractModal"
            >
              + Nuevo Contrato por Cargo
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              @click="showPrintableContract = !showPrintableContract; showPrintableFiniquito = false; showPrintableLegalDefense = false"
            >
              {{ showPrintableContract ? 'Ocultar Contrato / Descriptor' : 'Contrato + Descriptor Cargo 2.2 (PDF)' }}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              style="border-color:#bbf7d0;background:#f0fdf4;color:#166534;font-weight:700"
              @click="showPrintableLegalDefense = !showPrintableLegalDefense; showPrintableContract = false; showPrintableFiniquito = false"
            >
              {{ showPrintableLegalDefense ? 'Ocultar Expediente Defensa' : 'Expediente Defensa Judicial Art. 184 (PDF)' }}
            </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                @click="printAnexoCambioHito"
              >
                Ver Anexo Hito (`T.OBRA / TICM`) (PDF)
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                style="border-color:#bae6fd;background:#f0f9ff;color:#0369a1;font-weight:700"
                @click="printMonthlyPayslipDay25"
              >
                Liquidación Sueldo Día 25 (`Ítem 2.4 S11`)
              </button>
              <button
              type="button"
              class="btn btn-ghost btn-sm"
              @click="printPazYSalvoBodega"
            >
              Paz y Salvo Bodega (Herramientas)
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click="showPrintableFiniquito = !showPrintableFiniquito; showPrintableContract = false; showPrintableLegalDefense = false"
            >
              {{ showPrintableFiniquito ? 'Ocultar Finiquito Oficial' : 'Simulador y Finiquito Oficial (PDF)' }}
            </button>
          </div>
        </div>

        <!-- LISTADO Y SELECTOR DE CONTRATOS POR CARGO -->
        <div v-if="laborCycle.contratos && laborCycle.contratos.length" class="stack-sm" style="margin-top:14px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <strong style="font-size:13px;text-transform:uppercase;letter-spacing:0.04em">Contratos registrados por cargo ({{ laborCycle.contratos.length }})</strong>
              <div class="muted" style="font-size:11.5px">Cada cargo desempeñado por el trabajador cuenta con su contrato individual, descriptor 2.2 y anexos independientes.</div>
            </div>
            <button v-if="canManagePrev" type="button" class="btn btn-ghost btn-sm" style="font-size:11.5px" @click="openCreateContractModal">
              + Agregar otro contrato / cargo
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:4px">
            <div
              v-for="c in laborCycle.contratos"
              :key="c.id"
              class="card"
              :style="c.es_activo
                ? 'padding:10px 12px;border:2px solid #0284c7;background:#f0f9ff;cursor:default'
                : 'padding:10px 12px;border:1px solid #cbd5e1;background:#fff;cursor:pointer'"
              @click="!c.es_activo && selectContract(c.id)"
            >
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
                <strong style="font-size:13px;color:#0f172a">{{ c.cargo_nombre }}</strong>
                <span
                  class="badge"
                  :style="c.es_activo
                    ? 'background:#0284c7;color:#fff;font-size:10px;font-weight:700'
                    : 'background:#f1f5f9;color:#475569;font-size:10px'"
                >
                  {{ c.es_activo ? 'Activo en vista' : 'Seleccionar' }}
                </span>
              </div>
              <div class="muted" style="font-size:11.5px;margin-top:2px">
                Obra: <strong>{{ c.obra_nombre || 'Casa Matriz' }}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:6px;border-top:1px dashed #cbd5e1;padding-top:4px">
                <span>{{ c.tipo_contrato === 'indefinido' ? 'Indefinido' : c.tipo_contrato === 'plazo_fijo' ? 'Plazo Fijo' : 'Por Obra' }} · {{ formatClp(c.sueldo_base_clp) }}</span>
                <span>{{ c.anexos_count }} anexo(s)</span>
              </div>
            </div>
          </div>
        </div>

        <!-- FASE 7 BLOQUE 1 (LEVANTAMIENTO ALEJANDRO NILO): EXPEDIENTE DE DEFENSA JUDICIAL Y DEBIDA DILIGENCIA ART. 184 CT -->
        <div v-if="showPrintableLegalDefense && laborCycle.dossier_defensa_judicial_art184" class="card stack-sm" style="padding:24px;background:#fff;border:2px solid #166534;margin-top:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #166534;padding-bottom:12px;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow" style="color:#166534;font-weight:800">EXPEDIENTE DE DEFENSA JUDICIAL Y DEBIDA DILIGENCIA EMPRESARIAL · ART. 184 CÓDIGO DEL TRABAJO</div>
              <h3 style="margin:4px 0">DOSSIER PROBATORIO INDIVIDUAL — {{ nombre }} (RUT: {{ record.rut || '—' }})</h3>
              <small class="muted">{{ laborCycle.dossier_defensa_judicial_art184.norma_base }} · Cargo: {{ laborCycle.contrato?.cargo_nombre }} · Obra: {{ laborCycle.contrato?.obra_nombre }}</small>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="badge" style="background:#dcfce7;color:#166534;font-weight:800;padding:6px 10px">
                {{ laborCycle.dossier_defensa_judicial_art184.estado_blindaje }}
              </span>
              <button type="button" class="btn btn-primary btn-sm" @click="printDedicatedArt184DefenseDossier">Ver Dossier Dedicado A4 (PDF)</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="showPrintableLegalDefense = false">Cerrar</button>
            </div>
          </div>

          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr style="background:#f0fdf4">
                  <th style="padding:8px">Pilar de Debida Diligencia (Art. 184 CT / DS 44)</th>
                  <th style="padding:8px">Exigencia Probatoria en Juicio / Fiscalización</th>
                  <th style="padding:8px">Evidencia Trazable en Plataforma TOCAL</th>
                  <th style="padding:8px">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in laborCycle.dossier_defensa_judicial_art184.pilares" :key="p.numero" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><strong>{{ p.exigencia_judicial }}</strong></td>
                  <td style="padding:8px;font-style:italic;color:#475569">{{ p.pregunta_juez }}</td>
                  <td style="padding:8px">{{ p.evidencia_respaldo }}</td>
                  <td style="padding:8px">
                    <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ p.estado }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- ALERTA LEGAL DE PRÓRROGAS ART. 159 N° 4 -->
        <div
          class="notice"
          :class="laborCycle.contrato?.alerta_indefinido ? 'bad' : ''"
          :style="laborCycle.contrato?.alerta_indefinido
            ? 'background:#fee2e2;border:1px solid #fecaca;color:#991b1b;font-weight:600'
            : 'background:#f0fdf4;border:1px solid #bbf7d0;color:#166534'"
        >
          {{ laborCycle.contrato?.alerta_legal_texto }}
        </div>

        <div class="stat-grid cols-4">
          <div class="card" style="padding:14px">
            <small class="muted">Modalidad Contractual</small>
            <div style="margin-top:4px">
              <strong style="font-size:1.05rem;text-transform:uppercase">
                {{ laborCycle.contrato?.tipo_contrato === 'indefinido' ? 'Indefinido' : laborCycle.contrato?.tipo_contrato === 'plazo_fijo' ? 'Plazo Fijo' : 'Por Obra o Faena' }}
              </strong>
            </div>
            <small class="muted">Ingreso: {{ fecha(laborCycle.contrato?.fecha_ingreso) }}</small>
          </div>
          <div class="card" style="padding:14px">
            <small class="muted">Sueldo Base + Gratificación</small>
            <div style="margin-top:4px">
              <strong style="font-size:1.05rem">{{ formatClp(laborCycle.contrato?.sueldo_base_clp) }}</strong>
            </div>
            <small class="muted">+ {{ formatClp(laborCycle.contrato?.gratificacion_mensual_clp) }} gratif. legal</small>
          </div>
          <div class="card" style="padding:14px">
            <small class="muted">Anexos y Prórrogas</small>
            <div style="margin-top:4px">
              <strong style="font-size:1.05rem">{{ laborCycle.contrato?.anexos_count || 0 }} anexo(s)</strong>
            </div>
            <small class="muted">Vencimiento: {{ fecha(laborCycle.contrato?.fecha_vencimiento_contrato) }}</small>
          </div>
          <div class="card" style="padding:14px">
            <small class="muted">Provisión Finiquito Estimada</small>
            <div style="margin-top:4px">
              <strong style="font-size:1.05rem;color:#ea580c">{{ formatClp(laborCycle.simulacion_finiquito?.total_liquido_pagar_clp) }}</strong>
            </div>
            <small class="muted">{{ laborCycle.simulacion_finiquito?.total_dias_feriado }} días feriado prop.</small>
          </div>
        </div>

        <!-- FORMULARIOS DE ACTUALIZACIÓN DE CONTRATO Y REGISTRO DE ANEXOS -->
        <!-- FASE 2 EXPANSIÓN 2: FICHA SOCIO-LABORAL, TALLAS EPP, BANCO Y CONTACTO DE EMERGENCIA (Ficha Tocal.xls / PLANILLA PERSONAL) -->
        <div class="card stack-sm" style="padding:16px;background:#f8fafc;border:1px solid #e2e8f0">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <strong style="font-size:13.5px">Ficha Socio-Laboral TOCAL (`Ficha Tocal.xls` y `PLANILLA PERSONAL OBRA`)</strong>
              <div class="muted" style="font-size:12px">Datos bancarios para pago de remuneraciones, tallas de EPP para bodega, contacto de emergencia y código de hito de obra.</div>
            </div>
            <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">
              Hito Obra: {{ laborCycle.contrato?.codigo_hito_obra || 'T.OBRA' }}
            </span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;font-size:12.5px">
            <div>
              <span class="muted">Pago Remuneraciones y Sueldo Líquido:</span><br>
              <strong>{{ laborCycle.contrato?.banco }} · {{ laborCycle.contrato?.tipo_cuenta }}</strong><br>
              <small>N° Cta: <code>{{ laborCycle.contrato?.numero_cuenta }}</code> · Líquido Pactado: <strong>{{ formatClp(laborCycle.contrato?.sueldo_liquido_pactado_clp) }}</strong></small>
            </div>
            <div>
              <span class="muted">Caja Compensación y Bodega (`Ficha Tocal.xls`):</span><br>
              <strong>Crédito Caja Comp.: {{ laborCycle.contrato?.creditos_caja_compensacion || 'NO' }}</strong><br>
              <small style="color:#15803d;font-weight:700"> (Conforme) Paz y Salvo Bodega (Herramientas / EPP sin cargos)</small>
            </div>
            <div>
              <span class="muted">Tallas Ropa y EPP (Bodega):</span><br>
              <strong>Calzado: {{ laborCycle.contrato?.talla_calzado }} · Camisa/Geólogo: {{ laborCycle.contrato?.talla_camisa_geologo }}</strong><br>
              <small>Pantalón: {{ laborCycle.contrato?.talla_pantalon }} · Guantes: {{ laborCycle.contrato?.talla_guantes }}</small>
            </div>
            <div>
              <span class="muted">Contacto de Emergencia:</span><br>
              <strong>{{ laborCycle.contrato?.emergencia_nombre }} ({{ laborCycle.contrato?.emergencia_parentesco }})</strong><br>
              <small>Tel: {{ laborCycle.contrato?.emergencia_telefono }}</small>
            </div>
          </div>
          <div class="muted" style="font-size:11.5px;border-top:1px dashed #cbd5e1;padding-top:6px">
            <strong>Normativa General Ficha Tocal (`Ficha Tocal.xls`):</strong> {{ laborCycle.contrato?.regla_cierre_dia_25 }}
          </div>
          <!-- FASE 30 BLOQUE 3: LIBRO DE ASISTENCIA (ÍTEM 2.3 S11) Y CALCULADORA DE HORAS EXTRA AL 50% AL CORTE DÍA 25 -->
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-top:1px solid #e2e8f0;padding-top:10px;margin-top:4px;font-size:12px">
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <strong>Libro Asistencia (Ítem 2.3 S11) y Horas Extra 50% (Corte Día 25):</strong>
              <label style="display:inline-flex;align-items:center;gap:4px">
                Días mes:
                <input v-model.number="daysWorkedMonth25" type="number" min="1" max="30" style="width:58px;padding:4px 6px" />
              </label>
              <label style="display:inline-flex;align-items:center;gap:4px">
                Hrs Extra (50%):
                <input v-model.number="overtimeHours50" type="number" min="0" max="60" style="width:62px;padding:4px 6px" />
              </label>
              <span>Valor Hr 50%: <strong>{{ formatClp(attendance23AndOvertime.valorHoraExtra50Clp) }}</strong> · Total Sobretiempo: <strong style="color:#15803d">{{ formatClp(attendance23AndOvertime.totalHorasExtraClp) }}</strong></span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" @click="printAttendance23AndOvertimeSheet">
              Hoja Asistencia 2.3 + Hrs Extra (PDF)
            </button>
          </div>
        </div>

        <div v-if="canManagePrev" class="split-grid" style="margin-top:6px">
          <details class="create-drawer create-drawer--inline">
            <summary class="create-drawer__trigger">Actualizar Contrato, Ficha Tocal (Banco, Tallas EPP y Emergencia)</summary>
            <form class="stack-sm" @submit.prevent="submitUpdateContract">
              <div class="form-row-grid">
                <label style="font-size:12px">Tipo de Contrato
                  <select v-model="contractForm.tipo_contrato" style="padding:8px;width:100%">
                    <option value="por_obra">Por Obra o Faena Determinada</option>
                    <option value="plazo_fijo">Plazo Fijo</option>
                    <option value="indefinido">Indefinido</option>
                  </select>
                </label>
                <label style="font-size:12px">Código Hito Faena (`PLANILLA PERSONAL`)
                  <select v-model="contractForm.codigo_hito_obra" style="padding:8px;width:100%">
                    <option value="T.OBRA (Término de Obra)">T.OBRA — Término de Obra</option>
                    <option value="TICM (Instalación Canopy / Metálica)">TICM — Término Inst. Canopy / Metálica</option>
                    <option value="TIEMM (Instalación Estanques / Mecánica)">TIEMM — Término Inst. Estanques / Mecánica</option>
                    <option value="IPTAS (Instalación Piping y Tanques)">IPTAS — Instalación Piping y Tanques</option>
                    <option value="TCE (Término Construcción Edificio)">TCE — Término Construcción Edificio</option>
                  </select>
                </label>
                <label style="font-size:12px">Cargo en Contrato (Ítem 2.2)
                  <input v-model="contractForm.cargo_nombre" required style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Fecha Ingreso
                  <input v-model="contractForm.fecha_ingreso" type="date" required style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Vencimiento Plazo / Faena
                  <input v-model="contractForm.fecha_vencimiento_contrato" type="date" style="padding:8px;width:100%" />
                </label>
              </div>
              <div class="form-row-grid">
                <label style="font-size:12px">Sueldo Base Mensual ($ CLP)
                  <input v-model.number="contractForm.sueldo_base_clp" type="number" min="400000" step="10000" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Gratificación Mensual ($ CLP)
                  <input v-model.number="contractForm.gratificacion_mensual_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Colación ($ CLP)
                  <input v-model.number="contractForm.colacion_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Movilización ($ CLP)
                  <input v-model.number="contractForm.movilizacion_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
                </label>
              </div>
              <div class="form-row-grid">
                <label style="font-size:12px">Banco
                  <input v-model="contractForm.banco" placeholder="BancoEstado / Santander / Chile" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Tipo Cuenta
                  <input v-model="contractForm.tipo_cuenta" placeholder="CuentaRUT / Vista / Corriente" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">N° Cuenta Bancaria
                  <input v-model="contractForm.numero_cuenta" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">AFP / Previsión Salud
                  <input v-model="contractForm.afp" placeholder="AFP Modelo / FONASA" style="padding:8px;width:100%" />
                </label>
              </div>
              <div class="form-row-grid">
                <label style="font-size:12px">Talla Calzado Seguridad
                  <input v-model="contractForm.talla_calzado" placeholder="42" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Talla Camisa / Geólogo
                  <input v-model="contractForm.talla_camisa_geologo" placeholder="M / L / XL" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Talla Pantalón
                  <input v-model="contractForm.talla_pantalon" placeholder="44 / 46 / 48" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Contacto Emergencia y Teléfono
                  <input v-model="contractForm.emergencia_telefono" placeholder="+56 9 XXXX XXXX" style="padding:8px;width:100%" />
                </label>
              </div>
              <button type="submit" class="btn btn-sm" :disabled="prevSaving">Guardar Contrato y Ficha Tocal</button>
            </form>
          </details>

          <details class="create-drawer create-drawer--inline">
            <summary class="create-drawer__trigger">Registrar Anexo de Prórroga / Modificación ({{ laborCycle.contrato?.anexos_count || 0 }} registrados)</summary>
            <form class="stack-sm" @submit.prevent="submitAddAnnex">
              <div class="form-row-grid">
                <label style="font-size:12px">Fecha del Anexo
                  <input v-model="annexForm.fecha_anexo" type="date" required style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Nuevo Vencimiento
                  <input v-model="annexForm.nuevo_vencimiento" type="date" required style="padding:8px;width:100%" />
                </label>
              </div>
              <label style="font-size:12px">Materia / Glosa del Anexo
                <input v-model="annexForm.glosa_anexo" required placeholder="Ej: Anexo N° 2 Prórroga Plazo Fijo / Cambio de Obra" style="padding:8px;width:100%" />
              </label>
              <button type="submit" class="btn btn-sm" :disabled="prevSaving">Emitir y registrar Anexo</button>
            </form>
          </details>
        </div>

        <!-- DOCUMENTO IMPRIMIBLE 1: CONTRATO DE TRABAJO OFICIAL TOCAL + DESCRIPTOR DE CARGO (ÍTEM 2.2) -->
        <div v-if="showPrintableContract" class="card stack-sm" style="padding:24px;background:#fff;border:2px solid #0f172a;margin-top:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONSTRUCTORA TOCAL LIMITADA · RUT 76.022.955-5 · DOCUMENTO LABORAL OFICIAL (`CONTRATO DE TRABAJO.doc`)</div>
              <h3 style="margin:4px 0">CONTRATO INDIVIDUAL DE TRABAJO Y ANEXO DESCRIPTOR DE CARGO (ÍTEM 2.2 MPS)</h3>
              <small class="muted">Código del Trabajo Arts. 10 y 159 · Ley N° 21.327 Modernización DT · Estándar COPEC / Aramco</small>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-primary btn-sm" @click="printDedicatedContractAndDescriptor">Ver Contrato + Descriptor A4 (PDF)</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="showPrintableContract = false">Cerrar</button>
            </div>
          </div>

          <div style="font-size:12.5px;line-height:1.55;display:grid;gap:8px">
            <p style="margin:0">
              En Terreno de Obra / Linares, a <strong>{{ fecha(laborCycle.contrato?.fecha_ingreso) }}</strong>, entre la empresa <strong>{{ laborCycle.contrato?.empleador_razon_social || 'CONSTRUCTORA TOCAL LTDA.' }}</strong>, RUT <strong>{{ laborCycle.contrato?.empleador_rut || '76.022.955-5' }}</strong>, representada legalmente por <strong>{{ laborCycle.contrato?.empleador_representante_legal || 'Don JULIO ROBERT MATURANA' }}</strong>, RUT <strong>{{ laborCycle.contrato?.empleador_representante_rut || '10.210.758-6' }}</strong>, domiciliado en <strong>{{ laborCycle.contrato?.empleador_domicilio_legal || 'Fundo La Granja, Lote 10, Oficina B, Linares' }}</strong>, correo electrónico <code>{{ laborCycle.contrato?.empleador_correo_legal || 'constructora@tocal.cl' }}</code>, en adelante el «EMPLEADOR», y don(ña) <strong>{{ nombre }}</strong>, RUT <strong>{{ record.rut || '—' }}</strong>, nacionalidad {{ laborCycle.contrato?.nacionalidad }}, estado civil {{ laborCycle.contrato?.estado_civil }}, nacido(a) el {{ fecha(laborCycle.contrato?.fecha_nacimiento) }}, correo electrónico para notificaciones DT (Ley N° 21.327) <code>{{ laborCycle.contrato?.correo_electronico_dt || 'registrado@tocal.cl' }}</code>, en adelante el «TRABAJADOR», se ha convenido el siguiente Contrato Individual de Trabajo:
            </p>
            <p style="margin:0">
              <strong>PRIMERO (Alcance de las Actividades y Declaración):</strong> El EMPLEADOR contrata al TRABAJADOR, quien acepta y se compromete a desempeñar la actividad de <strong>{{ laborCycle.contrato?.cargo_nombre }}</strong> en la obra denominada <strong>«{{ laborCycle.contrato?.obra_nombre }}»</strong>, sin perjuicio de las labores descritas en el Descriptor de Cargo adjunto (Ítem 2.2).
            </p>
            <p style="margin:0">
              <strong>SEGUNDO (Obligaciones Adicionales, Seguridad y Bodega — `CONTRATO DE TRABAJO.doc`):</strong> El TRABAJADOR se compromete a: 1) Marcar tarjeta o firmar en orden cronológico el Libro de Asistencia (hora de entrada, salida y colación); 2) Cumplir las disposiciones de los Procedimientos de Trabajo Seguro (PTS) y utilizar correctamente los EPP; 3) Informar a su jefe directo y al APR todo incidente o accidente dentro del mismo día de su ocurrencia; y 4) Solicitar al Bodeguero las herramientas e insumos necesarios y devolverlos limpios y en buen estado, informando cualquier desperfecto o deterioro.
            </p>
            <p style="margin:0">
              <strong>TERCERO (Jornada de Trabajo):</strong> La jornada ordinaria de trabajo será de <strong>{{ laborCycle.contrato?.horario_lunes_jueves || 'Lunes a Jueves: De 08:00 Hrs. a 13:00 Hrs. y de 14:00 Hrs. a 18:00 Hrs.' }}</strong> y <strong>{{ laborCycle.contrato?.horario_viernes || 'Viernes: De 08:00 Hrs. a 14:00 Hrs.' }}</strong> ({{ laborCycle.contrato?.jornada }}).
            </p>
            <p style="margin:0">
              <strong>CUARTO (Horas Extraordinarias y Remuneraciones):</strong> Las horas extraordinarias se pagarán con el recargo legal del <strong>cincuenta por ciento (50%)</strong> conjuntamente con el sueldo. El Empleador pagará por mes vencido un Sueldo Base mensual de <strong>{{ formatClp(laborCycle.contrato?.sueldo_base_clp) }}</strong>, más Gratificación Legal mensual de <strong>{{ formatClp(laborCycle.contrato?.gratificacion_mensual_clp) }}</strong>, colación de <strong>{{ formatClp(laborCycle.contrato?.colacion_clp) }}</strong> y movilización de <strong>{{ formatClp(laborCycle.contrato?.movilizacion_clp) }}</strong> (Sueldo Líquido referencial pactado: <strong>{{ formatClp(laborCycle.contrato?.sueldo_liquido_pactado_clp) }}</strong> · Cierre mensual día 25). Previsión: <strong>{{ laborCycle.contrato?.afp }}</strong> · Salud: <strong>{{ laborCycle.contrato?.salud }}</strong>.
            </p>
            <p style="margin:0">
              <strong>QUINTO (Cargo de Herramientas y Duración del Contrato):</strong> El TRABAJADOR responde por el cuidado de las herramientas y equipos entregados a su cargo por Bodega. El presente contrato se celebra bajo modalidad <strong>{{ laborCycle.contrato?.tipo_contrato === 'indefinido' ? 'INDEFINIDO' : laborCycle.contrato?.tipo_contrato === 'plazo_fijo' ? 'A PLAZO FIJO' : 'POR OBRA O FAENA DETERMINADA (' + (laborCycle.contrato?.codigo_hito_obra || 'T.OBRA') + ')' }}</strong>, con vigencia hasta el <strong>{{ fecha(laborCycle.contrato?.fecha_vencimiento_contrato) }}</strong> o conclusión del hito que le dio origen.
            </p>
          </div>

          <div class="card stack-sm" style="padding:14px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px">
            <strong>{{ laborCycle.descriptor_cargo?.codigo_mps }} — {{ laborCycle.descriptor_cargo?.cargo }}</strong>
            <p style="margin:2px 0"><strong>Objetivo del cargo:</strong> {{ laborCycle.descriptor_cargo?.objetivo }}</p>
            <div class="form-row-grid" style="gap:14px">
              <div>
                <strong>Funciones específicas obligatorias:</strong>
                <ul style="margin:4px 0 0;padding-left:18px">
                  <li v-for="(fn, idx) in laborCycle.descriptor_cargo?.funciones || []" :key="idx">{{ fn }}</li>
                </ul>
              </div>
              <div>
                <strong>Riesgos críticos y EPP obligatorios del cargo:</strong>
                <ul style="margin:4px 0 0;padding-left:18px">
                  <li v-for="(rk, idx) in laborCycle.descriptor_cargo?.riesgos_criticos || []" :key="'r'+idx">{{ rk }}</li>
                  <li v-for="(ep, idx) in laborCycle.descriptor_cargo?.epp_obligatorios || []" :key="'e'+idx"><em>EPP:</em> {{ ep }}</li>
                </ul>
              </div>
            </div>
          </div>

          <div class="form-row-grid" style="gap:32px;margin-top:20px;padding-top:16px;text-align:center;font-size:12px;align-items:end">
            <div>
              <div v-if="workerSignatureDataUrl" style="margin-bottom:6px">
                <img :src="workerSignatureDataUrl" alt="Firma digital del trabajador" style="max-height:60px;margin:0 auto;display:block" />
              </div>
              <div style="border-top:1px solid #0f172a;padding-top:6px">
                <strong>{{ nombre }}</strong><br>RUT: {{ record.rut || '—' }} · Firma del Trabajador
              </div>
            </div>
            <div style="border-top:1px solid #0f172a;padding-top:6px">
              <strong>CONSTRUCTORA TOCAL LIMITADA · RUT 76.022.955-5</strong><br>p.p. Don Julio Robert Maturana (RUT 10.210.758-6) · Representante Legal Empleador
            </div>
          </div>
        </div>

        <!-- DOCUMENTO IMPRIMIBLE 2: SIMULADOR Y GENERADOR DE FINIQUITO OFICIAL (FINIQUITO.docx / Calculo Finiquito.xls) -->
        <div v-if="showPrintableFiniquito" class="card stack-sm" style="padding:24px;background:#fff;border:2px solid #0f172a;margin-top:12px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">SIMULADOR DE LIQUIDACIÓN Y GENERADOR DE FINIQUITO LEGAL (ART. 177 CÓDIGO DEL TRABAJO)</div>
              <h3 style="margin:4px 0">FINIQUITO DE CONTRATO DE TRABAJO — CONSTRUCTORA TOCAL LIMITADA</h3>
              <small class="muted">Cálculo automático de feriado proporcional, días hábiles/inhábiles, remuneración pendiente e indemnizaciones</small>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button v-if="canManagePrev" type="button" class="btn btn-sm" :disabled="prevSaving" @click="submitEmitFiniquito">
                Guardar / Emitir Finiquito en Historial
              </button>
              <button type="button" class="btn btn-primary btn-sm" @click="printDedicatedOfficialFiniquito">Ver Finiquito Oficial A4 (PDF)</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="showPrintableFiniquito = false">Cerrar</button>
            </div>
          </div>

          <div class="form-row-grid" style="background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0">
            <label style="font-size:12px">Causal Legal de Término
              <select v-model="finiquitoForm.causal" style="padding:8px;width:100%" @change="recalculateFiniquito">
                <option v-for="c in laborCycle.simulacion_finiquito?.causales_disponibles || []" :key="c.codigo" :value="c.codigo">
                  {{ c.glosa }}
                </option>
              </select>
            </label>
            <label style="font-size:12px">Fecha de Término de Relación Laboral
              <input v-model="finiquitoForm.fecha_termino" type="date" style="padding:8px;width:100%" @change="recalculateFiniquito" />
            </label>
            <label style="font-size:12px">Días Hábiles de Vacaciones ya Tomados
              <input v-model.number="finiquitoForm.dias_vacaciones_tomados" type="number" min="0" step="0.5" style="padding:8px;width:100%" @change="recalculateFiniquito" />
            </label>
          </div>

          <div style="font-size:12.5px;line-height:1.55;display:grid;gap:8px;margin-top:6px">
            <p style="margin:0">
              <strong>PRIMERO:</strong> Don(ña) <strong>{{ nombre }}</strong>, RUT <strong>{{ record.rut || '—' }}</strong>, declara haber prestado servicios a <strong>CONSTRUCTORA TOCAL LIMITADA</strong> en calidad de <strong>{{ laborCycle.contrato?.cargo_nombre }}</strong> en la Obra <strong>«{{ laborCycle.contrato?.obra_nombre }}»</strong>, desde el <strong>{{ fecha(laborCycle.simulacion_finiquito?.fecha_inicio) }}</strong> hasta el <strong>{{ fecha(laborCycle.simulacion_finiquito?.fecha_termino) }}</strong> ({{ laborCycle.simulacion_finiquito?.dias_corridos }} días corridos · {{ laborCycle.simulacion_finiquito?.meses_trabajados }} meses), fecha en que su contrato terminó por la causal de: <strong>{{ laborCycle.simulacion_finiquito?.causal_glosa }}</strong>.
            </p>
            <p style="margin:0">
              <strong>SEGUNDO (Liquidación de Haberes y Descuentos):</strong> Don(ña) <strong>{{ nombre }}</strong> declara recibir en este acto, a su entera satisfacción, las sumas que a continuación se detallan:
            </p>
          </div>

          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px">
              <thead>
                <tr style="background:#f1f5f9">
                  <th style="padding:8px;text-align:left">Concepto / Haberes del Finiquito</th>
                  <th style="padding:8px;text-align:left">Base de Cálculo (`Calculo Finiquito.xls`)</th>
                  <th style="padding:8px;text-align:right">Monto ($ CLP)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding:6px 8px"><strong>1. Feriado Proporcional / Vacaciones Pendientes</strong></td>
                  <td style="padding:6px 8px">{{ laborCycle.simulacion_finiquito?.dias_habiles_pendientes }} días hábiles + {{ laborCycle.simulacion_finiquito?.dias_inhabiles }} inhábiles = <strong>{{ laborCycle.simulacion_finiquito?.total_dias_feriado }} días</strong> × {{ formatClp(laborCycle.simulacion_finiquito?.valor_dia_feriado_clp) }}/día</td>
                  <td style="padding:6px 8px;text-align:right"><strong>{{ formatClp(laborCycle.simulacion_finiquito?.monto_feriado_proporcional_clp) }}</strong></td>
                </tr>
                <tr>
                  <td style="padding:6px 8px"><strong>2. Remuneración y Gratificación Días Trabajados del Mes</strong></td>
                  <td style="padding:6px 8px">{{ laborCycle.simulacion_finiquito?.dias_trabajados_mes }} días trabajados en el mes de término</td>
                  <td style="padding:6px 8px;text-align:right">{{ formatClp(laborCycle.simulacion_finiquito?.remuneracion_pendiente_clp) }}</td>
                </tr>
                <tr>
                  <td style="padding:6px 8px"><strong>3. Asignaciones No Imponibles Proporcionales (Colación / Movilización)</strong></td>
                  <td style="padding:6px 8px">Proporcional {{ laborCycle.simulacion_finiquito?.dias_trabajados_mes }} días</td>
                  <td style="padding:6px 8px;text-align:right">{{ formatClp(laborCycle.simulacion_finiquito?.asignaciones_no_imponibles_clp) }}</td>
                </tr>
                <tr v-if="laborCycle.simulacion_finiquito?.indemnizacion_termino_obra_clp > 0" style="background:#f0fdf4">
                  <td style="padding:6px 8px">
                    <strong style="color:#166534">4. Indemnización Legal por Término de Obra o Faena (Ley N° 21.122 · Art. 163 inc. 3°)</strong>
                  </td>
                  <td style="padding:6px 8px">
                    <strong>2,5 días por mes trabajado</strong> ({{ laborCycle.simulacion_finiquito?.dias_indemnizacion_obra_ley21122 }} días × {{ formatClp(laborCycle.simulacion_finiquito?.valor_dia_feriado_clp) }}/día · Causal Art. 159 N° 5 Hito de Obra)
                  </td>
                  <td style="padding:6px 8px;text-align:right"><strong style="color:#166534">{{ formatClp(laborCycle.simulacion_finiquito?.indemnizacion_termino_obra_clp) }}</strong></td>
                </tr>
                <tr v-if="laborCycle.simulacion_finiquito?.indemnizacion_anios_servicio_clp > 0">
                  <td style="padding:6px 8px"><strong>5. Indemnización por Años de Servicio y Sustitutiva Aviso Previo (Art. 161)</strong></td>
                  <td style="padding:6px 8px">Causal Necesidades de la Empresa</td>
                  <td style="padding:6px 8px;text-align:right">{{ formatClp((laborCycle.simulacion_finiquito?.indemnizacion_anios_servicio_clp || 0) + (laborCycle.simulacion_finiquito?.indemnizacion_mes_aviso_clp || 0)) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr style="background:#fff7ed;border-top:2px solid #ea580c">
                  <td colspan="2" style="padding:8px"><strong>TOTAL LÍQUIDO A PAGAR EN FINIQUITO</strong></td>
                  <td style="padding:8px;text-align:right;font-size:1.05rem"><strong style="color:#ea580c">{{ formatClp(laborCycle.simulacion_finiquito?.total_liquido_pagar_clp) }}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div style="font-size:11.5px;line-height:1.5;margin:4px 0;color:#334155;display:grid;gap:6px">
            <p style="margin:0">
              <strong>TERCERO (Pago por Transferencia Electrónica — `FINIQUITO.docx`):</strong> El pago de la suma total líquida de <strong>{{ formatClp(laborCycle.simulacion_finiquito?.total_liquido_pagar_clp) }}</strong> se efectúa por el Empleador en este mismo y único acto mediante <strong>transferencia electrónica</strong> a la cuenta bancaria del Trabajador ({{ laborCycle.contrato?.banco }} · N° {{ laborCycle.contrato?.numero_cuenta }}), quien declara recibirla a su entera y total satisfacción, contando además con Paz y Salvo de Bodega de Obra.
            </p>
            <p style="margin:0">
              <strong>CUARTO, QUINTO, SEXTO Y SÉPTIMO (Poder Liberatorio, Finiquito Amplio y Renuncia de Acciones Art. 485 CT):</strong> Don(ña) <strong>{{ nombre }}</strong> deja constancia que durante todo el tiempo que prestó servicios a <strong>CONSTRUCTORA TOCAL LTDA.</strong> recibió oportunamente el total de sus remuneraciones, horas extraordinarias, feriados e imposiciones previsionales, otorgando el más amplio, total, definitivo y completo finiquito, sin reserva alguna de derechos, renunciando y desistiéndose expresamente de toda acción administrativa o judicial (incluidas las acciones de tutela de derechos fundamentales de los Arts. 485 y siguientes del Código del Trabajo y Ley N° 16.744) y aceptando el pleno poder liberatorio y carácter transaccional de este instrumento.
            </p>
            <p style="margin:0">
              <strong>OCTAVO (Declaración Jurada Ley N° 14.908 y Ley N° 21.389 Registro Nacional de Deudores de Pensiones de Alimentos):</strong> De conformidad con el artículo 13 de la Ley N° 14.908 y la Ley N° 21.389, el Empleador declara que a la fecha de término de la relación laboral ha consultado el Registro Nacional de Deudores de Pensiones de Alimentos y no mantiene retenciones judiciales pendientes con cargo a las indemnizaciones de los Arts. 161, 162 y 163 del Código del Trabajo, liberando en este acto al Notario / Ministro de Fe autorizante de toda responsabilidad. Se firma en tres ejemplares.
            </p>
          </div>

          <div class="form-row-grid" style="gap:24px;margin-top:18px;padding-top:14px;text-align:center;font-size:11.5px">
            <div style="border-top:1px solid #0f172a;padding-top:6px">
              <strong>{{ nombre }}</strong><br>RUT: {{ record.rut || '—' }} · Firma y Huella Trabajador
            </div>
            <div style="border-top:1px solid #0f172a;padding-top:6px">
              <strong>CONSTRUCTORA TOCAL LIMITADA</strong><br>RUT 76.022.955-5 · Rep. Legal: Julio Robert Maturana
            </div>
            <div style="border-top:1px solid #0f172a;padding-top:6px">
              <strong>MINISTRO DE FE (Notario / Inspector DT)</strong><br>Timbre y Certificación Art. 177
            </div>
          </div>
        </div>
      </div>

      <WorkerDocumentsPanel
        :empresa-id="empresaId"
        :trabajador-id="trabajadorId"
        :assignments="assignments"
        :permissions="permissions"
      />

      <!-- Etapa 9: Habilitación Preventiva, Hombre Nuevo (RF-06), Capacitaciones/PTS (RF-07/08) y EPP (RF-09) -->
      <div class="card stack-sm" style="padding:24px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h2 style="margin:0">Prevención de Riesgos: Habilitación, Hombre Nuevo, PTS/Capacitaciones y EPP</h2>
            <p class="muted" style="margin:4px 0 0">Trazabilidad integral de inducción, procedimientos de trabajo seguro (PTS), evaluaciones y entregas de EPP.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printExclusiveEppForm28">
              Ficha Exclusiva EPP (Ítem 2.8 S11)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportWorkerPreventionCsv">
              Exportar Cursos y EPP (CSV)
            </button>
            <button
              v-if="canManagePrev"
              class="btn btn-primary btn-sm"
              type="button"
              :disabled="prevSaving"
              @click="submitHombreNuevo"
            >
              {{ prevSaving ? 'Procesando…' : 'Registrar Kit de Ingreso «Hombre Nuevo» (RF-06)' }}
            </button>
          </div>
        </div>
        <p v-if="prevError" role="alert" class="notice bad">{{ prevError }}</p>
        <p v-if="prevFeedback" role="status" class="notice">{{ prevFeedback }}</p>

        <div v-if="habPreventiva" class="stat-grid cols-3" style="margin-bottom:16px">
          <div class="card" style="padding:14px">
            <small class="muted">Cumplimiento documental</small>
            <div><strong>{{ habPreventiva.documental?.porcentaje ?? habPreventiva.documentos?.porcentaje_cumplimiento ?? 100 }}%</strong> ({{ habPreventiva.documental?.aprobados ?? 0 }} / {{ habPreventiva.documental?.total_obligatorios ?? 0 }} obligatorios)</div>
          </div>
          <div class="card" style="padding:14px">
            <small class="muted">Capacitaciones y PTS obligatorios</small>
            <div><strong>{{ habPreventiva.capacitaciones?.vigentes ?? habPreventiva.capacitaciones?.cumplidos ?? 0 }} / {{ habPreventiva.capacitaciones?.total_obligatorias ?? habPreventiva.capacitaciones?.total_obligatorios ?? 0 }}</strong> vigentes</div>
          </div>
          <div class="card" style="padding:14px">
            <small class="muted">EPP obligatorios en terreno</small>
            <div><strong>{{ habPreventiva.epp?.vigentes ?? habPreventiva.epp?.entregas_vigentes ?? 0 }} / {{ habPreventiva.epp?.total_obligatorios ?? 5 }}</strong> vigentes</div>
          </div>
        </div>

        <div class="split-grid">
          <div style="min-width:0">
            <h3>Capacitaciones, Inducciones y Difusión PTS (RF-07 / RF-08)</h3>
            <details v-if="canManagePrev && trainingTypes.length" class="create-drawer create-drawer--inline" style="margin-bottom:12px">
              <summary class="create-drawer__trigger">Registrar capacitación / difusión PTS con evaluación</summary>
              <form class="stack-sm" @submit.prevent="submitTraining">
                <select v-model="trainingForm.tipo_capacitacion_id" required style="padding:8px">
                  <option value="">Selecciona curso, inducción o PTS…</option>
                  <option v-for="tt in trainingTypes" :key="tt.id" :value="tt.id">{{ tt.nombre }}</option>
                </select>
                <div class="form-row-grid">
                  <label style="font-size:12px">Fecha realización
                    <input v-model="trainingForm.fecha_realizacion" type="date" required style="padding:8px;width:100%" />
                  </label>
                  <label style="font-size:12px">Relator / Capacitador
                    <input v-model="trainingForm.relator" placeholder="Nombre relator / Mutual" style="padding:8px;width:100%" />
                  </label>
                </div>
                <div class="form-row-grid" style="align-items:center">
                  <label style="font-size:12px">Nota Evaluación (%)
                    <input v-model.number="trainingForm.calificacion" type="number" min="0" max="100" style="padding:8px;width:100%" />
                  </label>
                  <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:14px">
                    <input v-model="trainingForm.aprobado" type="checkbox" /> Aprobado
                  </label>
                  <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:14px">
                    <input v-model="trainingForm.firmado_asistencia" type="checkbox" /> Firma asistencia
                  </label>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn btn-ghost btn-sm" @click="showQuizModal = !showQuizModal">
                    {{ showQuizModal ? 'Ocultar prueba de 3 preguntas' : 'Aplicar Prueba de 3 Preguntas en Terreno (DS 44)' }}
                  </button>
                  <small class="muted" style="font-size:11px">Verifica comprensión real del trabajador (exigencia DS 44)</small>
                </div>
                <div v-if="showQuizModal" class="card stack-sm" style="padding:12px;background:#faf9f6;border:1px solid #d4cfc3">
                  <strong style="font-size:12.5px">Cuestionario de Verificación de Aprendizaje (3 Preguntas)</strong>
                  <div v-for="(item, qIdx) in activeQuizQuestions" :key="qIdx" class="stack-sm" style="font-size:12px">
                    <div><strong>{{ item.q }}</strong></div>
                    <select v-model.number="quizAnswers[qIdx]" style="padding:6px;width:100%;font-size:12px">
                      <option v-for="(opt, oIdx) in item.opts" :key="oIdx" :value="oIdx">{{ opt }}</option>
                    </select>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" @click="evaluateQuiz">Calificar respuestas y volcar nota</button>
                </div>
                <input v-model="trainingForm.observaciones" placeholder="Observaciones adicionales (opcional)" style="padding:8px" />
                <button class="btn btn-sm" type="submit" :disabled="prevSaving">Guardar capacitación y evaluación</button>
              </form>
            </details>
            <div v-if="trainings.length" class="tbl-wrap">
              <table style="width:100%;text-align:left;border-collapse:collapse;font-size:13px">
                <thead><tr><th>Curso / PTS</th><th>Realización</th><th>Vencimiento</th><th>Evaluación / Firma</th></tr></thead>
                <tbody>
                  <tr v-for="t in trainings" :key="t.id">
                    <td><strong>{{ t.tipo_capacitacion_nombre }}</strong><br><small class="muted">{{ t.relator || 'Relator interno' }}</small></td>
                    <td>{{ fecha(t.fecha_realizacion) }}</td>
                    <td>{{ fecha(t.fecha_vencimiento) }}</td>
                    <td>
                      <span class="badge">{{ t.estado }}</span>
                      <div v-if="t.observaciones" style="font-size:11px;color:#475569;margin-top:2px">{{ t.observaciones }}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="muted">Sin capacitaciones ni difusiones de PTS registradas.</p>
          </div>

          <div style="min-width:0">
            <h3>Entregas y Reposición de EPP (RF-09)</h3>
            <details v-if="canManagePrev && eppCategories.length" class="create-drawer create-drawer--inline" style="margin-bottom:12px">
              <summary class="create-drawer__trigger">Registrar entrega o recambio de EPP</summary>
              <form class="stack-sm" @submit.prevent="submitEpp">
                <select v-model="eppForm.categoria_id" required style="padding:8px">
                  <option value="">Selecciona categoría de EPP…</option>
                  <option v-for="ec in eppCategories" :key="ec.id" :value="ec.id">{{ ec.nombre }}</option>
                </select>
                <div class="form-row-grid">
                  <input v-model="eppForm.fecha_entrega" type="date" required style="padding:8px" />
                  <input v-model="eppForm.talla" placeholder="Talla / Serie" style="padding:8px" />
                  <input v-model.number="eppForm.cantidad" type="number" min="1" required style="padding:8px" />
                </div>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px">
                  <input v-model="eppForm.firmado_recepcion" type="checkbox" /> Constancia de recepción firmada por trabajador
                </label>
                <button class="btn btn-sm" type="submit" :disabled="prevSaving">Registrar entrega EPP</button>
              </form>
            </details>
            <div v-if="eppDeliveries.length" class="tbl-wrap">
              <table style="width:100%;text-align:left;border-collapse:collapse;font-size:13px">
                <thead><tr><th>Elemento EPP</th><th>Talla / Cant.</th><th>Entrega</th><th>Reposición</th></tr></thead>
                <tbody>
                  <tr v-for="e in eppDeliveries" :key="e.id">
                    <td><strong>{{ e.categoria_epp_nombre || e.categoria_nombre || e.elemento }}</strong><br><small class="muted">{{ e.firmado_recepcion ? 'Recepción firmada' : 'Pendiente firma' }}</small></td>
                    <td>{{ e.talla_o_serie || e.talla || '—' }} · x{{ e.cantidad }}</td>
                    <td>{{ fecha(e.fecha_entrega) }}</td>
                    <td>{{ fecha(e.fecha_vencimiento) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="muted">Sin entregas de EPP registradas.</p>
          </div>
        </div>
      </div>
    </template>

    <!-- MODAL CREACION NUEVO CONTRATO POR CARGO -->
    <div
      v-if="showCreateContractModal"
      class="modal-backdrop"
      style="position:fixed;inset:0;background:rgba(15,23,42,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px"
      @click.self="showCreateContractModal = false"
    >
      <div class="card stack-sm" style="background:#fff;max-width:760px;width:100%;max-height:90vh;overflow-y:auto;padding:24px;border-radius:12px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.2)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e2e8f0;padding-bottom:12px">
          <div>
            <div class="eyebrow">RECURSOS HUMANOS · NUEVO VINCULO CONTRACTUAL</div>
            <h2 style="margin:2px 0 0;font-size:1.25rem">Crear Contrato de Trabajo por Cargo</h2>
            <p class="muted" style="margin:2px 0 0;font-size:12px">Genera un nuevo contrato laboral vinculado a un cargo especifico y faena para {{ nombre }}.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" @click="showCreateContractModal = false">Cerrar</button>
        </div>

        <form class="stack-sm" style="margin-top:12px" @submit.prevent="submitCreateContract">
          <div class="form-row-grid">
            <label style="font-size:12px">Cargo a Desempenar
              <select v-model="newContractForm.cargo_id" required style="padding:8px;width:100%">
                <option value="">Selecciona un cargo...</option>
                <option v-for="cg in companyCargos" :key="cg.id" :value="cg.id">{{ cg.nombre }}</option>
              </select>
            </label>
            <label style="font-size:12px">O nombre de cargo personalizado
              <input v-model="newContractForm.cargo_nombre" placeholder="Ej: Maestro Primera Obras Civiles" style="padding:8px;width:100%" />
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Obra o Faena de Asignacion
              <select v-model="newContractForm.obra_id" required style="padding:8px;width:100%">
                <option value="">Selecciona una obra...</option>
                <option v-for="ob in companyObras" :key="ob.id" :value="ob.id">{{ ob.nombre }}</option>
              </select>
            </label>
            <label style="font-size:12px">Tipo de Contrato
              <select v-model="newContractForm.tipo_contrato" required style="padding:8px;width:100%">
                <option value="por_obra">Por Obra o Faena Determinada</option>
                <option value="plazo_fijo">Plazo Fijo</option>
                <option value="indefinido">Indefinido</option>
              </select>
            </label>
            <label style="font-size:12px">Codigo Hito Obra
              <select v-model="newContractForm.codigo_hito_obra" style="padding:8px;width:100%">
                <option value="T.OBRA (Termino de Obra)">T.OBRA - Termino de Obra</option>
                <option value="TICM (Instalacion Canopy / Metalica)">TICM - Termino Inst. Canopy / Metalica</option>
                <option value="TIEMM (Instalacion Estanques / Mecanica)">TIEMM - Termino Inst. Estanques / Mecanica</option>
                <option value="IPTAS (Instalacion Piping y Tanques)">IPTAS - Instalacion Piping y Tanques</option>
                <option value="TCE (Termino Construccion Edificio)">TCE - Termino Construccion Edificio</option>
              </select>
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Fecha Ingreso / Inicio
              <input v-model="newContractForm.fecha_ingreso" type="date" required style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Fecha Vencimiento (si aplica)
              <input v-model="newContractForm.fecha_vencimiento_contrato" type="date" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Jornada Laboral
              <input v-model="newContractForm.jornada" style="padding:8px;width:100%" />
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Sueldo Base ($ CLP)
              <input v-model.number="newContractForm.sueldo_base_clp" type="number" min="400000" step="10000" required style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Gratificacion Mensual ($ CLP)
              <input v-model.number="newContractForm.gratificacion_mensual_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Colacion ($ CLP)
              <input v-model.number="newContractForm.colacion_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Movilizacion ($ CLP)
              <input v-model.number="newContractForm.movilizacion_clp" type="number" min="0" step="5000" style="padding:8px;width:100%" />
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Prevision AFP
              <input v-model="newContractForm.afp" placeholder="AFP Modelo" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Salud
              <input v-model="newContractForm.salud" placeholder="FONASA / Isapre" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Banco
              <input v-model="newContractForm.banco" placeholder="BancoEstado" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">N Cta
              <input v-model="newContractForm.numero_cuenta" placeholder="CuentaRUT" style="padding:8px;width:100%" />
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Talla Calzado
              <input v-model="newContractForm.talla_calzado" placeholder="42" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Talla Camisa / Geologo
              <input v-model="newContractForm.talla_camisa_geologo" placeholder="L" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Talla Pantalon
              <input v-model="newContractForm.talla_pantalon" placeholder="46" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Talla Guantes
              <input v-model="newContractForm.talla_guantes" placeholder="L (9)" style="padding:8px;width:100%" />
            </label>
          </div>

          <div class="form-row-grid">
            <label style="font-size:12px">Contacto Emergencia
              <input v-model="newContractForm.emergencia_nombre" placeholder="Nombre completo" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Parentesco
              <input v-model="newContractForm.emergencia_parentesco" placeholder="Conyuge / Padre / Hijo" style="padding:8px;width:100%" />
            </label>
            <label style="font-size:12px">Telefono Emergencia
              <input v-model="newContractForm.emergencia_telefono" placeholder="+56 9 XXXX XXXX" style="padding:8px;width:100%" />
            </label>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;border-top:1px solid #e2e8f0;padding-top:12px">
            <button type="button" class="btn btn-ghost" @click="showCreateContractModal = false">Cancelar</button>
            <button type="submit" class="btn btn-primary" :disabled="prevSaving">
              {{ prevSaving ? 'Creando contrato...' : 'Crear Contrato de Trabajo' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
