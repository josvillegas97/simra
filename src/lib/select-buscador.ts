export function convertirSelectEnBuscador(
  select: HTMLSelectElement,
  placeholder = "Escribe para buscar...",
) {
  if (select.dataset.buscadorInicializado) return;

  select.dataset.buscadorInicializado = "true";

  const obligatorio = select.required;

  const opciones = Array.from(select.options)
    .filter((o) => o.value !== "")
    .map((o) => ({
      id: o.value,
      texto: o.textContent?.trim() || "",
    }));

  const normalizar = (texto: string) =>
    texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  // Contenedor principal

  const contenedor = document.createElement("div");
  contenedor.className = "relative";

  // Campo de búsqueda

  const input = document.createElement("input");

  input.type = "text";
  input.placeholder = placeholder;
  input.autocomplete = "off";
  input.required = obligatorio;
  input.id = `${select.id || select.name}-buscador`;

  input.className =
    "w-full rounded-lg border border-slate-300 " +
    "bg-white px-4 py-2.5 pr-10 text-sm " +
    "focus:border-blue-500 focus:outline-none " +
    "focus:ring-2 focus:ring-blue-100";

  // Botón desplegable

  const boton = document.createElement("button");

  boton.type = "button";
  boton.textContent = "⌄";
  boton.setAttribute("aria-label", "Mostrar cursos");

  boton.className =
    "absolute right-0 top-0 h-full max-h-11 " +
    "px-3 text-slate-500 hover:text-blue-600";

  // Lista de resultados

  const lista = document.createElement("div");

  lista.id = `${input.id}-opciones`;

  lista.className =
    "absolute left-0 right-0 top-full z-50 mt-1 " +
    "hidden max-h-56 overflow-y-auto rounded-lg " +
    "border border-slate-200 bg-white shadow-lg";

  lista.setAttribute("role", "listbox");

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", lista.id);

  contenedor.append(input, boton, lista);

  select.after(contenedor);

  // Conservar el select original para enviar el UUID.

  select.hidden = true;
  select.required = false;

  if (select.id) {
    Array.from(document.querySelectorAll("label"))
      .filter((label) => label.htmlFor === select.id)
      .forEach((label) => {
        label.htmlFor = input.id;
      });
  }

  let indiceActivo = -1;

  function opcionDisponible(id: string): boolean {
    return Array.from(select.options).some(
      (opcion) => opcion.value === id && !opcion.disabled && !opcion.hidden,
    );
  }

  function cerrar() {
    lista.classList.add("hidden");

    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");

    indiceActivo = -1;
  }

  function validar() {
    const seleccionValida = opciones.some(
      (o) => o.id === select.value && opcionDisponible(o.id),
    );

    if (!seleccionValida && (obligatorio || input.value)) {
      input.setCustomValidity("Selecciona una opción válida de la lista.");
    } else {
      input.setCustomValidity("");
    }
  }

  function seleccionar(id: string, texto: string) {
    if (!opcionDisponible(id)) {
      return;
    }
    select.value = id;
    input.value = texto;

    validar();
    cerrar();

    select.dispatchEvent(new Event("change", { bubbles: true }));

    input.focus();
  }

  function mostrarOpciones(mostrarTodas = false) {
    const texto = normalizar(input.value);

    const resultados = opciones.filter(
      (opcion) =>
        opcionDisponible(opcion.id) &&
        (mostrarTodas || normalizar(opcion.texto).includes(texto)),
    );

    lista.replaceChildren();

    indiceActivo = -1;

    if (resultados.length === 0) {
      const mensaje = document.createElement("p");

      mensaje.className = "px-4 py-3 text-sm text-slate-500";

      mensaje.textContent = "No se encontraron resultados.";

      lista.appendChild(mensaje);
    } else {
      resultados.forEach((opcion, indice) => {
        const elemento = document.createElement("button");

        elemento.type = "button";
        elemento.id = `${lista.id}-${indice}`;

        elemento.textContent = opcion.texto;

        elemento.setAttribute("role", "option");

        elemento.setAttribute(
          "aria-selected",
          String(opcion.id === select.value),
        );

        elemento.dataset.opcion = "true";

        elemento.className =
          "block w-full px-4 py-3 text-left " +
          "text-sm text-slate-700 hover:bg-blue-50";

        elemento.addEventListener("click", () => {
          seleccionar(opcion.id, opcion.texto);
        });

        lista.appendChild(elemento);
      });
    }

    lista.classList.remove("hidden");

    input.setAttribute("aria-expanded", "true");
  }

  function sincronizar() {
    if (select.value && !opcionDisponible(select.value)) {
      select.value = "";
    }

    const opcion = opciones.find((o) => o.id === select.value);

    input.value = opcion?.texto || "";

    input.disabled = select.disabled;
    boton.disabled = select.disabled;

    input.placeholder = select.disabled
      ? "Selecciona primero una opción..."
      : placeholder;

    validar();
    cerrar();
  }

  // Buscar mientras se escribe.

  input.addEventListener("input", () => {
    select.value = "";

    validar();
    mostrarOpciones();
  });

  // Mostrar todas las opciones al desplegar.

  boton.addEventListener("click", () => {
    if (lista.classList.contains("hidden")) {
      mostrarOpciones(true);
      input.focus();
    } else {
      cerrar();
    }
  });

  // Navegación mediante teclado.

  input.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      if (!lista.classList.contains("hidden")) {
        evento.preventDefault();
        evento.stopPropagation();
        cerrar();
      }

      return;
    }

    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();

      if (lista.classList.contains("hidden")) {
        mostrarOpciones(true);
      }

      const elementos = Array.from(
        lista.querySelectorAll<HTMLButtonElement>("[data-opcion]"),
      );

      if (!elementos.length) return;

      if (evento.key === "ArrowDown") {
        indiceActivo = (indiceActivo + 1) % elementos.length;
      } else {
        indiceActivo =
          indiceActivo <= 0 ? elementos.length - 1 : indiceActivo - 1;
      }

      elementos.forEach((elemento, indice) => {
        elemento.classList.toggle("bg-blue-100", indice === indiceActivo);
      });

      const activo = elementos[indiceActivo];

      input.setAttribute("aria-activedescendant", activo.id);

      activo.scrollIntoView({
        block: "nearest",
      });
    }

    if (evento.key === "Enter" && !lista.classList.contains("hidden")) {
      evento.preventDefault();

      lista
        .querySelectorAll<HTMLButtonElement>("[data-opcion]")
        [indiceActivo]?.click();
    }
  });

  // Cerrar al pulsar fuera del buscador.

  document.addEventListener("click", (evento) => {
    if (!contenedor.contains(evento.target as Node)) {
      cerrar();
    }
  });

  select.addEventListener("change", sincronizar);

  // Sincronizar al abrir el modal para crear o editar.

  const modal = select.closest("dialog");

  if (modal) {
    const observador = new MutationObserver(() => {
      if (modal.open) {
        sincronizar();
      } else {
        cerrar();
      }
    });

    observador.observe(modal, {
      attributes: true,
      attributeFilter: ["open"],
    });
  }

  // Validar antes de guardar.

  select.form?.addEventListener("submit", (evento) => {
    validar();

    if (!input.checkValidity()) {
      evento.preventDefault();
      input.reportValidity();
    }
  });

  sincronizar();
}
