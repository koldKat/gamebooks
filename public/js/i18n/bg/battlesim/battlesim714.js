const copy = {
  title: 'Боен симулатор: Арена', hero: 'Твоят гладиатор',
  strength: 'Сила', agility: 'Ловкост', speed: 'Бързина', martialArts: 'Бойно умение', endurance: 'Издръжливост',
  mainStyle: 'Основен боен стил', knownOne: 'Първи познат стил', knownTwo: 'Втори познат стил', none: 'Няма',
  kyokushin: 'Киокушин', muayThai: 'Муай тай', kickboxing: 'Кикбокс', wingChun: 'Винг Чун Куен',
  savate: 'Сават', taekwondo: 'Таекуондо', aikido: 'Айкидо', judo: 'Джудо', hungGar: 'Хунг Гар',
  pact: 'Имаш споразумение с противника', move: 'Твой ход', tactic: 'Ход на противника',
  attack: 'атака', defend: 'отбрана', feint: 'финт', tacticOption: '{n} · {name}',
  power: 'Мощна атака', reach: 'Атака от разстояние', counter: 'Контраатака',
  block: 'Твърд блок', evade: 'Избягване', slip: 'Подминаване',
  probe: 'Проучващ финт', lure: 'Подвеждащ финт', disguise: 'Привидна отбрана',
  advance: 'Изиграй рунд', reset: 'Нова схватка', history: 'История на схватките',
  opponent: 'Противник', ready: 'Въведи качествата и избери ходовете за рунда.',
  invalid: 'Провери числата и избери различен стил във всяко поле.',
  unspecified: 'Равни сборове ({n}). Книгата не определя изход в този случай.',
  chooseTactic: 'Рундът е равен. При тези сборове книгата не определя следващия ход.',
  totals: 'Рундове: {n} · Победи: {wins} · Загуби: {losses} · Издръжливост: {endurance} · Сила: {strength} · Ловкост: {agility} · Бързина: {speed}',
  round: 'Рунд {n}: {result}', win: 'Победа', loss: 'Загуба', draw: 'Равенство', unscored: 'Не се брои',
};

export default Object.fromEntries(Object.entries(copy).map(([key, value]) => ['battlesim.arena.bg.' + key, value]));
