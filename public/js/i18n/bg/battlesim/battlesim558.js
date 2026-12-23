import beetle from './battlesim644.js';

const shared = Object.fromEntries(Object.entries(beetle)
  .map(([key,value]) => [key.replace('battlesim644.', ''), value])
  .filter(([key]) => !['stone','opponent.wingrugur','opponent.butchersword','context.yard','context.market','context.guard'].includes(key)));
const labels = {...shared, ...{
  "title": "Симулатор на битки - Домът на гущера",
  "note": "Всеки боец започва с 10 издръжливост. Противникът запазва точките си, а ти прибавяш ново число всеки рунд. Ротънсуорд има точно 80 точки. В еп. 18 меч и ризница заедно дават 15 точки. В еп. 37 и 83 запазваш останалата издръжливост между противниците.",
  "sword": "Гринлондски меч",
  "mail": "Ризница",
  "dagger": "Кама",
  "scimitar": "Ятаган",
  "coin": "Златна монета",
  "walnut": "Орех",
  "tassel": "Пискюл",
  "blood": "Кръв от Великата змия",
  "deadMan": "Кодова дума Мъртвец",
  "success": "Кодова дума Успех",
  "opponent.rottensword": "Ротънсуорд",
  "nextOpponent": "Следващ противник",
  "nextReady": "Противникът е победен. Продължи със следващия, като запазиш издръжливостта.",
  "nextStarted": "Противник {n} от {total}: твоите точки {player}; противникови точки {opponent} (число {number})."
} };
export default Object.fromEntries(Object.entries(labels).map(([key,value]) => ['battlesim558.' + key,value]));
