// Reconstruct declarations for existing isolated VM rule tests after extraction.
import { readFileSync as read } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
export * from 'node:fs';

let parser;
export function simulatorFunctions(source, selected, excluded=[]) {
  if(!parser){const context={exports:{},module:{}};vm.runInNewContext(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],context);parser=context.exports;}
  return parser.parse(source,{ecmaVersion:'latest',sourceType:'module'}).body
    .map(node=>node.declaration||node).filter(node=>node.type==='FunctionDeclaration'&&
      (!selected||selected.includes(node.id.name))&&!excluded.includes(node.id.name))
    .map(node=>source.slice(node.start,node.end)).join('\n');
}

export function readFileSync(file, options) {
  const filename=file instanceof URL?fileURLToPath(file):String(file);
  const bytes=read(file,options);
  if(!/[/\\]battlesim\d+\.js$/.test(filename))return bytes;
  const entry=String(bytes),match=entry.match(
    /^(?:export (?:\*|\{[^\n]*\})|import \* as legacy) from '\.\/books\/(\d+)\/panel\.js'/m
  );
  if(!match)return bytes;
  const directory=path.join(path.dirname(filename),'books',match[1]);
  let panel=read(path.join(directory,'panel.js'),'utf8');
  if (match[1] === '753' || match[1] === '4740') {
    const engine = path.join(directory, '../../engines/tetiva');
    const factory = key => read(path.join(engine,key+'.js'),'utf8').replace(/^export /gm,'');
    const data=factory('catalogue').replace(/^import .*;$/gm,'');
    const resolver=factory('panel').replace(/^import .*;$/gm,'');
    const vmPanel=resolver.slice(resolver.indexOf('  const SVG_SKULL'),resolver.indexOf('  return { init: initPanel'));
    const bootstrap='const id='+match[1]+', stateKey="sim"+id, i18nPrefix="battlesim"+id, dom=suffix=>stateKey+"-"+suffix;\n'+
      'const {loadRoster,resolve:tetivaEncounter}=createEncounterData(id);\n';
    const rules = name => factory(name).split('// BEGIN EXTRACTED RULES\n')[1].split('// END EXTRACTED RULES')[0]
      .replace(/^  const \{ [^\n]+ \} = getContext\(\);\n/gm,'');
    const result=[data,bootstrap,rules('state'),rules('combat'),vmPanel].join('\n');
    return options?result:Buffer.from(result);
  }
  const modules=[...panel.matchAll(/import \{ [^\n]+ \} from '\.\/(state|combat|effects)\.js';\n/g)].map(m=>m[1]);
  panel=panel.replace(/^import \{ [^\n]+ \} from '\.\/(?:definition|state|combat|effects)\.js';\n/gm,'')
    .replace(/\/\/ BEGIN SIMULATOR WIRING[\s\S]*?\/\/ END SIMULATOR WIRING\n/,'')
    .replace(/\nexport \{ [^\n]+ as init, [^\n]+ as render, [^\n]+ as setVisible \};\n$/,'');
  if (match[1] === '829') {
    panel = "const stateKey = 'sim829';\n" +
      panel.slice(panel.indexOf('  const SVG_SKULL'), panel.indexOf('  return { init: initBattleSim'));
  }
  if (match[1] === '696') {
    panel = "const stateKey = 'sim696';\n" +
      panel.slice(panel.indexOf('const SVG_SKULL'), panel.indexOf('return { init: initSim696'));
  }
  if (match[1] === '267') {
    panel = "const stateKey = 'sim267';\nconst readRules = () => ({ENCOUNTER_RULES});\n" +
      panel.slice(panel.indexOf('  const SVG_SKULL'), panel.indexOf('  return { init: initSim267'));
  }
  if (match[1] === '286') {
    panel = "const stateKey = 'sim286', locale = 'bg-BG', enemyFallback = 'противникът', book = { id: 286 };\n" +
      panel.slice(panel.indexOf('  const SVG_SKULL'), panel.indexOf('  return { init: initSim286'));
  }
  if (match[1] === '399') {
    panel = "const stateKey = 'sim399', elementId = id => id, getById = id => document.getElementById(id);\n" +
      panel.slice(panel.indexOf('const SVG_SKULL'), panel.indexOf('  return { init: initSim399'));
  }
  if (match[1] === '412') {
    panel = "const stateKey = 'sim412', elementId = id => id, getById = id => document.getElementById(id);\nconst language = 'bg', readRoster = () => ({ ROSTER, COMPANION_RULES });\n" +
      panel.slice(panel.indexOf('const SVG_SKULL'), panel.indexOf('  return { init: initSim412'));
  }
  if (match[1] === '414') {
    panel = "const stateKey = 'sim414';\n" +
      panel.slice(panel.indexOf('  const SVG_SKULL'), panel.indexOf('  return { init: initSim414'));
  }
  if (match[1] === '534') {
    const body = panel.slice(panel.indexOf('  const tk ='), panel.indexOf('  return { init: initSim534'));
    panel = "const bookId = 534, edition = { i18nPrefix: 'battlesim534' };\nlet customSetup;\n" +
      "const catalog = { get encounters() { return FIRE_WOLF_ENCOUNTERS; } };\n" + body;
  }
  if (match[1] === '535') {
    const body = panel.slice(panel.indexOf('  const tk='), panel.indexOf('  return { init: initSim535'));
    panel = "const bookId = 535, edition = { i18nPrefix: 'battlesim535' }, catalog = originalCryptsCatalog;\n" +
      "const enemyLabel = name => catalog.enemyLabel(name);\nlet customSetup;\n" + body;
  }
  const definition=read(path.join(directory,'definition.js'),'utf8');
  const constants=(match[1] === '829' ? 'const definition = { id: 829 };\n' : '')+definition.slice(definition.indexOf('\n});')+5).replace(/^export /gm,'');
  const functions=modules.map(name=>read(path.join(directory,name+'.js'),'utf8')
    .split('// BEGIN EXTRACTED RULES\n')[1].split('// END EXTRACTED RULES')[0]
    .replace(/^  const \{ [^\n]+ \} = getContext\(\);(?: \/\/ Simulator dependencies\.)?\n/gm,'')).join('\n');
  const result=constants+'\n'+functions+'\n'+panel;
  return options?result:Buffer.from(result);
}
