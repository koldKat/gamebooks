import shared from "./battlesim4422.js";

const labels = Object.fromEntries(Object.entries(shared).map(([key, value]) => [key.split(".").slice(1).join("."), value]));
Object.assign(labels, {
  title: "Asesina",
  rules: "Resuelve los chequeos de combate de Vlada. Lanza dos dados, resta el segundo al primero y suma los modificadores correspondientes. Puedes gastar un punto de acción para sumar +2. Las heridas se acumulan hasta 6.",
  deft: "Diestra", daring: "Temeraria", attractive: "Guapa", logical: "Lógica", cool: "Fría", violent: "Violenta", educated: "Culta",
  rawResult: "Tirada sin modificar (determina el destino)", player: "Vlada", "grip.player": "Vlada sujeta al rival", "grip.enemy": "El rival sujeta a Vlada"
});
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => [`battlesim4423.${key}`, value]));
