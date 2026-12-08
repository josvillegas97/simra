import type {
  ReporteCostosCiclo,
  IndicadoresReporteCostos,
  ImporteNoDistribuidoReporte,
  AdvertenciaReporteCostos,
} from "../types/reporte-costos-ciclo";

import { solesACentimos, centimosASolesTexto } from "../utils/moneda";

// =============================================
// SIMRA
// RENDERIZACION DEL REPORTE DE COSTOS POR CICLO
// =============================================

// =============================================
// REFERENCIAS DOM
// =============================================

function elemento<T extends HTMLElement>(id: string): T {
  const nodo = document.getElementById(id);

  if (!nodo) {
    throw new Error(`ELEMENTO_REPORTE_NO_ENCONTRADO:${id}`);
  }

  return nodo as T;
}

function establecerTexto(id: string, valor: string | number): void {
  elemento(id).textContent = String(valor);
}

// =============================================
// FORMATO DE NUMEROS
// =============================================

const formatoEntero = new Intl.NumberFormat("es-PE", {
  maximumFractionDigits: 0,
});

function formatearEntero(valor: number): string {
  return formatoEntero.format(valor);
}

// =============================================
// FORMATO MONETARIO EXACTO
// =============================================

export function formatearImporteReporte(
  valor: string | null,
  incluirMoneda = true,
): string {
  if (valor === null) {
    return "—";
  }

  const centimos = solesACentimos(valor);

  const negativo = centimos < 0n;

  const absoluto = negativo ? -centimos : centimos;

  const entero = absoluto / 100n;

  const decimal = String(absoluto % 100n).padStart(2, "0");

  const enteroFormateado = entero
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const importe = `${enteroFormateado}.${decimal}`;

  const signo = negativo ? "- " : "";

  return incluirMoneda ? `${signo}S/ ${importe}` : `${signo}${importe}`;
}

// =============================================
// SUMAR IMPORTES OPCIONALES
// =============================================

function sumarImportesOpcionales(
  importes: readonly (string | null)[],
): string | null {
  if (importes.length === 0) {
    return null;
  }

  let total = 0n;

  for (const importe of importes) {
    if (importe === null) {
      return null;
    }

    total += solesACentimos(importe);
  }

  return centimosASolesTexto(total);
}

// =============================================
// TARJETAS DE INDICADORES
// =============================================

function establecerTarjeta(id: string, valor: string | number): void {
  establecerTexto(`rcc-card-${id}`, valor);
}

function establecerTarjetaMonetaria(id: string, valor: string | null): void {
  establecerTarjeta(id, formatearImporteReporte(valor));
}

// =============================================
// TARJETAS DE SALDOS
// =============================================

function establecerTarjetaSaldo(id: string, valor: string | null): void {
  const nodo = elemento(`rcc-card-${id}`);

  nodo.classList.remove(
    "text-slate-800",
    "text-slate-500",
    "text-emerald-700",
    "text-red-700",
  );

  nodo.textContent = formatearImporteReporte(valor);

  if (valor === null) {
    nodo.classList.add("text-slate-500");

    return;
  }

  const centimos = solesACentimos(valor);

  nodo.classList.add(
    centimos < 0n
      ? "text-red-700"
      : centimos > 0n
        ? "text-emerald-700"
        : "text-slate-800",
  );
}

// =============================================
// RENDERIZAR INDICADORES ACADEMICOS
// =============================================

function renderizarIndicadoresAcademicos(reporte: ReporteCostosCiclo): void {
  const totales = reporte.totales;

  establecerTarjeta("cursos", formatearEntero(totales.cantidad_cursos));

  establecerTarjeta("valorizados", formatearEntero(totales.cursos_valorizados));

  establecerTarjeta(
    "sin-valorizar",
    formatearEntero(totales.cursos_sin_valorizar),
  );

  establecerTarjeta("semestres", formatearEntero(totales.cantidad_semestres));
}

// =============================================
// RENDERIZAR COBERTURA DE VALORIZACION
// =============================================

function renderizarCobertura(indicadores: IndicadoresReporteCostos): void {
  const total = indicadores.cantidad_cursos;

  const valorizados = indicadores.cursos_valorizados;

  const porcentaje = total > 0 ? (valorizados / total) * 100 : 0;

  const porcentajeSeguro = Math.max(0, Math.min(100, porcentaje));

  establecerTexto(
    "rcc-cobertura-porcentaje",
    total > 0 ? `${porcentajeSeguro.toFixed(2)} %` : "Sin cursos",
  );

  const barra = elemento("rcc-cobertura-barra");

  barra.style.width = `${porcentajeSeguro}%`;

  establecerTexto(
    "rcc-cobertura-detalle",
    total > 0
      ? `${valorizados} de ${total} cursos cuentan con componentes económicos registrados.`
      : "No existen cursos para la selección actual.",
  );
}

// =============================================
// RENDERIZAR INDICADORES ECONOMICOS
// =============================================

function renderizarIndicadoresEconomicos(
  indicadores: IndicadoresReporteCostos,
): void {
  establecerTarjetaMonetaria(
    "materiales-conocido",
    indicadores.costo_materiales_conocido,
  );

  establecerTarjetaMonetaria("materiales", indicadores.costo_materiales);

  establecerTarjetaMonetaria("docentes", indicadores.pago_docentes);

  establecerTarjetaSaldo("saldo-favor", indicadores.saldo_a_favor);

  establecerTarjetaMonetaria(
    "desembolsado-docentes",
    indicadores.desembolsado_docentes,
  );

  establecerTarjetaMonetaria(
    "pendiente-docentes",
    indicadores.pendiente_docentes,
  );

  establecerTarjetaMonetaria("asesores", indicadores.pago_asesores);

  establecerTarjetaMonetaria(
    "desembolsado-asesores",
    indicadores.desembolsado_asesores,
  );

  establecerTarjetaMonetaria(
    "pendiente-asesores",
    indicadores.pendiente_asesores,
  );
}

// =============================================
// OBTENER PRESUPUESTO CONSOLIDADO
// =============================================

function obtenerPresupuestoConsolidado(
  reporte: ReporteCostosCiclo,
): string | null {
  return sumarImportesOpcionales(
    reporte.semestres.map((semestre) => semestre.presupuesto_asignado),
  );
}

// =============================================
// OBTENER SALDO PRESUPUESTARIO CONSOLIDADO
// =============================================

function obtenerSaldoPresupuestario(
  reporte: ReporteCostosCiclo,
): string | null {
  const presupuesto = obtenerPresupuestoConsolidado(reporte);

  const gasto = reporte.totales.gasto_proyectado;

  if (presupuesto === null || gasto === null) {
    return null;
  }

  return centimosASolesTexto(
    solesACentimos(presupuesto) - solesACentimos(gasto),
  );
}

// =============================================
// RENDERIZAR PROYECCION ECONOMICA
// =============================================

function renderizarProyeccionEconomica(reporte: ReporteCostosCiclo): void {
  const totales = reporte.totales;

  establecerTarjetaMonetaria("equipo-extras", totales.equipo_extras);

  establecerTarjetaMonetaria(
    "disenadores-externos",
    totales.disenadores_externos,
  );

  establecerTarjetaMonetaria("total-diseno", totales.total_diseno);

  establecerTarjetaMonetaria("gasto-conocido", totales.gasto_conocido);

  establecerTarjetaMonetaria("gasto-proyectado", totales.gasto_proyectado);

  establecerTarjetaSaldo("saldo-final", totales.saldo_final_proyectado);

  establecerTarjetaMonetaria(
    "presupuesto",
    obtenerPresupuestoConsolidado(reporte),
  );

  establecerTarjetaSaldo(
    "saldo-presupuestario",
    obtenerSaldoPresupuestario(reporte),
  );
}

// =============================================
// CREAR CELDAS DE TABLA
// =============================================

function crearCelda(
  valor: string | number,
  alineacion: "left" | "right" = "right",
  destacado = false,
): HTMLTableCellElement {
  const celda = document.createElement("td");

  celda.className = [
    "whitespace-nowrap",
    "px-3",
    "py-3",
    alineacion === "left" ? "text-left" : "text-right",
    destacado ? "font-semibold" : "",
    "text-slate-700",
  ].join(" ");

  celda.textContent = String(valor);

  return celda;
}

// =============================================
// CREAR CELDA MONETARIA
// =============================================

function crearCeldaMonetaria(
  valor: string | null,
  destacado = false,
  esSaldo = false,
): HTMLTableCellElement {
  const celda = crearCelda(
    formatearImporteReporte(valor, false),
    "right",
    destacado,
  );

  if (valor === null) {
    celda.classList.remove("text-slate-700");

    celda.classList.add("text-slate-400");

    celda.title = "Importe no disponible para esta selección.";

    return celda;
  }

  if (esSaldo) {
    const centimos = solesACentimos(valor);

    if (centimos !== 0n) {
      celda.classList.remove("text-slate-700");

      celda.classList.add(centimos < 0n ? "text-red-700" : "text-emerald-700");
    }
  }

  return celda;
}

// =============================================
// CREAR CELDA DE ASESORIAS
// =============================================

function crearCeldaAsesoria(
  indicadores: IndicadoresReporteCostos,
  destacado = false,
): HTMLTableCellElement {
  if (
    indicadores.pago_asesores === null &&
    indicadores.metodo_distribucion_asesores === "sin_distribuir"
  ) {
    const celda = crearCelda("Sin distribuir", "right", destacado);

    celda.classList.remove("text-slate-700");

    celda.classList.add("text-amber-700");

    celda.title = "Las asesorías no se atribuyen automáticamente a los ciclos.";

    return celda;
  }

  return crearCeldaMonetaria(indicadores.pago_asesores, destacado);
}

// =============================================
// CREAR FILA SIN RESULTADOS
// =============================================

function crearFilaVacia(
  columnas: number,
  mensaje: string,
): HTMLTableRowElement {
  const fila = document.createElement("tr");

  const celda = document.createElement("td");

  celda.colSpan = columnas;

  celda.className = "px-4 py-8 text-center text-sm text-slate-500";

  celda.textContent = mensaje;

  fila.appendChild(celda);

  return fila;
}

// =============================================
// CREAR FILA ECONOMICA POR CICLO
// =============================================

function crearFilaCiclo(
  etiqueta: string,
  indicadores: IndicadoresReporteCostos,
  destacado = false,
): HTMLTableRowElement {
  const fila = document.createElement("tr");

  fila.className = destacado
    ? "bg-slate-50 font-semibold"
    : "hover:bg-slate-50";

  fila.append(
    crearCelda(etiqueta, "left", true),

    crearCelda(
      formatearEntero(indicadores.cantidad_cursos),
      "right",
      destacado,
    ),

    crearCelda(
      formatearEntero(indicadores.cursos_valorizados),
      "right",
      destacado,
    ),

    crearCelda(
      formatearEntero(indicadores.cursos_sin_valorizar),
      "right",
      destacado,
    ),

    crearCeldaMonetaria(indicadores.costo_materiales_conocido, destacado),

    crearCeldaMonetaria(indicadores.costo_materiales, destacado),

    crearCeldaMonetaria(indicadores.pago_docentes, destacado),

    crearCeldaMonetaria(indicadores.saldo_a_favor, destacado, true),

    crearCeldaAsesoria(indicadores, destacado),

    crearCeldaMonetaria(indicadores.equipo_extras, destacado),

    crearCeldaMonetaria(indicadores.disenadores_externos, destacado),

    crearCeldaMonetaria(indicadores.total_diseno, destacado),

    crearCeldaMonetaria(indicadores.gasto_proyectado, destacado),

    crearCeldaMonetaria(indicadores.saldo_final_proyectado, destacado, true),
  );

  return fila;
}

// =============================================
// RENDERIZAR TABLA DE COSTOS POR CICLO
// =============================================

function renderizarTablaCiclos(reporte: ReporteCostosCiclo): void {
  const cuerpo = elemento("rcc-tabla-ciclos");

  const pie = elemento("rcc-tabla-ciclos-total");

  cuerpo.replaceChildren();

  pie.replaceChildren();

  establecerTexto("rcc-total-ciclos", `${reporte.filas.length} ciclos`);

  if (reporte.filas.length === 0) {
    cuerpo.appendChild(
      crearFilaVacia(14, "No existen cursos para los filtros seleccionados."),
    );
  } else {
    const fragmento = document.createDocumentFragment();

    for (const registro of reporte.filas) {
      fragmento.appendChild(crearFilaCiclo(registro.etiqueta_ciclo, registro));
    }

    cuerpo.appendChild(fragmento);
  }

  // El consolidado se obtiene directamente
  // del reporte, no de la suma de las filas.

  pie.appendChild(crearFilaCiclo("Consolidado", reporte.totales, true));
}

// =============================================
// CREAR FILA DE RESUMEN SEMESTRAL
// =============================================

function crearFilaSemestre(
  etiqueta: string,
  indicadores: IndicadoresReporteCostos,
  presupuesto: string | null,
  saldoPresupuestario: string | null,
  destacado = false,
): HTMLTableRowElement {
  const fila = document.createElement("tr");

  fila.className = destacado
    ? "bg-slate-50 font-semibold"
    : "hover:bg-slate-50";

  fila.append(
    crearCelda(etiqueta, "left", true),

    crearCelda(
      formatearEntero(indicadores.cantidad_cursos),
      "right",
      destacado,
    ),

    crearCeldaMonetaria(indicadores.costo_materiales_conocido, destacado),

    crearCeldaMonetaria(indicadores.costo_materiales, destacado),

    crearCeldaMonetaria(indicadores.pago_docentes, destacado),

    crearCeldaAsesoria(indicadores, destacado),

    crearCeldaMonetaria(indicadores.equipo_extras, destacado),

    crearCeldaMonetaria(indicadores.disenadores_externos, destacado),

    crearCeldaMonetaria(indicadores.total_diseno, destacado),

    crearCeldaMonetaria(indicadores.gasto_conocido, destacado),

    crearCeldaMonetaria(indicadores.gasto_proyectado, destacado),

    crearCeldaMonetaria(presupuesto, destacado),

    crearCeldaMonetaria(saldoPresupuestario, destacado, true),
  );

  return fila;
}

// =============================================
// RENDERIZAR RESUMEN SEMESTRAL
// =============================================

function renderizarTablaSemestres(reporte: ReporteCostosCiclo): void {
  const cuerpo = elemento("rcc-tabla-semestres");

  const pie = elemento("rcc-tabla-semestres-total");

  cuerpo.replaceChildren();

  pie.replaceChildren();

  establecerTexto(
    "rcc-total-semestres",
    `${reporte.semestres.length} semestres`,
  );

  if (reporte.semestres.length === 0) {
    cuerpo.appendChild(
      crearFilaVacia(13, "No existen semestres para la selección actual."),
    );

    return;
  }

  const semestres = [...reporte.semestres].sort((a, b) =>
    a.semestre_codigo.localeCompare(b.semestre_codigo, "es", { numeric: true }),
  );

  const fragmento = document.createDocumentFragment();

  for (const semestre of semestres) {
    fragmento.appendChild(
      crearFilaSemestre(
        semestre.semestre_codigo,
        semestre,
        semestre.presupuesto_asignado,
        semestre.saldo_presupuestario_proyectado,
      ),
    );
  }

  cuerpo.appendChild(fragmento);

  pie.appendChild(
    crearFilaSemestre(
      "Consolidado",
      reporte.totales,
      obtenerPresupuestoConsolidado(reporte),
      obtenerSaldoPresupuestario(reporte),
      true,
    ),
  );
}

// =============================================
// ETIQUETAS DE IMPORTES NO DISTRIBUIDOS
// =============================================

const ETIQUETAS_CONCEPTOS: Record<
  ImporteNoDistribuidoReporte["concepto"],
  string
> = {
  asesores: "Asesorías",

  equipo_extras: "Equipo extras",

  disenadores_externos: "Diseñadores externos",
};

const ETIQUETAS_MOTIVOS: Record<ImporteNoDistribuidoReporte["motivo"], string> =
  {
    asesoria_sin_ciclo: "Asesoría sin distribución por ciclo",

    semestre_sin_cursos: "Semestre sin cursos registrados",

    escuela_sin_cursos: "Escuela sin cursos registrados",
  };

// =============================================
// RENDERIZAR IMPORTES NO DISTRIBUIDOS
// =============================================

function renderizarImportesNoDistribuidos(reporte: ReporteCostosCiclo): void {
  const cuerpo = elemento("rcc-tabla-no-distribuidos");

  cuerpo.replaceChildren();

  if (reporte.importes_no_distribuidos.length === 0) {
    cuerpo.appendChild(
      crearFilaVacia(
        5,
        "No existen importes conocidos pendientes de distribución.",
      ),
    );

    return;
  }

  const mapaSemestres = new Map(
    reporte.catalogos.semestres.map((semestre) => [
      semestre.id,
      semestre.codigo,
    ]),
  );

  const mapaEscuelas = new Map(
    reporte.catalogos.escuelas.map((escuela) => [escuela.id, escuela.nombre]),
  );

  const fragmento = document.createDocumentFragment();

  for (const importe of reporte.importes_no_distribuidos) {
    const fila = document.createElement("tr");

    fila.className = "hover:bg-slate-50";

    const semestre = mapaSemestres.get(importe.semestre_id) ?? "No disponible";

    const escuela =
      importe.escuela_id === null
        ? "Ámbito semestral"
        : (mapaEscuelas.get(importe.escuela_id) ?? "No disponible");

    fila.append(
      crearCelda(semestre, "left"),

      crearCelda(escuela, "left"),

      crearCelda(
        ETIQUETAS_CONCEPTOS[importe.concepto] ?? importe.concepto,
        "left",
      ),

      crearCeldaMonetaria(importe.monto),

      crearCelda(ETIQUETAS_MOTIVOS[importe.motivo] ?? importe.motivo, "left"),
    );

    fragmento.appendChild(fila);
  }

  cuerpo.appendChild(fragmento);
}

// =============================================
// TITULOS DE ADVERTENCIAS
// =============================================

const TITULOS_ADVERTENCIAS: Record<AdvertenciaReporteCostos["codigo"], string> =
  {
    CURSOS_SIN_VALORIZAR: "Cursos sin valorizar",

    ASESORIAS_SIN_DISTRIBUCION_CICLO: "Asesorías sin distribución por ciclo",

    ASESORIAS_CON_IMPORTE_DESCONOCIDO: "Asesorías con importe desconocido",

    DISENO_SIN_CONFIGURAR: "Montos de diseño incompletos",

    DISTRIBUCION_DISENO_REFERENCIAL: "Distribución referencial de diseño",

    SEMESTRE_SIN_CURSOS: "Semestre sin cursos",

    ESCUELA_SIN_CURSOS: "Escuela sin cursos",

    PRESUPUESTO_SIN_REGISTRAR: "Presupuesto sin registrar",

    PROYECCION_INCOMPLETA: "Proyección económica incompleta",

    SIN_RESULTADOS: "Sin resultados académicos",
  };

// =============================================
// CREAR ADVERTENCIA
// =============================================

function crearAdvertencia(
  advertencia: AdvertenciaReporteCostos,
  reporte: ReporteCostosCiclo,
): HTMLElement {
  const contenedor = document.createElement("article");

  const informativa =
    advertencia.codigo === "DISTRIBUCION_DISENO_REFERENCIAL" ||
    advertencia.codigo === "ASESORIAS_SIN_DISTRIBUCION_CICLO";

  contenedor.className = [
    "rounded-lg border p-4",
    informativa ? "border-blue-200 bg-blue-50" : "border-amber-200 bg-amber-50",
  ].join(" ");

  const titulo = document.createElement("h4");

  titulo.className = [
    "text-sm font-semibold",
    informativa ? "text-blue-800" : "text-amber-800",
  ].join(" ");

  titulo.textContent =
    TITULOS_ADVERTENCIAS[advertencia.codigo] ?? advertencia.codigo;

  const descripcion = document.createElement("p");

  descripcion.className = [
    "mt-1 text-sm",
    informativa ? "text-blue-700" : "text-amber-700",
  ].join(" ");

  descripcion.textContent = advertencia.mensaje;

  contenedor.append(titulo, descripcion);

  const detalles: string[] = [];

  if (advertencia.cantidad !== undefined) {
    detalles.push(`Cantidad: ${advertencia.cantidad}`);
  }

  if (advertencia.semestre_id) {
    const semestre = reporte.catalogos.semestres.find(
      (registro) => registro.id === advertencia.semestre_id,
    );

    if (semestre) {
      detalles.push(`Semestre: ${semestre.codigo}`);
    }
  }

  if (detalles.length > 0) {
    const detalle = document.createElement("p");

    detalle.className = "mt-2 text-xs text-slate-600";

    detalle.textContent = detalles.join(" · ");

    contenedor.appendChild(detalle);
  }

  return contenedor;
}

// =============================================
// RENDERIZAR ADVERTENCIAS
// =============================================

function renderizarAdvertencias(reporte: ReporteCostosCiclo): void {
  const contenedor = elemento("rcc-advertencias");

  contenedor.replaceChildren();

  if (reporte.advertencias.length === 0) {
    const mensaje = document.createElement("p");

    mensaje.className =
      "rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700";

    mensaje.textContent = "No se identificaron advertencias en el reporte.";

    contenedor.appendChild(mensaje);

    return;
  }

  const fragmento = document.createDocumentFragment();

  for (const advertencia of reporte.advertencias) {
    fragmento.appendChild(crearAdvertencia(advertencia, reporte));
  }

  contenedor.appendChild(fragmento);
}

// =============================================
// FUNCION PRINCIPAL DE RENDERIZACION
// =============================================

export function renderizarReporteCostosCiclo(
  reporte: ReporteCostosCiclo,
): void {
  renderizarIndicadoresAcademicos(reporte);

  renderizarCobertura(reporte.totales);

  renderizarIndicadoresEconomicos(reporte.totales);

  renderizarProyeccionEconomica(reporte);

  renderizarTablaCiclos(reporte);

  renderizarTablaSemestres(reporte);

  renderizarImportesNoDistribuidos(reporte);

  renderizarAdvertencias(reporte);
}
