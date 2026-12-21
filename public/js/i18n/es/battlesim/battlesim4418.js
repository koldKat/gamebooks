export default Object.fromEntries(Object.entries({
  title: 'Cuando vengan a por mí', rules: 'Tira dos dados, resta el negativo al positivo y suma la habilidad, la dificultad, los adjetivos aplicables y los puntos de drama gastados. Resta la penalización por heridas. Un total de cero o más es un éxito.',
  martial_arts: 'Artes marciales', athletics: 'Atletismo', firearms: 'Armas de fuego', streetwise: 'Callejeo',
  wounds: 'Heridas', drama: 'Puntos de drama', spend: 'Drama a gastar (+1 por punto)', encounter: 'Encuentro',
  name: 'Adversario o sección', skill: 'Conocimiento', difficulty: 'Dificultad', applicable: 'Adjetivos aplicables',
  none: 'ninguno', custom: 'Encuentro personalizado', customNote: 'Introduce la dificultad, el conocimiento y el total de bonificaciones de los adjetivos indicados por el libro.',
  customTraitBonus: 'Bonificación de adjetivos', modifiers: 'Adjetivos', strong: 'Fuerte', agile: 'Ágil', deft: 'Diestro', daring: 'Temerario', attractive: 'Guapo', logical: 'Lógico', cool: 'Frío', tenacious: 'Tenaz', violent: 'Violento', educated: 'Culto',
  manualDice: 'Dados manuales', positiveDie: 'Dado positivo', negativeDie: 'Dado negativo', roll: 'Tirar dados', reset: 'Borrar resultado',
  ready: 'Preparado para el chequeo', 'status.win': 'Éxito', 'status.loss': 'Fallo', continue: 'Ve a la sección',
  history: 'Historial de combates', invalid: 'Revisa los valores del chequeo.', add: 'Añadir', remove: 'Quitar',
}).map(([key, value]) => [`battlesim4418.${key}`, value]));
