import { MotorReemplazo } from "./MotorReemplazo.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MAX_ZOOM = 2.5;
const MIN_ZOOM = 0.65;

export class AppController {
  constructor() {
    this.elements = this._obtenerElementos();
    this.motor = null;
    this.costosEntrada = new Map();
    this.salvamentosEntrada = new Map();
    this.nodoSeleccionado = null;
    this.arcoSeleccionado = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.arrastre = null;

    this._conectarEventos();
    this.elements.loadCase.disabled = false;
    this._actualizarTablaVariables();
    this._renderizarGrafo();
    this._mostrarAviso(
      this.elements.validationMessage,
      "Ingresa datos válidos para construir el árbol de decisión.",
      "info",
    );
  }

  _obtenerElementos() {
    const ids = {
      exerciseForm: "exercise-form",
      horizonN: "horizon-n",
      initialAge: "initial-age",
      maximumAge: "maximum-age",
      discountFactor: "discount-factor",
      investmentCost: "investment-cost",
      operatingCosts: "operating-cost-inputs",
      salvageValues: "salvage-value-inputs",
      loadCase: "load-case",
      validationMessage: "validation-message",
      addStage: "add-stage",
      solveBackward: "solve-backward",
      graphProgress: "graph-progress",
      graphViewport: "graph-viewport",
      decisionCanvas: "decision-canvas",
      graphScene: "graph-scene",
      graphGuides: "graph-guides",
      graphEdges: "graph-edges",
      graphNodes: "graph-nodes",
      graphEmptyState: "graph-empty-state",
      inspectorEmpty: "inspector-empty",
      inspectorContent: "inspector-content",
      inspectorKind: "inspector-kind",
      inspectorTitle: "inspector-title",
      inspectorFormula: "inspector-formula",
      inspectorCost: "inspector-cost",
      manualCalculation: "manual-calculation",
      validateCalculation: "validate-calculation",
      calculationMessage: "calculation-message",
    };
    const elements = {};

    for (const [key, id] of Object.entries(ids)) {
      const element = document.getElementById(id);
      if (!element) {
        throw new Error(`No se encontró el elemento requerido #${id}.`);
      }
      elements[key] = element;
    }

    return elements;
  }

  _conectarEventos() {
    this.elements.exerciseForm.addEventListener("input", (event) => this._alEditarDato(event));
    this.elements.exerciseForm.addEventListener("change", (event) => this._alConfirmarDato(event));
    this.elements.loadCase.addEventListener("click", () => this._cargarCasoCamioneta());
    this.elements.addStage.addEventListener("click", () => this._agregarEtapa());
    this.elements.solveBackward.addEventListener("click", () => this._resolverSiguienteEtapa());
    this.elements.validateCalculation.addEventListener("click", () => this._validarCalculoManual());

    document.querySelector('[data-action="zoom-in"]').addEventListener("click", () => this._ajustarZoom(this.zoom * 1.2));
    document.querySelector('[data-action="zoom-out"]').addEventListener("click", () => this._ajustarZoom(this.zoom / 1.2));
    document.querySelector('[data-action="zoom-reset"]').addEventListener("click", () => this._restablecerVista());

    this.elements.graphViewport.addEventListener("wheel", (event) => this._alUsarRueda(event), { passive: false });
    this.elements.graphViewport.addEventListener("pointerdown", (event) => this._iniciarArrastre(event));
    this.elements.graphViewport.addEventListener("pointermove", (event) => this._moverLienzo(event));
    this.elements.graphViewport.addEventListener("pointerup", (event) => this._terminarArrastre(event));
    this.elements.graphViewport.addEventListener("pointercancel", (event) => this._terminarArrastre(event));
  }

  _alEditarDato(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    if (target.closest("#operating-cost-inputs")) {
      this._capturarValoresSerie(this.elements.operatingCosts, this.costosEntrada);
    } else if (target.closest("#salvage-value-inputs")) {
      this._capturarValoresSerie(this.elements.salvageValues, this.salvamentosEntrada);
    }

    this.motor = null;
    this.nodoSeleccionado = null;
    this.arcoSeleccionado = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._actualizarTablaVariables();
    this._renderizarGrafo();
    this._mostrarAviso(
      this.elements.validationMessage,
      "Datos modificados. Completa los valores requeridos para reconstruir el modelo.",
      "info",
    );
  }

  _alConfirmarDato(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    if (target.id === "maximum-age" || target.id === "initial-age") {
      this._capturarValoresSerie(this.elements.operatingCosts, this.costosEntrada);
      this._capturarValoresSerie(this.elements.salvageValues, this.salvamentosEntrada);
      const edadMaxima = this._leerValorFlexible(this.elements.maximumAge);
      const edadInicial = this._leerValorFlexible(this.elements.initialAge);
      if (Number.isInteger(edadMaxima) && edadMaxima >= 1) {
        this._renderizarEntradasSerie(
          this.elements.operatingCosts,
          this.costosEntrada,
          0,
          edadMaxima - 1,
          "Costo operativo c",
          "c",
        );
        const primeraEdadSalvamento = edadInicial === 0 ? 0 : 1;
        this._renderizarEntradasSerie(
          this.elements.salvageValues,
          this.salvamentosEntrada,
          primeraEdadSalvamento,
          edadMaxima,
          "Valor de salvamento S",
          "S",
        );
      }
    }

    try {
      this._crearMotorDesdeFormulario();
      this._mostrarAviso(
        this.elements.validationMessage,
        "Datos válidos. Etapa inicial lista para construir el grafo.",
        "success",
      );
    } catch (error) {
      this.motor = null;
      this._renderizarGrafo();
      this._mostrarAviso(this.elements.validationMessage, this._mensajeError(error), "error");
    }
    this._actualizarTablaVariables();
  }

  _leerNumero(elemento, nombre, { entero = false, minimo = null } = {}) {
    const texto = elemento.value.trim();
    if (texto === "" || elemento.validity.badInput) {
      throw new Error(`Ingresa un valor numérico válido para ${nombre}.`);
    }

    const valor = elemento.valueAsNumber;
    if (!Number.isFinite(valor)) {
      throw new Error(`El valor de ${nombre} debe ser un número finito.`);
    }
    if (entero && !Number.isInteger(valor)) {
      throw new Error(`${nombre} debe ser un número entero.`);
    }
    if (minimo !== null && valor < minimo) {
      throw new Error(`${nombre} no puede ser menor que ${minimo}.`);
    }
    return valor;
  }

  _leerMapa(container, edadInicial, edadFinal, nombre) {
    const valores = new Map();
    for (let edad = edadInicial; edad <= edadFinal; edad += 1) {
      const input = container.querySelector(`input[data-age="${edad}"]`);
      if (!input) {
        throw new Error(`Falta el campo de ${nombre} para la edad ${edad}.`);
      }
      valores.set(edad, this._leerNumero(input, `${nombre}(${edad})`));
    }
    return valores;
  }

  _leerConfiguracion() {
    const horizonteN = this._leerNumero(this.elements.horizonN, "el horizonte N", {
      entero: true,
      minimo: 1,
    });
    const edadInicialX0 = this._leerNumero(this.elements.initialAge, "la edad inicial x₀", {
      entero: true,
      minimo: 0,
    });
    const edadMaximaXmax = this._leerNumero(this.elements.maximumAge, "la edad máxima x_max", {
      entero: true,
      minimo: 1,
    });
    if (edadInicialX0 >= edadMaximaXmax) {
      throw new Error("La edad inicial x₀ debe ser menor que la edad máxima x_max.");
    }

    const alpha = this._leerNumero(this.elements.discountFactor, "el factor de descuento α", {
      minimo: 0,
    });
    const costoInversionI = this._leerNumero(this.elements.investmentCost, "el costo de inversión I");
    const costosOperativosC = this._leerMapa(
      this.elements.operatingCosts,
      0,
      edadMaximaXmax - 1,
      "costo operativo c",
    );
    const valoresSalvamentoS = this._leerMapa(
      this.elements.salvageValues,
      edadInicialX0 === 0 ? 0 : 1,
      edadMaximaXmax,
      "valor de salvamento S",
    );

    return {
      horizonteN,
      edadInicialX0,
      edadMaximaXmax,
      alpha,
      costoInversionI,
      costosOperativosC,
      valoresSalvamentoS,
    };
  }

  _crearMotorDesdeFormulario() {
    const configuracion = this._leerConfiguracion();
    const motor = new MotorReemplazo(configuracion);
    motor.inicializarHorizonte();
    this.motor = motor;
    this.nodoSeleccionado = null;
    this.arcoSeleccionado = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._renderizarGrafo();
  }

  _capturarValoresSerie(container, destino) {
    for (const input of container.querySelectorAll("input[data-age]")) {
      destino.set(Number(input.dataset.age), input.value);
    }
  }

  _renderizarEntradasSerie(container, valores, edadInicial, edadFinal, descripcion, simbolo) {
    container.replaceChildren();
    for (let edad = edadInicial; edad <= edadFinal; edad += 1) {
      const etiqueta = document.createElement("label");
      etiqueta.className = "series-row";

      const texto = document.createElement("span");
      texto.textContent = `${simbolo}(${edad})`;

      const input = document.createElement("input");
      input.type = "number";
      input.step = "any";
      input.inputMode = "decimal";
      input.required = true;
      input.dataset.age = String(edad);
      input.setAttribute("aria-label", `${descripcion} para edad ${edad}`);
      input.value = valores.get(edad) ?? "";

      etiqueta.append(texto, input);
      container.appendChild(etiqueta);
    }
  }

  _cargarCasoCamioneta() {
    const valores = {
      "horizon-n": "2",
      "initial-age": "1",
      "maximum-age": "2",
      "discount-factor": "1",
      "investment-cost": "10000",
    };
    for (const [id, value] of Object.entries(valores)) {
      document.getElementById(id).value = value;
    }

    this.costosEntrada = new Map([[0, "1000"], [1, "3000"]]);
    this.salvamentosEntrada = new Map([[1, "7000"], [2, "4000"]]);
    this._renderizarEntradasSerie(
      this.elements.operatingCosts,
      this.costosEntrada,
      0,
      1,
      "Costo operativo c",
      "c",
    );
    this._renderizarEntradasSerie(
      this.elements.salvageValues,
      this.salvamentosEntrada,
      1,
      2,
      "Valor de salvamento S",
      "S",
    );

    try {
      this._crearMotorDesdeFormulario();
      this._mostrarAviso(
        this.elements.validationMessage,
        "Caso Camioneta Cochabamba cargado. Añade etapas para continuar.",
        "success",
      );
    } catch (error) {
      this.motor = null;
      this._renderizarGrafo();
      this._mostrarAviso(this.elements.validationMessage, this._mensajeError(error), "error");
    }
    this._actualizarTablaVariables();
  }

  _agregarEtapa() {
    try {
      if (!this.motor) {
        this._crearMotorDesdeFormulario();
      }
      this.motor.agregarEtapa();
      this.nodoSeleccionado = null;
      this.arcoSeleccionado = null;
      this._renderizarGrafo();
      const ultimaEtapa = this.motor.etapas[this.motor.etapas.length - 1];
      this._mostrarAviso(
        this.elements.validationMessage,
        `${ultimaEtapa.etiqueta} agregada al grafo.`,
        "success",
      );
    } catch (error) {
      this._mostrarAviso(this.elements.validationMessage, this._mensajeError(error), "error");
    }
  }

  _siguienteEtapaPorResolver() {
    if (!this.motor) {
      return null;
    }
    const liquidacion = this.motor.etapas.find(
      (etapa) => etapa.numeroT === this.motor.horizonteN + 1,
    );
    if (!liquidacion) {
      return null;
    }

    for (let t = this.motor.horizonteN + 1; t >= 1; t -= 1) {
      const etapa = this.motor.etapas.find((item) => item.numeroT === t);
      if (etapa && etapa.nodos.some((nodo) => nodo.costoMinimoF === null)) {
        return t;
      }
    }
    return null;
  }

  _resolverSiguienteEtapa() {
    if (!this.motor || !this.motor.etapas.some(
      (etapa) => etapa.numeroT === this.motor.horizonteN + 1,
    )) {
      this._mostrarAviso(
        this.elements.validationMessage,
        "Añade etapas hasta llegar a Liquidación antes de resolver hacia atrás.",
        "error",
      );
      return;
    }

    const t = this._siguienteEtapaPorResolver();
    if (t === null) {
      this._mostrarAviso(
        this.elements.calculationMessage,
        "Todas las etapas ya fueron resueltas.",
        "success",
      );
      return;
    }

    try {
      this.motor.evaluarEtapaAtras(t);
      if (t === 1) {
        this.motor.trazarPoliticaOptima();
      }
      this._renderizarGrafo();
      this._actualizarTablaVariables();
      const siguiente = this._siguienteEtapaPorResolver();
      this._mostrarAviso(
        this.elements.calculationMessage,
        siguiente === null
          ? "Política óptima calculada y trazada desde el estado inicial."
          : `Etapa t=${t} resuelta. La siguiente etapa hacia atrás es t=${siguiente}.`,
        "success",
      );
    } catch (error) {
      this._mostrarAviso(this.elements.validationMessage, this._mensajeError(error), "error");
    }
  }

  _validarCalculoManual() {
    if (!this.arcoSeleccionado || this.arcoSeleccionado.costoTotalRama === null) {
      this._mostrarAviso(
        this.elements.calculationMessage,
        "Resuelve primero las etapas posteriores para conocer el costo total de esta rama.",
        "error",
      );
      return;
    }

    try {
      const ingresado = this._leerNumero(
        this.elements.manualCalculation,
        "el resultado del cálculo manual",
      );
      const esperado = this.arcoSeleccionado.costoTotalRama;
      const tolerancia = Math.max(1e-6, Math.abs(esperado) * 1e-9);
      const correcto = Math.abs(ingresado - esperado) <= tolerancia;
      this._mostrarAviso(
        this.elements.calculationMessage,
        correcto
          ? `Cálculo correcto: ${this._formatearNumero(esperado)}.`
          : `Cálculo distinto. El costo de la rama es ${this._formatearNumero(esperado)}.`,
        correcto ? "success" : "error",
      );
    } catch (error) {
      this._mostrarAviso(
        this.elements.calculationMessage,
        this._mensajeError(error),
        "error",
      );
    }
  }

  _renderizarGrafo() {
    const { graphGuides, graphEdges, graphNodes, graphEmptyState, decisionCanvas } = this.elements;
    graphGuides.replaceChildren();
    graphEdges.replaceChildren();
    graphNodes.replaceChildren();

    if (!this.motor || this.motor.etapas.length === 0) {
      graphEmptyState.style.display = "";
      decisionCanvas.setAttribute("viewBox", "0 0 1200 650");
      decisionCanvas.style.minWidth = "660px";
      this._actualizarControles();
      this._aplicarTransformacion();
      this._mostrarInspectorVacio();
      this._actualizarTablaVariables();
      return;
    }

    graphEmptyState.style.display = "none";
    const etapas = this.motor.etapas;
    const edadMasAlta = Math.max(
      1,
      ...etapas.flatMap((etapa) => etapa.nodos.map((nodo) => nodo.edadX)),
    );
    const ancho = Math.max(660, etapas[etapas.length - 1].coordX + 180);
    const alto = Math.max(390, 90 + edadMasAlta * 90 + 75);
    decisionCanvas.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);
    decisionCanvas.style.minWidth = `${ancho}px`;

    for (const etapa of etapas) {
      const guia = document.createElementNS(SVG_NAMESPACE, "g");
      guia.setAttribute("class", "stage-guide");

      const titulo = document.createElementNS(SVG_NAMESPACE, "text");
      titulo.setAttribute("x", String(etapa.coordX));
      titulo.setAttribute("y", "35");
      titulo.setAttribute("text-anchor", "middle");
      titulo.textContent = etapa.etiqueta === "Liquidación" ? "LIQUIDACIÓN" : `t = ${etapa.numeroT}`;

      const linea = document.createElementNS(SVG_NAMESPACE, "line");
      linea.setAttribute("x1", String(etapa.coordX));
      linea.setAttribute("x2", String(etapa.coordX));
      linea.setAttribute("y1", "48");
      linea.setAttribute("y2", String(alto - 25));

      guia.append(titulo, linea);
      graphGuides.appendChild(guia);
    }

    for (const arco of this.motor.arcos) {
      const path = arco.toSVGPath();
      path.setAttribute("marker-end", "url(#arrow-head)");
      path.setAttribute("aria-hidden", "true");
      path.setAttribute("pointer-events", "none");

      const hitArea = arco.toSVGPath();
      hitArea.removeAttribute("id");
      hitArea.setAttribute("class", "arco-hit-area");
      hitArea.setAttribute("data-arc-id", arco.id);
      hitArea.setAttribute("tabindex", "0");
      hitArea.setAttribute("role", "button");
      hitArea.setAttribute("aria-label", this._formulaArco(arco));
      hitArea.addEventListener("click", () => this._seleccionarArco(arco));
      hitArea.addEventListener("keydown", (event) => this._alActivarConTeclado(event, () => this._seleccionarArco(arco)));
      if (arco === this.arcoSeleccionado) {
        hitArea.classList.add("seleccionado");
        path.classList.add("seleccionado");
      }

      graphEdges.appendChild(hitArea);
      path.setAttribute("tabindex", "-1");
      path.removeAttribute("role");
      path.removeAttribute("aria-label");
      path.removeAttribute("data-formula");
      if (arco === this.arcoSeleccionado) {
        path.classList.add("seleccionado");
      }
      graphEdges.appendChild(path);

      const etiqueta = document.createElementNS(SVG_NAMESPACE, "text");
      etiqueta.setAttribute("class", "arc-label");
      etiqueta.setAttribute("text-anchor", "middle");
      etiqueta.setAttribute("pointer-events", "none");
      if (arco.destino) {
        const offsetX = arco.tipo === "CONSERVAR" ? -22 : arco.tipo === "REEMPLAZAR" ? 22 : 0;
        etiqueta.setAttribute("x", String((arco.origen.cx + arco.destino.cx) / 2 + offsetX));
        etiqueta.setAttribute("y", String((arco.origen.cy + arco.destino.cy) / 2 - 9));
      } else {
        etiqueta.setAttribute("x", String(arco.origen.cx));
        etiqueta.setAttribute("y", String(arco.origen.cy - 58));
      }
      etiqueta.textContent = this._etiquetaArco(arco);
      graphEdges.appendChild(etiqueta);
    }

    for (const etapa of etapas) {
      for (const nodo of etapa.nodos) {
        const elemento = nodo.toSVGElement();
        elemento.setAttribute("role", "button");
        elemento.setAttribute("tabindex", "0");
        elemento.setAttribute(
          "aria-label",
          `Estado t=${nodo.etapaT}, edad ${nodo.edadX}, costo mínimo ${nodo.costoMinimoF === null ? "pendiente" : this._formatearNumero(nodo.costoMinimoF)}`,
        );
        elemento.addEventListener("click", () => this._seleccionarNodo(nodo));
        elemento.addEventListener("keydown", (event) => this._alActivarConTeclado(event, () => this._seleccionarNodo(nodo)));
        if (nodo === this.nodoSeleccionado) {
          elemento.classList.add("seleccionado");
        }
        graphNodes.appendChild(elemento);
      }
    }

    this._aplicarTransformacion();
    this._actualizarControles();
    this._actualizarTablaVariables();
    if (this.arcoSeleccionado) {
      this._mostrarInspectorArco(this.arcoSeleccionado);
    } else if (this.nodoSeleccionado) {
      this._mostrarInspectorNodo(this.nodoSeleccionado);
    } else {
      this._mostrarInspectorVacio();
    }
  }

  _formulaArco(arco) {
    const edad = arco.origen.edadX;
    const alpha = this._formatearNumero(this.motor.alpha);
    if (arco.tipo === "LIQUIDAR") {
      const salvamento = this.motor.valoresSalvamentoS.get(edad);
      return `Liquidar: −S(${edad}) = −${this._formatearNumero(salvamento)} = ${this._formatearNumero(arco.costoInmediato)}`;
    }

    const continuacion = arco.destino?.costoMinimoF;
    const valorContinuacion = continuacion === null || continuacion === undefined
      ? "pendiente"
      : this._formatearNumero(continuacion);
    const total = arco.costoTotalRama === null
      ? "pendiente"
      : this._formatearNumero(arco.costoTotalRama);

    if (arco.tipo === "CONSERVAR") {
      const costo = this.motor.costosOperativosC.get(edad);
      return `Conservar: c(${edad}) + α · f₍${arco.destino.etapaT}₎(${arco.destino.edadX}) = ${this._formatearNumero(costo)} + ${alpha} × ${valorContinuacion} = ${total}`;
    }

    const salvamento = this.motor.valoresSalvamentoS.get(edad);
    const costoNuevo = this.motor.costosOperativosC.get(0);
    return `Reemplazar: I − S(${edad}) + c(0) + α · f₍${arco.destino.etapaT}₎(1) = ${this._formatearNumero(this.motor.costoInversionI)} − ${this._formatearNumero(salvamento)} + ${this._formatearNumero(costoNuevo)} + ${alpha} × ${valorContinuacion} = ${total}`;
  }

  _etiquetaArco(arco) {
    const nombre = this._nombreDecision(arco.tipo);
    if (arco.costoTotalRama !== null) {
      return `${nombre} · ${this._formatearNumero(arco.costoTotalRama)}`;
    }
    return nombre;
  }

  _nombreDecision(tipo) {
    return {
      CONSERVAR: "Conservar",
      REEMPLAZAR: "Reemplazar",
      LIQUIDAR: "Liquidar",
    }[tipo] ?? tipo;
  }

  _seleccionarNodo(nodo) {
    this.nodoSeleccionado = nodo;
    this.arcoSeleccionado = null;
    this._renderizarGrafo();
  }

  _seleccionarArco(arco) {
    this.arcoSeleccionado = arco;
    this.nodoSeleccionado = null;
    this._renderizarGrafo();
  }

  _mostrarInspectorNodo(nodo) {
    this.elements.inspectorEmpty.hidden = true;
    this.elements.inspectorContent.hidden = false;
    this.elements.inspectorKind.textContent = `ESTADO · t=${nodo.etapaT}`;
    this.elements.inspectorTitle.textContent = `Edad del equipo x=${nodo.edadX}`;

    const salidas = this.motor.arcos.filter((arco) => arco.origen === nodo);
    this.elements.inspectorFormula.textContent = salidas.length > 0
      ? salidas.map((arco) => this._formulaArco(arco)).join("\n")
      : "Estado terminal sin decisiones adicionales.";
    this.elements.inspectorCost.textContent = nodo.costoMinimoF === null
      ? "Costo mínimo fₜ(x): pendiente de resolver"
      : `f${nodo.etapaT}(${nodo.edadX}) = ${this._formatearNumero(nodo.costoMinimoF)} · ${this._nombreDecision(nodo.decisionOptima)}`;
    this._configurarCalculoManual(null);
  }

  _mostrarInspectorArco(arco) {
    this.elements.inspectorEmpty.hidden = true;
    this.elements.inspectorContent.hidden = false;
    this.elements.inspectorKind.textContent = `DECISIÓN · ${this._nombreDecision(arco.tipo).toUpperCase()}`;
    this.elements.inspectorTitle.textContent = `Desde (t=${arco.origen.etapaT}, x=${arco.origen.edadX})`;
    this.elements.inspectorFormula.textContent = this._formulaArco(arco);
    this.elements.inspectorCost.textContent = arco.costoTotalRama === null
      ? "Costo total de rama: pendiente"
      : `Costo total de rama: ${this._formatearNumero(arco.costoTotalRama)}`;
    this._configurarCalculoManual(arco);
  }

  _configurarCalculoManual(arco) {
    const disponible = Boolean(arco && arco.costoTotalRama !== null);
    this.elements.manualCalculation.disabled = !disponible;
    this.elements.validateCalculation.disabled = !disponible;
    this.elements.manualCalculation.value = "";
    this._mostrarAviso(
      this.elements.calculationMessage,
      disponible
        ? "Ingresa el costo total calculado para validar esta rama."
        : "Resuelve las etapas posteriores para habilitar la validación manual.",
      "info",
    );
  }

  _mostrarInspectorVacio() {
    this.elements.inspectorEmpty.hidden = false;
    this.elements.inspectorContent.hidden = true;
    this.elements.manualCalculation.disabled = true;
    this.elements.validateCalculation.disabled = true;
    this.elements.manualCalculation.value = "";
    this._mostrarAviso(
      this.elements.calculationMessage,
      "Selecciona una rama resuelta para ingresar y validar un cálculo manual.",
      "subtle",
    );
  }

  _actualizarControles() {
    const tieneMotor = Boolean(this.motor);
    const liquidacionAgregada = tieneMotor && this.motor.etapas.some(
      (etapa) => etapa.numeroT === this.motor.horizonteN + 1,
    );
    const siguiente = this._siguienteEtapaPorResolver();

    this.elements.addStage.disabled = !tieneMotor || this.motor.etapas.length >= this.motor.horizonteN + 1;
    this.elements.solveBackward.disabled = !liquidacionAgregada || siguiente === null;
    this.elements.solveBackward.textContent = !tieneMotor
      ? "Resolver etapa t hacia atrás"
      : !liquidacionAgregada
        ? "Resolver desde liquidación"
        : siguiente === null
          ? "Política resuelta"
          : `Resolver t=${siguiente} hacia atrás`;
    for (const control of document.querySelectorAll('[data-action^="zoom-"]')) {
      control.disabled = !tieneMotor;
    }

    if (!tieneMotor || this.motor.etapas.length === 0) {
      this.elements.graphProgress.textContent = "SIN ETAPAS";
    } else {
      const ultima = this.motor.etapas[this.motor.etapas.length - 1];
      this.elements.graphProgress.textContent = ultima.etiqueta === "Liquidación"
        ? `${this.motor.etapas.length} COLUMNAS · LIQUIDACIÓN`
        : `${this.motor.etapas.length} ${this.motor.etapas.length === 1 ? "ETAPA" : "ETAPAS"}`;
    }
  }

  _actualizarTablaVariables() {
    const valores = new Map([
      ["horizonteN", this._leerValorFlexible(this.elements.horizonN)],
      ["etapaActual", this.motor ? this.motor.etapas[this.motor.etapas.length - 1]?.numeroT : null],
      ["edadInicialX0", this._leerValorFlexible(this.elements.initialAge)],
      ["edadMaximaXmax", this._leerValorFlexible(this.elements.maximumAge)],
      ["alpha", this._leerValorFlexible(this.elements.discountFactor)],
      ["costoInversionI", this._leerValorFlexible(this.elements.investmentCost)],
      ["costosOperativosC", this._resumenSerie(this.elements.operatingCosts, "c")],
      ["valoresSalvamentoS", this._resumenSerie(this.elements.salvageValues, "S")],
      ["costoMinimoF", this.motor?.etapas[0]?.nodos[0]?.costoMinimoF ?? null],
    ]);

    for (const [variable, valor] of valores) {
      const celda = document.querySelector(`[data-variable-value="${variable}"]`);
      if (celda) {
        celda.textContent = valor === null || valor === "" ? "—" : String(valor);
      }
    }
  }

  _resumenSerie(container, simbolo) {
    const entradas = Array.from(container.querySelectorAll("input[data-age]"));
    if (entradas.length === 0 || entradas.some((input) => input.value.trim() === "")) {
      return null;
    }
    return entradas
      .map((input) => `${simbolo}(${input.dataset.age})=${this._formatearNumero(input.valueAsNumber)}`)
      .join("; ");
  }

  _leerValorFlexible(input) {
    if (!input || input.value.trim() === "" || input.validity.badInput) {
      return null;
    }
    const valor = input.valueAsNumber;
    return Number.isFinite(valor) ? valor : null;
  }

  _formatearNumero(valor) {
    return new Intl.NumberFormat("es-BO", {
      maximumFractionDigits: 2,
    }).format(valor);
  }

  _mostrarAviso(elemento, mensaje, tipo) {
    elemento.textContent = mensaje;
    elemento.classList.remove("notice-info", "notice-error", "notice-success", "notice-subtle");
    elemento.classList.add(`notice-${tipo}`);
  }

  _mensajeError(error) {
    return error instanceof Error ? error.message : "Ocurrió un error inesperado al procesar los datos.";
  }

  _alActivarConTeclado(event, accion) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      accion();
    }
  }

  _alUsarRueda(event) {
    if (!this.motor || event.ctrlKey) {
      return;
    }
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    this._ajustarZoom(this.zoom * factor, event.clientX, event.clientY);
  }

  _iniciarArrastre(event) {
    if (event.button !== 0 || event.target.closest(".nodo-estado, .arco-decision, .arco-hit-area")) {
      return;
    }
    this.arrastre = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    this.elements.graphViewport.setPointerCapture(event.pointerId);
    this.elements.graphViewport.classList.add("is-panning");
  }

  _moverLienzo(event) {
    if (!this.arrastre || event.pointerId !== this.arrastre.pointerId) {
      return;
    }
    const rect = this.elements.decisionCanvas.getBoundingClientRect();
    const viewBox = this.elements.decisionCanvas.viewBox.baseVal;
    this.panX += (event.clientX - this.arrastre.x) * viewBox.width / rect.width;
    this.panY += (event.clientY - this.arrastre.y) * viewBox.height / rect.height;
    this.arrastre.x = event.clientX;
    this.arrastre.y = event.clientY;
    this._aplicarTransformacion();
  }

  _terminarArrastre(event) {
    if (!this.arrastre || event.pointerId !== this.arrastre.pointerId) {
      return;
    }
    this.arrastre = null;
    this.elements.graphViewport.classList.remove("is-panning");
    if (this.elements.graphViewport.hasPointerCapture(event.pointerId)) {
      this.elements.graphViewport.releasePointerCapture(event.pointerId);
    }
  }

  _ajustarZoom(valor, clientX = null, clientY = null) {
    const nuevoZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, valor));
    if (nuevoZoom === this.zoom) {
      return;
    }

    const svg = this.elements.decisionCanvas;
    const rect = svg.getBoundingClientRect();
    const puntoX = clientX === null ? rect.left + rect.width / 2 : clientX;
    const puntoY = clientY === null ? rect.top + rect.height / 2 : clientY;
    const punto = svg.createSVGPoint();
    punto.x = puntoX;
    punto.y = puntoY;
    const coordenada = punto.matrixTransform(svg.getScreenCTM().inverse());
    const razon = nuevoZoom / this.zoom;
    this.panX = coordenada.x - (coordenada.x - this.panX) * razon;
    this.panY = coordenada.y - (coordenada.y - this.panY) * razon;
    this.zoom = nuevoZoom;
    this._aplicarTransformacion();
  }

  _restablecerVista() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._aplicarTransformacion();
  }

  _aplicarTransformacion() {
    this.elements.graphScene.setAttribute(
      "transform",
      `translate(${this.panX} ${this.panY}) scale(${this.zoom})`,
    );
  }
}

function iniciarAplicacion() {
  new AppController();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarAplicacion, { once: true });
} else {
  iniciarAplicacion();
}
