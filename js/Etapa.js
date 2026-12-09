export class Etapa {
  constructor(numeroT, etiqueta = `Etapa ${numeroT}`, coordX = 0) {
    if (!Number.isInteger(numeroT) || numeroT < 1) {
      throw new TypeError("numeroT debe ser un entero positivo.");
    }

    this.numeroT = numeroT;
    this.etiqueta = etiqueta;
    this.nodos = [];
    this.coordX = coordX;
  }

  agregarNodo(nodo) {
    if (!nodo || !Number.isInteger(nodo.edadX)) {
      throw new TypeError("Se debe agregar un NodoEstado válido.");
    }
    if (nodo.etapaT !== this.numeroT) {
      throw new RangeError("El nodo debe pertenecer a esta etapa.");
    }
    if (this.obtenerNodoPorEdad(nodo.edadX)) {
      throw new RangeError(`Ya existe un nodo para la edad ${nodo.edadX} en t=${this.numeroT}.`);
    }

    this.nodos.push(nodo);
    return nodo;
  }

  obtenerNodoPorEdad(x) {
    return this.nodos.find((nodo) => nodo.edadX === x) ?? null;
  }
}
