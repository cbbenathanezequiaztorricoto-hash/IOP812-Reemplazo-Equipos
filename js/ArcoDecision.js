const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export class ArcoDecision {
  constructor({
    id,
    origen,
    destino = null,
    tipo,
    etiquetaFormula = "",
    costoInmediato,
    costoTotalRama = null,
    esOptimo = false,
    alpha = 1,
  }) {
    if (typeof id !== "string" || id.length === 0) {
      throw new TypeError("id debe ser un texto no vacío.");
    }
    if (!origen || !["CONSERVAR", "REEMPLAZAR", "LIQUIDAR"].includes(tipo)) {
      throw new TypeError("El origen o el tipo de decisión del arco no es válido.");
    }
    if (typeof costoInmediato !== "number" || !Number.isFinite(costoInmediato)) {
      throw new TypeError("costoInmediato debe ser un número finito.");
    }

    this.id = id;
    this.origen = origen;
    this.destino = destino;
    this.tipo = tipo;
    this.etiquetaFormula = etiquetaFormula;
    this.costoInmediato = costoInmediato;
    this.costoTotalRama = costoTotalRama;
    this.esOptimo = esOptimo;
    this.alpha = alpha;
  }

  calcularCostoRama(alpha = this.alpha) {
    if (typeof alpha !== "number" || !Number.isFinite(alpha) || alpha < 0) {
      throw new TypeError("alpha debe ser un número finito no negativo.");
    }

    if (this.destino === null) {
      this.costoTotalRama = this.costoInmediato;
      return this.costoTotalRama;
    }
    if (
      typeof this.destino.costoMinimoF !== "number" ||
      !Number.isFinite(this.destino.costoMinimoF)
    ) {
      throw new Error(`El nodo destino ${this.destino.id} aún no tiene un costo mínimo calculado.`);
    }

    this.costoTotalRama = this.costoInmediato + alpha * this.destino.costoMinimoF;
    return this.costoTotalRama;
  }

  toSVGPath() {
    if (typeof document === "undefined") {
      throw new Error("toSVGPath requiere un entorno con DOM.");
    }

    const path = document.createElementNS(SVG_NAMESPACE, "path");
    let trayectoria;
    if (this.destino) {
      const inicioX = this.origen.cx + 26;
      const inicioY = this.origen.cy;
      const finX = this.destino.cx - 26;
      const finY = this.destino.cy;
      const offsetX = this.tipo === "CONSERVAR" ? -22 : this.tipo === "REEMPLAZAR" ? 22 : 0;
      const controlX = (inicioX + finX) / 2 + offsetX;
      trayectoria = `M ${inicioX} ${inicioY} C ${controlX} ${inicioY}, ${controlX} ${finY}, ${finX} ${finY}`;
    } else {
      const x = this.origen.cx;
      const y = this.origen.cy;
      trayectoria = `M ${x - 16} ${y - 20} C ${x - 58} ${y - 68}, ${x + 58} ${y - 68}, ${x + 16} ${y - 20}`;
    }

    path.setAttribute("id", this.id);
    path.setAttribute("d", trayectoria);
    path.setAttribute("class", `arco-decision arco-${this.tipo.toLowerCase()}${this.esOptimo ? " es-optimo" : ""}`);
    path.setAttribute("data-formula", this.etiquetaFormula);
    path.setAttribute("aria-label", `${this.tipo}: ${this.etiquetaFormula}`);
    return path;
  }
}
