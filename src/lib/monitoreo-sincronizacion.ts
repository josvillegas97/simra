// =====================================================
// SIMRA - SINCRONIZACION DEL MONITOREO ACADEMICO
// =====================================================

const NOMBRE_CANAL = "simra-monitoreo-academico-v1";

const ORIGEN_CANAL_MONITOREO =
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// =====================================================
// 1. TIPOS
// =====================================================

export type RutaSincronizacionMonitoreo =
  | "cursos"
  | "unidades"
  | "sesiones"
  | "recursos"
  | "despliegues"
  | "implementar"
  | "lms";

export interface EventoSincronizacionMonitoreo {
  tipo: "monitoreo_actualizado";
  ruta: RutaSincronizacionMonitoreo;
  fecha: string;
  origen?: string;
}

export type ReceptorSincronizacionMonitoreo = (
  evento: EventoSincronizacionMonitoreo,
) => void;

// =====================================================
// 2. VALIDAR RUTA
// =====================================================

export function esRutaSincronizacionMonitoreo(
  ruta: unknown,
): ruta is RutaSincronizacionMonitoreo {
  return (
    ruta === "cursos" ||
    ruta === "unidades" ||
    ruta === "sesiones" ||
    ruta === "recursos" ||
    ruta === "despliegues" ||
    ruta === "implementar" ||
    ruta === "lms"
  );
}

// =====================================================
// 3. NOTIFICAR CAMBIO
// =====================================================

export function notificarCambioMonitoreo(
  ruta: RutaSincronizacionMonitoreo,
): void {
  if (
    typeof window === "undefined" ||
    typeof BroadcastChannel === "undefined"
  ) {
    return;
  }

  try {
    const canal = new BroadcastChannel(NOMBRE_CANAL);

    try {
      const evento: EventoSincronizacionMonitoreo = {
        tipo: "monitoreo_actualizado",

        ruta,

        fecha: new Date().toISOString(),

        origen: ORIGEN_CANAL_MONITOREO,
      };

      canal.postMessage(evento);
    } finally {
      canal.close();
    }
  } catch {
    // La sincronizacion no debe impedir un guardado.
  }
}

// =====================================================
// 4. ESCUCHAR CAMBIOS
// =====================================================

export function escucharCambiosMonitoreo(
  receptor: ReceptorSincronizacionMonitoreo,
): () => void {
  if (
    typeof window === "undefined" ||
    typeof BroadcastChannel === "undefined"
  ) {
    return () => {};
  }

  try {
    const canal = new BroadcastChannel(NOMBRE_CANAL);

    canal.addEventListener("message", (evento) => {
      const datos = evento.data;

      if (
        !datos ||
        datos.tipo !== "monitoreo_actualizado" ||
        !esRutaSincronizacionMonitoreo(datos.ruta) ||
        typeof datos.fecha !== "string"
      ) {
        return;
      }

      if (datos.origen === ORIGEN_CANAL_MONITOREO) {
        return;
      }

      receptor(datos);
    });

    return () => canal.close();
  } catch {
    return () => {};
  }
}

// =====================================================
// 5. CONTRATO DE ACTUALIZACION AUTOMATICA
// =====================================================

interface OpcionesActualizacionMonitoreo {
  tieneContexto: () => boolean;

  puedeActualizar: () => boolean;

  actualizar: (
    signal: AbortSignal,

    sigueVigente: () => boolean,
  ) => Promise<void>;
}

// =====================================================
// 6. INICIALIZAR ACTUALIZACION AUTOMATICA
// =====================================================

export function inicializarActualizacionMonitoreo(
  raiz: HTMLElement,

  opciones: OpcionesActualizacionMonitoreo,
): () => void {
  const INTERVALO_ACTUALIZACION = 30_000;

  const INTERVALO_REINTENTO = 2_000;

  const cicloVida = new AbortController();

  let controlador: AbortController | null = null;

  let temporizador: number | null = null;

  let pendiente = false;

  let cerrado = false;

  const punterosActivos = new Set<number>();

  // ===================================================
  // 6.1. DETECTAR INTERACCIONES ACTIVAS
  // ===================================================

  function existeInteraccionActiva(): boolean {
    const elemento = document.activeElement;

    const controlActivo =
      elemento instanceof HTMLElement &&
      raiz.contains(elemento) &&
      elemento.matches("input, select, textarea, [contenteditable='true']");

    return (
      punterosActivos.size > 0 ||
      controlActivo ||
      Boolean(document.querySelector("dialog[open]"))
    );
  }

  // ===================================================
  // 6.2. PROGRAMAR ACTUALIZACION
  // ===================================================

  function programar(demora = 300): void {
    if (
      cerrado ||
      !pendiente ||
      temporizador !== null ||
      controlador !== null ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    temporizador = window.setTimeout(() => {
      temporizador = null;

      void ejecutar();
    }, demora);
  }

  function solicitarActualizacion(): void {
    pendiente = true;

    programar();
  }

  // ===================================================
  // 6.3. INVALIDAR CONSULTA
  // ===================================================

  function invalidarConsulta(): void {
    if (controlador) {
      pendiente = true;

      controlador.abort();
    }
  }

  // ===================================================
  // 6.4. EJECUTAR ACTUALIZACION
  // ===================================================

  async function ejecutar(): Promise<void> {
    if (cerrado) {
      return;
    }

    if (!raiz.isConnected) {
      detener();

      return;
    }

    if (!pendiente || controlador || document.visibilityState !== "visible") {
      return;
    }

    if (!opciones.tieneContexto()) {
      pendiente = false;

      return;
    }

    if (existeInteraccionActiva() || !opciones.puedeActualizar()) {
      programar(INTERVALO_REINTENTO);

      return;
    }

    pendiente = false;

    const solicitud = new AbortController();

    controlador = solicitud;

    function sigueVigente(): boolean {
      return (
        !cerrado &&
        raiz.isConnected &&
        controlador === solicitud &&
        !solicitud.signal.aborted &&
        document.visibilityState === "visible" &&
        opciones.tieneContexto() &&
        opciones.puedeActualizar() &&
        !existeInteraccionActiva()
      );
    }

    try {
      await opciones.actualizar(
        solicitud.signal,

        sigueVigente,
      );
    } catch {
      // Conservar informacion visible si falla la consulta.
    } finally {
      if (controlador === solicitud) {
        controlador = null;
      }

      programar();
    }
  }

  // ===================================================
  // 6.5. ESCUCHAR NOTIFICACIONES
  // ===================================================

  const liberarCanal = escucharCambiosMonitoreo(() => {
    invalidarConsulta();

    solicitarActualizacion();
  });

  // ===================================================
  // 6.6. ACTUALIZACION PERIODICA
  // ===================================================

  const intervalo = window.setInterval(
    solicitarActualizacion,

    INTERVALO_ACTUALIZACION,
  );

  // ===================================================
  // 6.7. PROTEGER INTERACCIONES
  // ===================================================

  const eventosInteraccion = [
    "input",
    "change",
    "keydown",
    "focusin",
    "focusout",
    "click",
    "submit",
  ];

  for (const evento of eventosInteraccion) {
    raiz.addEventListener(
      evento,

      invalidarConsulta,

      {
        capture: true,
        signal: cicloVida.signal,
      },
    );
  }

  raiz.addEventListener(
    "pointerdown",

    (evento) => {
      punterosActivos.add(evento.pointerId);

      invalidarConsulta();
    },

    {
      capture: true,
      signal: cicloVida.signal,
    },
  );

  function finalizarPuntero(evento: PointerEvent): void {
    punterosActivos.delete(evento.pointerId);
  }

  document.addEventListener(
    "pointerup",

    finalizarPuntero,

    {
      signal: cicloVida.signal,
    },
  );

  document.addEventListener(
    "pointercancel",

    finalizarPuntero,

    {
      signal: cicloVida.signal,
    },
  );

  // ===================================================
  // 6.8. VISIBILIDAD DE LA PAGINA
  // ===================================================

  document.addEventListener(
    "visibilitychange",

    () => {
      if (document.visibilityState === "visible") {
        solicitarActualizacion();
      } else {
        invalidarConsulta();

        punterosActivos.clear();
      }
    },

    {
      signal: cicloVida.signal,
    },
  );

  window.addEventListener(
    "focus",

    solicitarActualizacion,

    {
      signal: cicloVida.signal,
    },
  );

  window.addEventListener(
    "blur",

    () => {
      punterosActivos.clear();
    },

    {
      signal: cicloVida.signal,
    },
  );

  window.addEventListener(
    "pageshow",

    solicitarActualizacion,

    {
      signal: cicloVida.signal,
    },
  );

  // ===================================================
  // 6.9. LIBERAR RECURSOS
  // ===================================================

  function detener(): void {
    if (cerrado) {
      return;
    }

    cerrado = true;

    pendiente = false;

    controlador?.abort();

    controlador = null;

    window.clearInterval(intervalo);

    if (temporizador !== null) {
      window.clearTimeout(temporizador);

      temporizador = null;
    }

    liberarCanal();

    cicloVida.abort();

    punterosActivos.clear();
  }

  document.addEventListener(
    "astro:before-swap",

    detener,

    {
      once: true,
      signal: cicloVida.signal,
    },
  );

  window.addEventListener(
    "pagehide",

    (evento) => {
      if (evento.persisted) {
        invalidarConsulta();
      } else {
        detener();
      }
    },

    {
      signal: cicloVida.signal,
    },
  );

  return detener;
}
