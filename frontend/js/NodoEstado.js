const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export class NodoEstado {
  constructor({
    id,
    etapaT,
    edadX,
    cx = 0,
    cy = 0,
    costoMinimoF = null,
    decisionOptima = null,
    esParteRutaOptima = false,
  }) {
    if (typeof id !== "string" || id.length === 0) {
      throw new TypeError("id debe ser un texto no vacío.");
    }
    if (!Number.isInteger(etapaT) || etapaT < 1) {
      throw new TypeError("etapaT debe ser un entero positivo.");
    }
    if (!Number.isInteger(edadX) || edadX < 0) {
      throw new TypeError("edadX debe ser un entero no negativo.");
    }

    this.id = id;
    this.etapaT = etapaT;
    this.edadX = edadX;
    this.cx = cx;
    this.cy = cy;
    this.costoMinimoF = costoMinimoF;
    this.decisionOptima = decisionOptima;
    this.esParteRutaOptima = esParteRutaOptima;
  }

  actualizarValorF(valor, decision) {
    if (typeof valor !== "number" || !Number.isFinite(valor)) {
      throw new TypeError("El valor de f debe ser un número finito.");
    }
    if (!["CONSERVAR", "REEMPLAZAR", "LIQUIDAR"].includes(decision)) {
      throw new TypeError("La decisión óptima no es válida.");
    }

    this.costoMinimoF = valor;
    this.decisionOptima = decision;
  }

  toSVGElement() {
    if (typeof document === "undefined") {
      throw new Error("toSVGElement requiere un entorno con DOM.");
    }

    const grupo = document.createElementNS(SVG_NAMESPACE, "g");
    grupo.setAttribute("id", this.id);
    grupo.setAttribute("class", `nodo-estado${this.esParteRutaOptima ? " es-optimo" : ""}`);
    grupo.setAttribute("role", "img");
    grupo.setAttribute(
      "aria-label",
      `Etapa ${this.etapaT}, edad ${this.edadX}, costo mínimo ${this.costoMinimoF ?? "pendiente"}`,
    );

    const circulo = document.createElementNS(SVG_NAMESPACE, "circle");
    circulo.setAttribute("cx", String(this.cx));
    circulo.setAttribute("cy", String(this.cy));
    circulo.setAttribute("r", "26");
    grupo.appendChild(circulo);

    const etiqueta = document.createElementNS(SVG_NAMESPACE, "text");
    etiqueta.setAttribute("x", String(this.cx));
    etiqueta.setAttribute("y", String(this.cy - 4));
    etiqueta.setAttribute("text-anchor", "middle");
    etiqueta.textContent = `t${this.etapaT}, x${this.edadX}`;
    grupo.appendChild(etiqueta);

    const valor = document.createElementNS(SVG_NAMESPACE, "text");
    valor.setAttribute("x", String(this.cx));
    valor.setAttribute("y", String(this.cy + 13));
    valor.setAttribute("text-anchor", "middle");
    valor.textContent = this.costoMinimoF === null ? "f = —" : `f = ${this.costoMinimoF}`;
    grupo.appendChild(valor);

    return grupo;
  }
}
