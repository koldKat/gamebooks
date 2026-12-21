import shared from "./battlesim1415.js";

const labels = Object.fromEntries(Object.entries(shared).map(([key, value]) => [key.split(".").slice(1).join("."), value]));
Object.assign(labels, {
  title: "Небето над Банкок",
  rules: "Направи бойната проверка на Делгадо. Извади втория зар от първия и прибави показателя, трудността, нивото на трудност и модификаторите. Можеш да изразходваш точка за действие за още +2. Следвай резултата, посочен в епизода.",
  athletics: "Атлетика", stealth: "Скритост", knife: "Нож", rope: "Въже", lockpick: "Шперц", shotgun: "Пушка", submachineGun: "Автомат",
  agile: "Ловък", impassive: "Невъзмутим", elegant: "Елегантен", skill: "Показател", applicable: "Приложими модификатори (+2 за всеки)", modifiers: "Определения и екипировка",
  customNote: "Отбележи само модификаторите, приложими към посочената в книгата проверка.",
  positiveRequired: "В този епизод нулевият резултат означава провал.", reversedBranch: "В оригиналния епизод посоките при успех и провал са разменени.",
  "status.win": "Победа / успех", "status.loss": "Загуба / провал"
});
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => [`battlesim4431.${key}`, value]));
