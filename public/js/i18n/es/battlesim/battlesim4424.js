import shared from "./battlesim4417.js";

const labels = Object.fromEntries(Object.entries(shared).map(([key, value]) => [key.split(".").slice(1).join("."), value]));
Object.assign(labels, {
  title: "El cielo sobre Bangkok",
  rules: "Resuelve los chequeos de combate de Delgado. Resta el segundo dado al primero, suma la característica, la dificultad, el nivel de dificultad y los modificadores. Puedes gastar un punto de acción para sumar +2. Sigue el desenlace indicado por la sección.",
  athletics: "Atletismo", stealth: "Sigilo", knife: "Cuchillo", rope: "Cuerda", lockpick: "Ganzúa", shotgun: "Escopeta", submachineGun: "Subfusil",
  applicable: "Modificadores aplicables (+2 cada uno)", modifiers: "Adjetivos y equipo", customNote: "Marca únicamente los modificadores que se aplican al chequeo indicado por el libro.",
  positiveRequired: "En esta sección el cero conduce al fallo.", reversedBranch: "Este encuentro invierte los destinos del chequeo en el original.",
  "status.win": "Victoria / éxito", "status.loss": "Derrota / fallo"
});
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => [`battlesim4424.${key}`, value]));
