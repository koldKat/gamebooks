export default Object.fromEntries(Object.entries({
  title: 'Ángeles caídos', rules: 'Chequeo de combate: tira dos dados y resta el segundo al primero. Suma la característica, la dificultad y +2 por cada adjetivo aplicable. Puedes gastar un Punto de Acción para sumar +2. Un resultado de cero o más es un éxito.',
  combat: 'Combate', firearms: 'Disparar', actionPoints: 'Puntos de Acción', difficultyLevel: 'Nivel de dificultad',
  useAction: 'Gastar un Punto de Acción (+2)', encounter: 'Encuentro', name: 'Adversario o sección', skill: 'Característica',
  difficulty: 'Dificultad', difficultyMin: 'Dificultad mínima', difficultyMax: 'Dificultad máxima',
  applicable: 'Adjetivos aplicables (+2 cada uno)', none: 'ninguno', custom: 'Encuentro personalizado',
  customNote: 'Marca únicamente los adjetivos que se aplican al chequeo indicado por el libro.', modifiers: 'Adjetivos',
  strong: 'Fuerte', tenacious: 'Tenaz', agile: 'Ágil', impassive: 'Impasible', skilful: 'Hábil', elegant: 'Elegante',
  savage: 'Salvaje', bold: 'Audaz', perceptive: 'Perspicaz', intelligent: 'Inteligente', manualDice: 'Dados manuales',
  positiveDie: 'Dado positivo', negativeDie: 'Dado negativo', roll: 'Tirar dados', reset: 'Borrar resultado',
  ready: 'Preparado para el chequeo', 'status.win': 'Éxito', 'status.loss': 'Fallo', continue: 'Ve a la sección',
  history: 'Historial de combates', invalid: 'Revisa los valores del chequeo.', add: 'Añadir', remove: 'Quitar',
}).map(([key, value]) => [`battlesim4417.${key}`, value]));
