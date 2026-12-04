<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { state, can, refreshSession } from '../../../lib/state';
import { formatRut, isValidRut } from '../../../lib/format';
import { worksApi } from '../services/worksApi';

const obras = ref([]);
const catalogos = ref({
  mandantes: [],
  servicios: [
    'Construcción y Obras Civiles',
    'Edificación Industrial y Galpones',
    'Montaje Estructural y Metálico',
    'Urbanización, Movimiento de Tierras y Pavimentación',
    'Habilitación Comercial e Institucional',
    'Obras Hidráulicas y Sanitarias',
    'Infraestructura Energética',
    'Remodelación y Mantención Mayor',
  ],
  responsables: [],
  mutualidades: [
    'ACHS (Asociación Chilena de Seguridad)',
    'Mutual de Seguridad CChC',
    'IST (Instituto de Seguridad del Trabajo)',
    'ISL (Instituto de Seguridad Laboral)',
  ],
});
const error = ref('');
const success = ref('');
const busy = ref(false);
const editingId = ref(null);
const selectedMandantePreset = ref('');
const customIdTouched = ref(false);

const canCreate = computed(() => can('obras.crear'));
const canEdit = computed(() => can('obras.editar'));

const todayStr = () => new Date().toISOString().slice(0, 10);

const emptyForm = () => ({
  id: '',
  nombre: '',
  razon_social: '',
  rut: '',
  direccion: '',
  mandante: '',
  servicio: 'Construcción y Obras Civiles',
  adm_contrato: '',
  asesor_pdr: '',
  asesor_mutual: 'Mutual de Seguridad CChC',
  inicio_contrato: todayStr(),
  termino_contrato: '',
  monto_contractual_uf: 0,
  anticipo_uf: 0,
  activa: true,
});

const form = ref(emptyForm());

const PLANTILLAS_TIPOLOGIA_TOCAL = [
  {
    key: 'eds_copec_aramco',
    badge: 'EDS Combustibles',
    titulo: 'Estación de Servicio (COPEC / Aramco)',
    descripcion: 'Obras civiles, estanques subterráneos, piping, canopy metálico, tienda y accesos viales (Estándar S11 / MPS).',
    preset: {
      servicio: 'Infraestructura Energética',
      mandante: 'COPEC S.A. / ARAMCO',
      razon_social: 'COMPAÑÍA DE PETRÓLEOS DE CHILE COPEC S.A.',
      rut: '99.520.000-7',
      asesor_pdr: 'Alejandro Nilo',
      asesor_mutual: 'ACHS (Asociación Chilena de Seguridad)',
      monto_contractual_uf: 29500,
      anticipo_uf: 2950,
    },
  },
  {
    key: 'strip_center',
    badge: 'Comercial / Retail',
    titulo: 'Strip Center / Locales Comerciales',
    descripcion: 'Fundaciones, estructura metálica, albañilería, pavimento exterior, aguas lluvias y habilitación de locales.',
    preset: {
      servicio: 'Habilitación Comercial e Institucional',
      mandante: 'Inmobiliaria Comercial',
      razon_social: 'INMOBILIARIA E INVERSIONES COMERCIALES S.A.',
      asesor_pdr: 'Alejandro Nilo',
      asesor_mutual: 'ACHS (Asociación Chilena de Seguridad)',
      monto_contractual_uf: 26300,
      anticipo_uf: 5200,
    },
  },
  {
    key: 'industrial_bodega',
    badge: 'Nave Industrial',
    titulo: 'Planta Industrial / Bodega Logística',
    descripcion: 'Movimiento de tierras, radier industrial de alta resistencia, montaje estructural y urbanización interior.',
    preset: {
      servicio: 'Edificación Industrial y Galpones',
      asesor_pdr: 'Alejandro Nilo',
      asesor_mutual: 'ACHS (Asociación Chilena de Seguridad)',
      monto_contractual_uf: 42000,
      anticipo_uf: 4200,
    },
  },
  {
    key: 'vialidad_accesos',
    badge: 'Vialidad / MOP',
    titulo: 'Accesos Viales, Pavimentación y Aguas Lluvias',
    descripcion: 'Empalmes viales, señalética, demarcación, drenajes, cámaras interceptoras y atraviesos.',
    preset: {
      servicio: 'Urbanización, Movimiento de Tierras y Pavimentación',
      asesor_pdr: 'Alejandro Nilo',
      asesor_mutual: 'ACHS (Asociación Chilena de Seguridad)',
      monto_contractual_uf: 12500,
      anticipo_uf: 1250,
    },
  },
];

function applyObraTypologyPreset(tpl) {
  form.value = {
    ...form.value,
    servicio: tpl.preset.servicio || form.value.servicio,
    mandante: form.value.mandante || tpl.preset.mandante || '',
    razon_social: form.value.razon_social || tpl.preset.razon_social || '',
    rut: form.value.rut || tpl.preset.rut || '',
    asesor_pdr: form.value.asesor_pdr || tpl.preset.asesor_pdr || '',
    asesor_mutual: tpl.preset.asesor_mutual || form.value.asesor_mutual,
    monto_contractual_uf: form.value.monto_contractual_uf || tpl.preset.monto_contractual_uf || 0,
    anticipo_uf: form.value.anticipo_uf || tpl.preset.anticipo_uf || 0,
  };
  success.value = `Plantilla «${tpl.titulo}» aplicada al formulario. Completa el nombre y ubicación de la faena.`;
}

const carteraSummary = computed(() => {
  const all = obras.value || [];
  const activas = all.filter(o => o.activa);
  const inactivas = all.filter(o => !o.activa);
  const totalUf = all.reduce((acc, o) => acc + Number(o.monto_contractual_uf || 0), 0);
  const totalAnticipoUf = all.reduce((acc, o) => acc + Number(o.anticipo_uf || 0), 0);
  return {
    total: all.length,
    activas: activas.length,
    inactivas: inactivas.length,
    totalUf: Math.round(totalUf * 100) / 100,
    totalAnticipoUf: Math.round(totalAnticipoUf * 100) / 100,
  };
});

function exportObrasPortfolioCsv() {
  if (!obras.value.length) return;
  const lines = ['ID_Obra;Nombre_Obra;Mandante;Razon_Social;RUT;Servicio_Especialidad;Administrador_Contrato;Asesor_PDR;Mutualidad;Inicio_Contrato;Termino_Contrato;Monto_Contractual_UF;Anticipo_UF;Estado'];
  for (const o of obras.value) {
    lines.push([
      o.id || '',
      String(o.nombre || '').replace(/;/g, ','),
      String(o.mandante || '').replace(/;/g, ','),
      String(o.razon_social || '').replace(/;/g, ','),
      o.rut || '',
      String(o.servicio || '').replace(/;/g, ','),
      String(o.adm_contrato || '').replace(/;/g, ','),
      String(o.asesor_pdr || '').replace(/;/g, ','),
      String(o.asesor_mutual || '').replace(/;/g, ','),
      o.inicio_contrato || '',
      o.termino_contrato || 'En curso',
      o.monto_contractual_uf || 0,
      o.anticipo_uf || 0,
      o.activa ? 'Activa' : 'Cerrada',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `catalogo_maestro_obras_tocal_${todayStr()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printObrasPortfolioReport() {
  if (!obras.value.length) return;
  const s = carteraSummary.value;
  const win = window.open('', '_blank', 'width=1040,height=840');
  if (!win) return;
  const rowsHtml = obras.value.map(o => `<tr>
    <td><code>${o.id}</code><br><strong>${o.nombre}</strong></td>
    <td><strong>${o.mandante || o.razon_social}</strong><br><small>RUT: ${o.rut || '—'} · ${o.servicio || ''}</small></td>
    <td>Adm: <strong>${o.adm_contrato || '—'}</strong><br>PDR: ${o.asesor_pdr || '—'} (${o.asesor_mutual || 'ACHS'})</td>
    <td>${o.inicio_contrato || '—'} → ${o.termino_contrato || 'En curso'}</td>
    <td style="text-align:right"><strong>${Number(o.monto_contractual_uf || 0).toLocaleString('es-CL')} UF</strong><br><small>Ant.: ${Number(o.anticipo_uf || 0).toLocaleString('es-CL')} UF</small></td>
    <td><strong>${o.activa ? 'Activa' : 'Cerrada'}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Catálogo Maestro de Obras y Cartera de Proyectos — Constructora Tocal Ltda.</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 10.5px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CATÁLOGO MAESTRO DE OBRAS Y CARTERA CONTRACTUAL (${s.total} OBRAS · ${s.activas} EN EJECUCIÓN)</h1>
  <div class="sub">Volumen Total Contratado: ${s.totalUf.toLocaleString('es-CL')} UF · Anticipos Pactados: ${s.totalAnticipoUf.toLocaleString('es-CL')} UF · Fecha de Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>ID / Nombre de Obra</th><th>Mandante / Servicio</th><th>Equipo Directivo y Mutual</th><th>Plazo Contractual</th><th style="text-align:right">Monto / Anticipo</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo · Constructora Tocal Ltda.</div>
    <div><strong>Gerencia de Operaciones</strong><br>Mario Poblete Álvarez</div>
    <div><strong>Gerencia General / Representante Legal</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const MARGENES_OBJETIVO_OBRAS = computed(() => {
  return (obras.value || []).map(o => {
    const ventaUf = Number(o.monto_contractual_uf || 25000);
    const costoDirectoOndacUf = Math.round(ventaUf * 0.78);
    const gastosGeneralesUf = Math.round(ventaUf * 0.09);
    const utilidadObjetivoUf = ventaUf - costoDirectoOndacUf - gastosGeneralesUf;
    return {
      id: o.id,
      nombre: o.nombre,
      mandante: o.mandante || o.razon_social,
      ventaUf,
      costoDirectoOndacUf,
      gastosGeneralesUf,
      utilidadObjetivoUf,
      margenPct: '13,0%',
    };
  });
});

function exportMarginsMatrixCsv() {
  if (!MARGENES_OBJETIVO_OBRAS.value.length) return;
  const lines = ['ID_Obra;Obra;Mandante;Venta_Contratada_UF;Costo_Directo_Objetivo_Ondac_UF;Gastos_Generales_Obra_UF;Utilidad_Esperada_UF;Margen_Objetivo_Pct'];
  for (const m of MARGENES_OBJETIVO_OBRAS.value) {
    lines.push([
      m.id,
      String(m.nombre || '').replace(/;/g, ','),
      String(m.mandante || '').replace(/;/g, ','),
      m.ventaUf,
      m.costoDirectoOndacUf,
      m.gastosGeneralesUf,
      m.utilidadObjetivoUf,
      m.margenPct,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `matriz_rentabilidad_y_margenes_ondac_tocal_${todayStr()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMarginsMatrixReport() {
  if (!MARGENES_OBJETIVO_OBRAS.value.length) return;
  const win = window.open('', '_blank', 'width=980,height=820');
  if (!win) return;
  const rowsHtml = MARGENES_OBJETIVO_OBRAS.value.map(m => `<tr>
    <td><strong>${m.nombre}</strong><br><small><code>${m.id}</code> · ${m.mandante}</small></td>
    <td style="text-align:right">UF ${m.ventaUf.toLocaleString('es-CL')}</td>
    <td style="text-align:right">UF ${m.costoDirectoOndacUf.toLocaleString('es-CL')}</td>
    <td style="text-align:right">UF ${m.gastosGeneralesUf.toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>UF ${m.utilidadObjetivoUf.toLocaleString('es-CL')} (${m.margenPct})</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Rentabilidad y Margen Objetivo por Obra (Ondac) — TOCAL</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE RENTABILIDAD, PRESUPUESTO OBJETIVO ONDAC Y MARGEN POR OBRA</h1>
  <div class="sub">Estructura Presupuestaria: Venta Contratada UF − Costo Directo Sacos de Plata Ondac (78%) − Gastos Generales Obra (9%) = Margen Objetivo (13%)</div>
  <table>
    <thead><tr><th>Obra / Mandante</th><th style="text-align:right">Venta Contratada UF</th><th style="text-align:right">Costo Directo Ondac (78%)</th><th style="text-align:right">Gastos Generales (9%)</th><th style="text-align:right">Utilidad / Margen Objetivo</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Control Presupuestario Ondac</div>
    <div><strong>Directorio / Gerencia General</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const HOMOLOGACION_PROVEEDORES_CRITICOS = [
  { codigo: 'PROV-01', razon_social: 'Hormigones Transex / Polpaico / Melón S.A.', especialidad_insumo: 'Hormigón Premezclado G25 / G30 y Pavimento HCV con Certificado de Dosificación', calificacion_calidad_40: '39 / 40', cumplimiento_plazo_30: '29 / 30', acreditacion_s11_f30_20: '20 / 20', credito_comercial_10: '10 / 10 (Pago 30–45d)', puntaje_total: '98 / 100 · Homologado A+ (Aprobado)' },
  { codigo: 'PROV-02', razon_social: 'Ingeniería y Montajes Combustibles SEC Ltda.', especialidad_insumo: 'Instalación Piping UPP, Soldadura API/ASME, Pruebas 50 PSI y Certificación TC8', calificacion_calidad_40: '38 / 40', cumplimiento_plazo_30: '28 / 30', acreditacion_s11_f30_20: '20 / 20 (F30-1 al día)', credito_comercial_10: '9 / 10 (EDP c/Ret. 5%)', puntaje_total: '95 / 100 · Homologado A+ (Aprobado)' },
  { codigo: 'PROV-03', razon_social: 'Estructuras Metálicas y Revestimientos ACM Sur SpA', especialidad_insumo: 'Fabricación y Montaje Marquesina Canopy, Alucobond e Imagen Corporativa EDS', calificacion_calidad_40: '37 / 40', cumplimiento_plazo_30: '27 / 30', acreditacion_s11_f30_20: '20 / 20 (F30-1 al día)', credito_comercial_10: '9 / 10 (EDP c/Ret. 5%)', puntaje_total: '93 / 100 · Homologado A (Aprobado)' },
];

function exportSupplierHomologationCsv() {
  const lines = ['Codigo;Proveedor_o_Subcontratista;Especialidad_Insumo_Critico;Calidad_Tecnica_40;Cumplimiento_Plazo_30;Acreditacion_S11_F30_20;Condicion_Comercial_10;Puntaje_Final_Homologacion'];
  for (const p of HOMOLOGACION_PROVEEDORES_CRITICOS) {
    lines.push([
      p.codigo,
      p.razon_social.replace(/;/g, ','),
      p.especialidad_insumo.replace(/;/g, ','),
      p.calificacion_calidad_40,
      p.cumplimiento_plazo_30,
      p.acreditacion_s11_f30_20,
      p.credito_comercial_10,
      p.puntaje_total,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registro_proveedores_subcontratistas_homologados_tocal_${todayStr()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSupplierHomologationReport() {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return;
  const rowsHtml = HOMOLOGACION_PROVEEDORES_CRITICOS.map(p => `<tr>
    <td><code>${p.codigo}</code></td>
    <td><strong>${p.razon_social}</strong></td>
    <td>${p.especialidad_insumo}</td>
    <td style="text-align:center">${p.calificacion_calidad_40}</td>
    <td style="text-align:center">${p.cumplimiento_plazo_30}</td>
    <td style="text-align:center">${p.acreditacion_s11_f30_20}</td>
    <td><strong>${p.puntaje_total}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Registro Oficial de Evaluación y Homologación de Proveedores y Subcontratistas — TOCAL</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE EVALUACIÓN Y HOMOLOGACIÓN DE PROVEEDORES Y SUBCONTRATISTAS (ICONSTRUYE / ONDAC)</h1>
  <div class="sub">Descriptor Oficial: <code>ENCARGADO DE ADQUISICIONES.doc</code> · Ponderación: Calidad Técnica (40%) + Plazo Entrega (30%) + Cumplimiento S11/F30-1 (20%) + Crédito (10%)</div>
  <table>
    <thead><tr><th>Código</th><th>Razón Social</th><th>Especialidad / Insumo Crítico</th><th style="text-align:center">Calidad (40)</th><th style="text-align:center">Plazo (30)</th><th style="text-align:center">S11 / F30-1 (20)</th><th>Clasificación Final</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Adquisiciones</strong><br>Evaluación iConstruye</div>
    <div><strong>Encargado de Calidad / PDR</strong><br>Validación Técnica y S11</div>
    <div><strong>Gerencia de Operaciones TOCAL</strong><br>Mario Poblete Álvarez</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function slugifyObraId(nombre) {
  const clean = String(nombre || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  if (!clean) return '';
  const nextNum = String((obras.value?.length || 0) + 1).padStart(3, '0');
  return `OBRA-${clean}-${nextNum}`;
}

function onNombreInput() {
  if (!editingId.value && !customIdTouched.value) {
    form.value.id = slugifyObraId(form.value.nombre);
  }
}

function onSelectMandantePreset() {
  if (!selectedMandantePreset.value || selectedMandantePreset.value === '__manual__') return;
  const found = catalogos.value.mandantes.find(m => m.mandante === selectedMandantePreset.value);
  if (found) {
    form.value.mandante = found.mandante;
    if (found.razon_social) form.value.razon_social = found.razon_social;
    if (found.rut) form.value.rut = found.rut;
  }
}

async function load() {
  error.value = '';
  if (!state.activeCompanyId && state.companies?.length) {
    state.activeCompanyId = state.companies[0].id;
  }
  if (!state.activeCompanyId) {
    if (state.obras?.length) {
      obras.value = [...state.obras];
    }
    return;
  }
  try {
    const res = await worksApi.list();
    if (res.results && res.results.length > 0) {
      obras.value = res.results;
    } else if (state.obras?.length) {
      obras.value = [...state.obras];
    } else {
      obras.value = [];
    }
    if (res.catalogos) {
      catalogos.value = {
        mandantes: res.catalogos.mandantes || [],
        servicios: res.catalogos.servicios?.length ? res.catalogos.servicios : catalogos.value.servicios,
        responsables: res.catalogos.responsables || [],
        mutualidades: res.catalogos.mutualidades?.length ? res.catalogos.mutualidades : catalogos.value.mutualidades,
      };
    }
  } catch (e) {
    if (state.obras?.length) {
      obras.value = [...state.obras];
    } else {
      error.value = e.message;
    }
  }
}

function startEdit(o) {
  editingId.value = o.id;
  customIdTouched.value = true;
  selectedMandantePreset.value = '';
  form.value = {
    id: o.id,
    nombre: o.nombre || '',
    razon_social: o.razon_social || '',
    rut: o.rut || '',
    direccion: o.direccion || '',
    mandante: o.mandante || '',
    servicio: o.servicio || '',
    adm_contrato: o.adm_contrato || '',
    asesor_pdr: o.asesor_pdr || '',
    asesor_mutual: o.asesor_mutual || '',
    inicio_contrato: o.inicio_contrato || '',
    termino_contrato: o.termino_contrato || '',
    monto_contractual_uf: Number(o.monto_contractual_uf || 0),
    anticipo_uf: Number(o.anticipo_uf || 0),
    activa: Boolean(o.activa),
  };
}

function cancelEdit() {
  editingId.value = null;
  customIdTouched.value = false;
  selectedMandantePreset.value = '';
  form.value = emptyForm();
}

async function save() {
  busy.value = true;
  error.value = '';
  success.value = '';
  try {
    if (!editingId.value && !form.value.id.trim() && form.value.nombre.trim()) {
      form.value.id = slugifyObraId(form.value.nombre);
    }
    if (!form.value.razon_social.trim() && form.value.mandante.trim()) {
      form.value.razon_social = form.value.mandante.trim();
    }
    const payload = {
      ...form.value,
      monto_contractual_uf: Number(form.value.monto_contractual_uf || 0),
      anticipo_uf: Number(form.value.anticipo_uf || 0),
    };
    if (!payload.termino_contrato) payload.termino_contrato = null;
    if (editingId.value) {
      if (!canEdit.value) return;
      const { id, ...patchData } = payload;
      await worksApi.update(editingId.value, patchData);
      success.value = 'Obra actualizada correctamente.';
    } else {
      if (!canCreate.value) return;
      await worksApi.create(payload);
      success.value = 'Obra creada y vinculada a la empresa.';
    }
    cancelEdit();
    await Promise.all([load(), refreshSession()]);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}

async function toggleActive(obra) {
  if (!canEdit.value) return;
  busy.value = true;
  error.value = '';
  success.value = '';
  try {
    await worksApi.update(obra.id, { activa: !obra.activa });
    success.value = `Obra ${obra.activa ? 'desactivada' : 'activada'}.`;
    await Promise.all([load(), refreshSession()]);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}

onMounted(load);
watch(
  () => [state.activeCompanyId, state.obras],
  () => {
    cancelEdit();
    load();
  },
  { immediate: true }
);
</script>

<template>
  <section class="stack" style="max-width:1200px">
    <header>
      <h1>Administración de obras</h1>
      <p>Creación, edición, selección de mandantes/clientes, responsables y estado operacional de obras.</p>
    </header>

    <p v-if="error" role="alert" class="notice bad">{{ error }}</p>
    <p v-if="success" role="status" class="notice">{{ success }}</p>

    <!-- RESUMEN EJECUTIVO DE CARTERA DE OBRAS -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%, 210px),1fr));gap:12px">
      <div class="card" style="padding:14px 16px;border:1px solid var(--border, #e2e8f0)">
        <small class="muted" style="font-size:0.74rem;text-transform:uppercase;font-weight:700">Total Cartera TOCAL</small>
        <div style="font-size:1.35rem;font-weight:800;color:#0f172a;margin:2px 0">{{ carteraSummary.total }} obras</div>
        <small class="muted" style="font-size:0.75rem">{{ carteraSummary.activas }} en ejecución · {{ carteraSummary.inactivas }} cerradas</small>
      </div>
      <div class="card" style="padding:14px 16px;border:1px solid var(--border, #e2e8f0)">
        <small class="muted" style="font-size:0.74rem;text-transform:uppercase;font-weight:700">Volumen Contratado</small>
        <div style="font-size:1.35rem;font-weight:800;color:#166534;margin:2px 0">{{ carteraSummary.totalUf.toLocaleString('es-CL') }} UF</div>
        <small class="muted" style="font-size:0.75rem">Anticipos pactados: {{ carteraSummary.totalAnticipoUf.toLocaleString('es-CL') }} UF</small>
      </div>
      <div class="card" style="padding:14px 16px;border:1px solid var(--border, #e2e8f0)">
        <small class="muted" style="font-size:0.74rem;text-transform:uppercase;font-weight:700">Mutualidad &amp; Estándar PDR</small>
        <div style="font-size:1.05rem;font-weight:800;color:#1e40af;margin:4px 0">ACHS Multi-Agencia</div>
        <small class="muted" style="font-size:0.75rem">Casa Matriz Linares · Sucursal Stgo · Agencias Obra</small>
      </div>
      <div class="card" style="padding:14px 16px;border:1px solid var(--border, #e2e8f0)">
        <small class="muted" style="font-size:0.74rem;text-transform:uppercase;font-weight:700">Estándar Contractual</small>
        <div style="font-size:1.05rem;font-weight:800;color:#b45309;margin:4px 0">Retención 5% · S11 / MPS</div>
        <small class="muted" style="font-size:0.75rem">ITO Externo ref.: MARTHEL / Mandante</small>
      </div>
    </div>

    <details v-if="canCreate || (editingId && canEdit)" class="create-drawer" :open="Boolean(editingId) || undefined">
      <summary class="create-drawer__trigger">{{ editingId ? `Editar obra (${editingId})` : 'Registrar nueva obra' }}</summary>
      <form class="stack-sm" @submit.prevent="save">
        <!-- Plantillas rápidas por tipología constructiva TOCAL -->
        <div v-if="!editingId" style="padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <strong style="font-size:0.82rem;color:#0f172a">Plantillas Rápidas por Tipología Constructiva TOCAL (Preconfiguración 1 clic)</strong>
            <small class="muted" style="font-size:0.74rem">Preconfigura Especialidad, Mutualidad ACHS, PDR y parámetros base</small>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">
            <button
              v-for="tpl in PLANTILLAS_TIPOLOGIA_TOCAL"
              :key="tpl.key"
              type="button"
              class="card"
              style="text-align:left;padding:10px 12px;cursor:pointer;border:1px solid #cbd5e1;background:#fff"
              @click="applyObraTypologyPreset(tpl)"
            >
              <div style="font-size:0.72rem;font-weight:700;color:#ea580c;margin-bottom:2px">{{ tpl.badge }}</div>
              <div style="font-size:0.84rem;font-weight:700;color:#0f172a">{{ tpl.titulo }}</div>
              <div class="muted" style="font-size:0.72rem;margin-top:3px;line-height:1.3">{{ tpl.descripcion }}</div>
            </button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <small class="muted">Selecciona un mandante existente para autocompletar su Razón Social y RUT, o escríbelo manualmente.</small>
        </div>

        <!-- Selector rápido de Mandante / Cliente registrado -->
        <div v-if="catalogos.mandantes.length" style="padding:14px 16px;background:var(--surface-subtle,#faf9f6);border:1px solid var(--border,#e2ded5);border-radius:12px">
          <label style="display:grid;gap:6px">
            <span>Seleccionar Mandante / Cliente existente (autocompleta Mandante, Razón Social y RUT)</span>
            <select v-model="selectedMandantePreset" @change="onSelectMandantePreset">
              <option value="">-- Elegir de la lista de clientes/mandantes registrados ({{ catalogos.mandantes.length }}) o escribir abajo --</option>
              <option v-for="m in catalogos.mandantes" :key="m.mandante" :value="m.mandante">
                {{ m.mandante }} {{ m.rut ? `(${m.rut})` : '' }}
              </option>
            </select>
          </label>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
          <label>
            Nombre de la obra
            <input v-model.trim="form.nombre" required placeholder="Ej: Bodega Logística Pudahuel" @input="onNombreInput" />
          </label>

          <label>
            ID de obra (autgenerado o editable)
            <input v-model.trim="form.id" required maxlength="64" :disabled="Boolean(editingId)" placeholder="Ej: OBRA-PUDAHUEL-002" @input="customIdTouched = true" />
          </label>

          <label>
            Mandante / Cliente (elige o escribe)
            <input v-model.trim="form.mandante" list="tocal-mandantes-list" placeholder="Selecciona o escribe el mandante" />
            <datalist id="tocal-mandantes-list">
              <option v-for="m in catalogos.mandantes" :key="m.mandante" :value="m.mandante">{{ m.rut }}</option>
            </datalist>
          </label>

          <label>
            Razón social
            <input v-model.trim="form.razon_social" required placeholder="Razón social del contrato" />
          </label>

          <label>
            RUT
            <input v-model.trim="form.rut" required maxlength="14" placeholder="Ej: 76.123.456-7" @input="form.rut = formatRut(form.rut)" />
            <small v-if="form.rut" :style="{ color: isValidRut(form.rut) ? '#166534' : '#b91c1c', display: 'block', marginTop: '2px' }">
              {{ isValidRut(form.rut) ? 'RUT válido (Módulo 11)' : 'Dígito verificador inválido' }}
            </small>
          </label>

          <label>
            Dirección / Ubicación de faena
            <input v-model.trim="form.direccion" placeholder="Comuna, calle o coordenadas" />
          </label>

          <label>
            Servicio / Especialidad
            <input v-model.trim="form.servicio" list="tocal-servicios-list" required placeholder="Selecciona o escribe el servicio" />
            <datalist id="tocal-servicios-list">
              <option v-for="s in catalogos.servicios" :key="s" :value="s" />
            </datalist>
          </label>

          <label>
            Administrador de contrato
            <input v-model.trim="form.adm_contrato" list="tocal-responsables-list" placeholder="Selecciona trabajador o escribe nombre" />
          </label>

          <label>
            Experto en Prevención (PDR)
            <input v-model.trim="form.asesor_pdr" list="tocal-responsables-list" placeholder="Selecciona prevencionista o escribe nombre" />
            <datalist id="tocal-responsables-list">
              <option v-for="r in catalogos.responsables" :key="r" :value="r" />
            </datalist>
          </label>

          <label>
            Organismo Administrador / Mutualidad
            <input v-model.trim="form.asesor_mutual" list="tocal-mutualidades-list" placeholder="ACHS, Mutual CChC, IST, ISL…" />
            <datalist id="tocal-mutualidades-list">
              <option v-for="mut in catalogos.mutualidades" :key="mut" :value="mut" />
            </datalist>
          </label>

          <label>
            Inicio de contrato
            <input v-model="form.inicio_contrato" type="date" required />
          </label>

          <label>
            Término de contrato (opcional)
            <input v-model="form.termino_contrato" type="date" />
          </label>

          <label>
            Monto contractual UF
            <input v-model.number="form.monto_contractual_uf" type="number" step="any" required />
          </label>

          <label>
            Anticipo UF
            <input v-model.number="form.anticipo_uf" type="number" step="any" required />
          </label>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">
          <button class="btn btn-primary" type="submit" :disabled="busy">
            {{ busy ? 'Guardando…' : (editingId ? 'Guardar cambios' : 'Crear obra') }}
          </button>
          <button v-if="editingId" class="btn btn-ghost" type="button" @click="cancelEdit">Cancelar edición</button>
        </div>
      </form>
    </details>

    <!-- FASE 33 BLOQUE 4: MATRIZ DE RENTABILIDAD Y MARGEN OBJETIVO ONDAC POR OBRA -->
    <div v-if="MARGENES_OBJETIVO_OBRAS.length" class="card stack-sm" style="padding:22px;border:1px solid var(--border, #e2e8f0)">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
        <div>
          <div class="eyebrow">CONTROL DE RENTABILIDAD Y PRESUPUESTO OBJETIVO ONDAC · GERENCIA DE PROYECTOS</div>
          <h2 style="margin:4px 0 0">Matriz de Margen Objetivo por Obra (`Venta UF` vs. `Costo Directo Ondac` vs. `Gastos Generales`)</h2>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-ghost btn-sm" type="button" @click="printMarginsMatrixReport">
            Ver Matriz Márgenes (PDF)
          </button>
          <button class="btn btn-ghost btn-sm" type="button" @click="exportMarginsMatrixCsv">
            Exportar Márgenes (CSV)
          </button>
        </div>
      </div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
          <thead>
            <tr style="background:#f8fafc">
              <th style="padding:8px">Obra / Mandante</th>
              <th style="padding:8px;text-align:right">Venta Contratada</th>
              <th style="padding:8px;text-align:right">Costo Directo (`Ondac` 78%)</th>
              <th style="padding:8px;text-align:right">Gastos Generales (9%)</th>
              <th style="padding:8px;text-align:right">Utilidad / Margen Objetivo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in MARGENES_OBJETIVO_OBRAS" :key="m.id" style="border-top:1px solid #e2e8f0">
              <td style="padding:8px"><strong>{{ m.nombre }}</strong><br><small class="muted">{{ m.mandante }}</small></td>
              <td style="padding:8px;text-align:right">UF {{ m.ventaUf.toLocaleString('es-CL') }}</td>
              <td style="padding:8px;text-align:right">UF {{ m.costoDirectoOndacUf.toLocaleString('es-CL') }}</td>
              <td style="padding:8px;text-align:right">UF {{ m.gastosGeneralesUf.toLocaleString('es-CL') }}</td>
              <td style="padding:8px;text-align:right"><strong style="color:#15803d">UF {{ m.utilidadObjetivoUf.toLocaleString('es-CL') }} ({{ m.margenPct }})</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card stack-sm" style="padding:22px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <h2 style="margin:0">Obras registradas ({{ obras.length }})</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button v-if="obras.length" class="btn btn-ghost btn-sm" type="button" @click="printObrasPortfolioReport">
            Ver Cartera de Obras (PDF)
          </button>
          <button v-if="obras.length" class="btn btn-ghost btn-sm" type="button" @click="exportObrasPortfolioCsv">
            Exportar Obras (CSV)
          </button>
          <button class="btn btn-ghost btn-sm" type="button" @click="load">Actualizar</button>
        </div>
      </div>
      <p v-if="!obras.length" class="muted">No hay obras vinculadas a esta empresa.</p>
      <div v-else style="overflow-x:auto">
        <table>
          <thead>
            <tr>
              <th>Obra</th>
              <th>Mandante / Servicio</th>
              <th>Responsables</th>
              <th>Contrato</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in obras" :key="o.id">
              <td>
                <RouterLink :to="{ name: 'obra', params: { obraId: o.id } }">
                  <strong>{{ o.nombre }}</strong>
                </RouterLink>
                <br />
                <small class="muted">ID: <code>{{ o.id }}</code> · RUT: {{ o.rut }}</small>
              </td>
              <td>
                <strong>{{ o.mandante || o.razon_social }}</strong>
                <br />
                <small class="muted">{{ o.servicio }}</small>
              </td>
              <td>
                <small>
                  Adm: <strong>{{ o.adm_contrato || '—' }}</strong><br />
                  PDR: <strong>{{ o.asesor_pdr || '—' }}</strong>
                </small>
              </td>
              <td>
                <small>
                  {{ o.inicio_contrato || '—' }} → {{ o.termino_contrato || 'En curso' }}<br />
                  <strong>{{ o.monto_contractual_uf }} UF</strong>
                </small>
              </td>
              <td>
                <span class="badge">{{ o.activa ? 'Activa' : 'Inactiva' }}</span>
              </td>
              <td style="display:flex;gap:6px;flex-wrap:wrap">
                <button v-if="canEdit" class="btn btn-ghost btn-sm" type="button" @click="startEdit(o)">Editar</button>
                <button v-if="canEdit" class="btn btn-ghost btn-sm" type="button" :disabled="busy" @click="toggleActive(o)">
                  {{ o.activa ? 'Desactivar' : 'Activar' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- FASE 40 BLOQUE 3: MATRIZ DE EVALUACIÓN Y HOMOLOGACIÓN DE PROVEEDORES Y SUBCONTRATISTAS CRÍTICOS (ENCARGADO DE ADQUISICIONES.doc) -->
    <div class="card stack-sm" style="padding:22px;border:1px solid var(--border, #e2e8f0)">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
        <div>
          <div class="eyebrow"> ABASTECIMIENTO ESTRATÉGICO · `ENCARGADO DE ADQUISICIONES.doc` · `iConstruye / Ondac`</div>
          <h2 style="margin:4px 0 0">Registro de Evaluación y Homologación de Proveedores y Subcontratistas Críticos</h2>
          <p class="muted" style="margin:4px 0 0;font-size:13px">
            Calificación multicriterio de proveedores de hormigón, piping de combustibles SEC y estructuras metálicas (Calidad 40% · Plazo 30% · S11/F30-1 20% · Condición Pago 10%).
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-ghost btn-sm" type="button" @click="printSupplierHomologationReport">
            Certificado Homologación (PDF)
          </button>
          <button class="btn btn-ghost btn-sm" type="button" @click="exportSupplierHomologationCsv">
            Exportar Proveedores (CSV)
          </button>
        </div>
      </div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12.5px">
          <thead>
            <tr style="background:#f8fafc">
              <th style="padding:8px">Código</th>
              <th style="padding:8px">Proveedor / Subcontratista</th>
              <th style="padding:8px">Especialidad / Suministro</th>
              <th style="padding:8px;text-align:center">Calidad (`40`)</th>
              <th style="padding:8px;text-align:center">Plazo (`30`)</th>
              <th style="padding:8px;text-align:center">S11 / F30-1 (`20`)</th>
              <th style="padding:8px">Calificación Final</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="pr in HOMOLOGACION_PROVEEDORES_CRITICOS" :key="pr.codigo" style="border-top:1px solid #e2e8f0">
              <td style="padding:8px;white-space:nowrap;min-width:85px"><code>{{ pr.codigo }}</code></td>
              <td style="padding:8px"><strong>{{ pr.razon_social }}</strong></td>
              <td style="padding:8px">{{ pr.especialidad_insumo }}</td>
              <td style="padding:8px;text-align:center">{{ pr.calificacion_calidad_40 }}</td>
              <td style="padding:8px;text-align:center">{{ pr.cumplimiento_plazo_30 }}</td>
              <td style="padding:8px;text-align:center">{{ pr.acreditacion_s11_f30_20 }}</td>
              <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ pr.puntaje_total }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
