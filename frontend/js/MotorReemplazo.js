import { Etapa } from "./Etapa.js";
import { NodoEstado } from "./NodoEstado.js";
import { ArcoDecision } from "./ArcoDecision.js";

export class MotorReemplazo {
  constructor({
    horizonteN,
    edadInicialX0,
    edadMaximaXmax,
    alpha = 1,
    costoInversionI,
    costosOperativosC,
    valoresSalvamentoS,
  }) {
    this.horizonteN = horizonteN;
    this.edadInicialX0 = edadInicialX0;
    this.edadMaximaXmax = edadMaximaXmax;
    this.alpha = alpha;
    this.costoInversionI = costoInversionI;
    this.costosOperativosC = this._normalizarMapa(costosOperativosC, "costosOperativosC");
    this.valoresSalvamentoS = this._normalizarMapa(valoresSalvamentoS, "valoresSalvamentoS");
    this.etapas = [];
    this.arcos = [];
  }

  _normalizarMapa(valores, nombre) {
    if (valores instanceof Map) {
      return new Map(valores);
    }
    if (valores && typeof valores === "object" && !Array.isArray(valores)) {
      return new Map(Object.entries(valores).map(([edad, valor]) => [Number(edad), valor]));
    }
    throw new TypeError(`${nombre} debe ser un Map o un objeto indexado por edad.`);
  }

  _exigirValor(mapa, edad, nombre) {
    const valor = mapa.get(edad);
    if (typeof valor !== "number" || !Number.isFinite(valor)) {
      throw new Error(`Falta un valor numérico válido de ${nombre} para la edad ${edad}.`);
    }
    return valor;
  }

  _validarParametros() {
    if (!Number.isInteger(this.horizonteN) || this.horizonteN < 1) {
      throw new RangeError("horizonteN debe ser un entero positivo.");
    }
    if (!Number.isInteger(this.edadMaximaXmax) || this.edadMaximaXmax < 1) {
      throw new RangeError("edadMaximaXmax debe ser un entero positivo.");
    }
    if (
      !Number.isInteger(this.edadInicialX0) ||
      this.edadInicialX0 < 0 ||
      this.edadInicialX0 >= this.edadMaximaXmax
    ) {
      throw new RangeError("edadInicialX0 debe ser no negativa y menor que edadMaximaXmax.");
    }
    if (typeof this.alpha !== "number" || !Number.isFinite(this.alpha) || this.alpha < 0) {
      throw new TypeError("alpha debe ser un número finito no negativo.");
    }
    if (typeof this.costoInversionI !== "number" || !Number.isFinite(this.costoInversionI)) {
      throw new TypeError("costoInversionI debe ser un número finito.");
    }

    for (let edad = 0; edad < this.edadMaximaXmax; edad += 1) {
      this._exigirValor(this.costosOperativosC, edad, "costo operativo c(x)");
    }
    for (let edad = 1; edad <= this.edadMaximaXmax; edad += 1) {
      this._exigirValor(this.valoresSalvamentoS, edad, "valor de salvamento S(x)");
    }
    for (const etapa of this.etapas) {
      for (const nodo of etapa.nodos) {
        this._exigirValor(this.valoresSalvamentoS, nodo.edadX, "valor de salvamento S(x)");
      }
    }
  }

  _coordenadaY(edad) {
    return 90 + edad * 90;
  }

  _nodo(etapaT, edadX, coordX) {
    return new NodoEstado({
      id: `t${etapaT}_x${edadX}`,
      etapaT,
      edadX,
      cx: coordX,
      cy: this._coordenadaY(edadX),
    });
  }

  _crearArco(origen, destino, tipo, costoInmediato) {
    const arco = new ArcoDecision({
      id: `a_${origen.id}_${tipo.toLowerCase()}_${destino ? destino.id : "liquidar"}`,
      origen,
      destino,
      tipo,
      etiquetaFormula: tipo,
      costoInmediato,
      alpha: this.alpha,
    });
    this.arcos.push(arco);
    return arco;
  }

  _crearTransiciones(etapaOrigen, etapaDestino) {
    for (const nodoOrigen of etapaOrigen.nodos) {
      if (nodoOrigen.edadX < this.edadMaximaXmax) {
        const destinoConservar = etapaDestino.obtenerNodoPorEdad(nodoOrigen.edadX + 1)
          ?? etapaDestino.agregarNodo(this._nodo(
            etapaDestino.numeroT,
            nodoOrigen.edadX + 1,
            etapaDestino.coordX,
          ));
        this._crearArco(
          nodoOrigen,
          destinoConservar,
          "CONSERVAR",
          this._exigirValor(this.costosOperativosC, nodoOrigen.edadX, "costo operativo c(x)"),
        );
      }

      const destinoReemplazar = etapaDestino.obtenerNodoPorEdad(1)
        ?? etapaDestino.agregarNodo(this._nodo(etapaDestino.numeroT, 1, etapaDestino.coordX));
      const costoReemplazo = this.costoInversionI
        + this._exigirValor(this.costosOperativosC, 0, "costo operativo c(0)")
        - this._exigirValor(this.valoresSalvamentoS, nodoOrigen.edadX, "valor de salvamento S(x)");
      this._crearArco(nodoOrigen, destinoReemplazar, "REEMPLAZAR", costoReemplazo);
    }
  }

  inicializarHorizonte() {
    this._validarParametros();
    const etapaInicial = new Etapa(1, "Etapa 1", 120);
    etapaInicial.agregarNodo(this._nodo(1, this.edadInicialX0, etapaInicial.coordX));
    this.etapas = [etapaInicial];
    this.arcos = [];
    return etapaInicial;
  }

  agregarEtapa() {
    this._validarParametros();
    if (this.etapas.length === 0) {
      throw new Error("Inicializa el horizonte antes de agregar etapas.");
    }
    if (this.etapas.length >= this.horizonteN + 1) {
      throw new RangeError("El horizonte ya incluye la etapa de liquidación.");
    }

    const etapaOrigen = this.etapas[this.etapas.length - 1];
    const numeroT = etapaOrigen.numeroT + 1;
    const etapaDestino = new Etapa(numeroT, numeroT === this.horizonteN + 1 ? "Liquidación" : `Etapa ${numeroT}`, 120 + (numeroT - 1) * 220);

    this._crearTransiciones(etapaOrigen, etapaDestino);
    if (numeroT === this.horizonteN + 1) {
      for (const nodo of etapaDestino.nodos) {
        this._crearArco(
          nodo,
          null,
          "LIQUIDAR",
          -this._exigirValor(this.valoresSalvamentoS, nodo.edadX, "valor de salvamento S(x)"),
        );
      }
    }

    this.etapas.push(etapaDestino);
    return etapaDestino;
  }

  quitarUltimaEtapa() {
    if (this.etapas.length <= 1) {
      throw new RangeError("No se puede quitar la etapa inicial.");
    }

    const etapaQuitada = this.etapas.pop();
    const nodosQuitados = new Set(etapaQuitada.nodos);
    this.arcos = this.arcos.filter(
      (arco) => !nodosQuitados.has(arco.origen) && !nodosQuitados.has(arco.destino),
    );
    return etapaQuitada;
  }

  evaluarEtapaAtras(t) {
    this._validarParametros();
    const etapa = this.etapas.find((item) => item.numeroT === t);
    if (!etapa) {
      throw new RangeError(`No existe la etapa t=${t}.`);
    }

    const esLiquidacion = t === this.horizonteN + 1;
    if (esLiquidacion) {
      for (const nodo of etapa.nodos) {
        const opciones = this.arcos.filter(
          (arco) => arco.origen === nodo && arco.tipo === "LIQUIDAR",
        );
        this._seleccionarDecision(nodo, opciones);
      }
      return etapa;
    }

    const etapaSiguiente = this.etapas.find((item) => item.numeroT === t + 1);
    if (!etapaSiguiente) {
      throw new Error(`Agrega la etapa t=${t + 1} antes de evaluar t=${t}.`);
    }

    for (const nodo of etapa.nodos) {
      const opciones = this.arcos.filter(
        (arco) => arco.origen === nodo && arco.tipo !== "LIQUIDAR",
      );
      this._seleccionarDecision(nodo, opciones);
    }
    return etapa;
  }

  _seleccionarDecision(nodo, opciones) {
    if (opciones.length === 0) {
      throw new Error(`El nodo ${nodo.id} no tiene decisiones válidas.`);
    }

    const costos = opciones.map((arco) => arco.calcularCostoRama(this.alpha));
    const minimo = Math.min(...costos);
    for (const arco of opciones) {
      arco.esOptimo = arco.costoTotalRama === minimo;
    }
    const arcoOptimo = opciones[costos.indexOf(minimo)];
    nodo.actualizarValorF(minimo, arcoOptimo.tipo);
  }

  trazarPoliticaOptima() {
    const etapaInicial = this.etapas.find((etapa) => etapa.numeroT === 1);
    if (!etapaInicial || etapaInicial.nodos.length !== 1) {
      throw new Error("Inicializa el horizonte antes de trazar la política óptima.");
    }

    for (const etapa of this.etapas) {
      for (const nodo of etapa.nodos) {
        nodo.esParteRutaOptima = false;
      }
    }

    let nodoActual = etapaInicial.nodos[0];
    nodoActual.esParteRutaOptima = true;
    while (nodoActual.etapaT <= this.horizonteN + 1) {
      const arcoOptimo = this.arcos.find(
        (arco) => arco.origen === nodoActual && arco.esOptimo,
      );
      if (!arcoOptimo) {
        throw new Error(`La decisión óptima del nodo ${nodoActual.id} aún no está calculada.`);
      }

      if (arcoOptimo.destino === null) {
        break;
      }
      nodoActual = arcoOptimo.destino;
      nodoActual.esParteRutaOptima = true;
    }
    return nodoActual;
  }
}
