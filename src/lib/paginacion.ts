interface ConfiguracionPaginacion {
  contenedor: string;
  selectorFilas: string;
  filaVacia: string;
}

export function crearPaginacion(config: ConfiguracionPaginacion) {
  const contenedor = document.getElementById(config.contenedor);

  if (!contenedor) {
    throw new Error(`No existe el paginador ${config.contenedor}`);
  }

  let filas = Array.from(
    document.querySelectorAll<HTMLTableRowElement>(config.selectorFilas),
  );

  const filaVacia = document.getElementById(config.filaVacia);

  const cantidad =
    contenedor.querySelector<HTMLSelectElement>("[data-cantidad]")!;

  const resumen = contenedor.querySelector<HTMLElement>("[data-resumen]")!;

  const paginas = contenedor.querySelector<HTMLElement>("[data-paginas]")!;

  const primera =
    contenedor.querySelector<HTMLButtonElement>("[data-primera]")!;

  const anterior =
    contenedor.querySelector<HTMLButtonElement>("[data-anterior]")!;

  const siguiente =
    contenedor.querySelector<HTMLButtonElement>("[data-siguiente]")!;

  const ultima = contenedor.querySelector<HTMLButtonElement>("[data-ultima]")!;

  let paginaActual = 1;
  let registrosPorPagina = 10;
  let filasFiltradas = [...filas];

  function totalPaginas() {
    return Math.max(1, Math.ceil(filasFiltradas.length / registrosPorPagina));
  }

  function renderizar() {
    const total = filasFiltradas.length;
    const maxPaginas = totalPaginas();

    paginaActual = Math.max(1, Math.min(paginaActual, maxPaginas));

    const inicio = (paginaActual - 1) * registrosPorPagina;

    const fin = Math.min(inicio + registrosPorPagina, total);

    // Determinar las filas visibles.

    const visibles = new Set(filasFiltradas.slice(inicio, fin));

    filas.forEach((fila) => {
      fila.hidden = !visibles.has(fila);
    });

    if (filaVacia) {
      filaVacia.hidden = total > 0;
    }

    // Actualizar el contador.

    resumen.textContent =
      total === 0
        ? `Mostrando 0 de ${filas.length} registros`
        : `Mostrando ${inicio + 1}–${fin} de ${total} registros` +
          (total !== filas.length ? ` (${filas.length} en total)` : "");

    // Habilitar o deshabilitar la navegación.

    primera.disabled = paginaActual === 1;
    anterior.disabled = paginaActual === 1;

    siguiente.disabled = paginaActual === maxPaginas;

    ultima.disabled = paginaActual === maxPaginas;

    // Crear los botones numéricos.

    paginas.replaceChildren();

    const inicioPaginas = Math.max(
      1,
      Math.min(paginaActual - 2, maxPaginas - 4),
    );

    const finPaginas = Math.min(maxPaginas, inicioPaginas + 4);

    for (let numero = inicioPaginas; numero <= finPaginas; numero++) {
      const boton = document.createElement("button");

      boton.type = "button";
      boton.textContent = String(numero);

      boton.setAttribute("aria-label", `Página ${numero}`);

      const activa = numero === paginaActual;

      boton.className =
        "h-9 min-w-9 rounded-md border px-3 text-sm " +
        (activa
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-slate-300 text-slate-600 hover:bg-slate-100");

      if (activa) {
        boton.setAttribute("aria-current", "page");
      }

      boton.addEventListener("click", () => {
        paginaActual = numero;
        renderizar();
      });

      paginas.appendChild(boton);
    }
  }

  function filtrar(
    criterio: (fila: HTMLTableRowElement) => boolean,
    conservarPagina = false,
  ) {
    // Actualizar las filas existentes en la tabla.

    filas = Array.from(
      document.querySelectorAll<HTMLTableRowElement>(config.selectorFilas),
    );

    filasFiltradas = filas.filter(criterio);

    // Regresar a la primera página únicamente
    // cuando no se solicita conservar la actual.

    if (!conservarPagina) {
      paginaActual = 1;
    }

    renderizar();
  }

  cantidad.addEventListener("change", () => {
    registrosPorPagina = Number(cantidad.value);
    paginaActual = 1;

    renderizar();
  });

  primera.addEventListener("click", () => {
    paginaActual = 1;
    renderizar();
  });

  anterior.addEventListener("click", () => {
    paginaActual--;
    renderizar();
  });

  siguiente.addEventListener("click", () => {
    paginaActual++;
    renderizar();
  });

  ultima.addEventListener("click", () => {
    paginaActual = totalPaginas();
    renderizar();
  });

  renderizar();

  return {
    filtrar,
    renderizar,
  };
}
