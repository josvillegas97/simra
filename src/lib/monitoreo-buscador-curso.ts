// Buscador de cursos para las dos vistas de monitoreo.
// El selector conserva el UUID; sus opciones las gestionan los filtros académicos.
export function conectarBuscadorCursoMonitoreo(
  input: HTMLInputElement,
  selector: HTMLSelectElement,
) {
  const contenedor = document.createElement("div");
  contenedor.className = "relative";
  input.before(contenedor);
  contenedor.append(input);
  input.classList.add("pr-9");

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className =
    "absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-blue-600 disabled:opacity-50";
  boton.textContent = "⌄";
  boton.setAttribute("aria-label", "Mostrar cursos disponibles");

  const lista = document.createElement("div");
  lista.id = `${input.id}-opciones`;
  lista.className =
    "absolute left-0 right-0 top-full z-50 mt-1 hidden max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg";
  lista.setAttribute("role", "listbox");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", lista.id);
  input.setAttribute("aria-expanded", "false");
  boton.setAttribute("aria-controls", lista.id);
  boton.setAttribute("aria-expanded", "false");
  contenedor.append(boton, lista);

  let activo = -1;
  let abierto = false;
  let seleccionando = false;

  function cerrar(): void {
    abierto = false;
    activo = -1;
    lista.classList.add("hidden");
    input.setAttribute("aria-expanded", "false");
    boton.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function elegir(valor: string): void {
    selector.value = valor;
    cerrar();
    selector.dispatchEvent(new Event("change", { bubbles: true }));
    seleccionando = true;
    input.focus();
    seleccionando = false;
  }

  function mostrar(): void {
    if (input.disabled) return;
    lista.replaceChildren();
    activo = -1;
    input.removeAttribute("aria-activedescendant");

    const opciones = Array.from(selector.options).filter(
      (opcion) => !opcion.disabled && !opcion.hidden,
    );
    const cursos = opciones.filter((opcion) => opcion.value !== "");
    // La opción vacía restablece la selección/filtro de búsqueda.
    const inicial = opciones.find((opcion) => opcion.value === "");
    const visibles = inicial && (selector.value || input.value)
      ? [inicial, ...cursos]
      : cursos;

    if (!cursos.length) {
      const mensaje = document.createElement("p");
      mensaje.className = "px-3 py-2 text-sm text-slate-500";
      mensaje.textContent = "No se encontraron cursos.";
      lista.append(mensaje);
    }

    for (const [indice, opcion] of visibles.entries()) {
      const elemento = document.createElement("button");
      elemento.type = "button";
      elemento.tabIndex = -1;
      elemento.id = `${lista.id}-${indice}`;
      elemento.dataset.opcionCurso = "true";
      elemento.setAttribute("role", "option");
      elemento.setAttribute("aria-selected", String(opcion.value === selector.value));
      elemento.className =
        "block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-blue-50 break-words";
      elemento.textContent = opcion.textContent;
      elemento.addEventListener("mousedown", (evento) => evento.preventDefault());
      elemento.addEventListener("click", () => elegir(opcion.value));
      lista.append(elemento);
    }

    abierto = true;
    lista.classList.remove("hidden");
    input.setAttribute("aria-expanded", "true");
    boton.setAttribute("aria-expanded", "true");
  }

  function sincronizar(busqueda: string, deshabilitado: boolean): void {
    const texto = selector.value
      ? selector.selectedOptions[0]?.textContent?.trim() ?? ""
      : busqueda;
    if (input.value !== texto) input.value = texto;
    input.disabled = deshabilitado;
    boton.disabled = deshabilitado;
    if (deshabilitado) cerrar();
    else if (abierto) mostrar();
  }

  input.addEventListener("focus", () => {
    if (seleccionando) return;
    if (selector.value) input.select();
    mostrar();
  });
  input.addEventListener("input", mostrar);
  boton.addEventListener("mousedown", (evento) => evento.preventDefault());
  boton.addEventListener("click", () => {
    if (abierto) cerrar();
    else {
      input.focus();
      mostrar();
    }
  });

  contenedor.addEventListener("focusout", (evento) => {
    if (!contenedor.contains(evento.relatedTarget as Node | null)) cerrar();
  });

  input.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && abierto) {
      evento.preventDefault();
      cerrar();
      return;
    }

    if (evento.key === "Enter" && abierto) {
      const elementos = lista.querySelectorAll<HTMLButtonElement>("[data-opcion-curso]");
      if (activo >= 0 && elementos[activo]) {
        evento.preventDefault();
        elementos[activo].click();
      } else {
        cerrar();
      }
      return;
    }

    if (evento.key !== "ArrowDown" && evento.key !== "ArrowUp") return;
    evento.preventDefault();
    if (!abierto) mostrar();
    const elementos = Array.from(lista.querySelectorAll<HTMLButtonElement>("[data-opcion-curso]"));
    if (!elementos.length) return;
    activo = evento.key === "ArrowDown"
      ? (activo + 1) % elementos.length
      : activo <= 0 ? elementos.length - 1 : activo - 1;
    elementos.forEach((elemento, i) => elemento.classList.toggle("bg-blue-100", i === activo));
    const elemento = elementos[activo]!;
    input.setAttribute("aria-activedescendant", elemento.id);
    elemento.scrollIntoView({ block: "nearest" });
  });

  input.form?.addEventListener("submit", cerrar);
  return { sincronizar, cerrar };
}
