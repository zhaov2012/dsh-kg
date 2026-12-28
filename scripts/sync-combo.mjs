import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const comboPath = path.join(root, 'dist/client/client.js');
let combo = fs.readFileSync(comboPath, 'utf8');
const NL = String.fromCharCode(10);
const ORDER = [
  "client/ui-kit",
  "client/question/question-lightbox",
  "client/question/question-kit",
  "client/views/study-view",
  "client/views/huasheng13-md",
  "client/views/huasheng13-view",
  "client/views/papers-view",
  "shared/kernel",
  "client/graph/graph-analytics",
  "client/graph/graph-physics",
  "client/graph/graph-transition",
  "client/graph/graph-canvas",
  "client/graph/graph-engine",
  "client/graph/graph-subgraph",
  "client/graph/graph-lookup",
  "client/views/graph-view",
  "client/views/obs-view",
  "client/views/repos-view",
  "client/views/pool-view",
  "client/hooks/useApiData",
  "client/hooks/useApiMany",
  "client/hooks/index",
  "client/views/plan-view",
  "client/view-registry"
];
function stripModule(src, keepReact) {
  let body = src.replace(/^[ \t]*import\s[^\n]*\n/gm, '');
  if (!keepReact) body = body.replace(/^[ \t]*(?:const|let|var)\s+React\s*=\s*require\(['\"]react['\"]\)[; \t]*\r?\n/gm, '').replace(/^[ \t]*(?:const|let|var)\s+h\s*=\s*React\.createElement[; \t]*\r?\n/gm, '');
  const names = [];
  for (const m of body.matchAll(/^[ \t]*export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) names.push(m[1]);
  for (const m of body.matchAll(/^[ \t]*export\s+\{([^}]*)\}/gm)) for (const n of m[1].split(',').map(s => s.trim()).filter(Boolean)) names.push(n);
  body = body.replace(/^[ \t]*export (?=(?:async\s+)?(?:function|class|const|let|var)\s+[A-Za-z_$][\w$]*)/gm, '').replace(/^[ \t]*export\s+\{[^}]*\};?[ \t]*(\r?\n)?/gm, '');
  if (/^[ \t]*export\s/m.test(body)) throw new Error('unstripped export');
  return { body, names };
}
const targets = process.argv.slice(2);
let changed = 0;
for (const id of ORDER) {
  if (targets.length && !targets.includes(id) && !targets.includes(id.replace(/^client\//, ''))) continue;
  const file = id.startsWith('client/') ? path.join(root, 'dist', id + '.js') : path.join(root, 'dist', id + '.js');
  const { body, names } = stripModule(fs.readFileSync(file, 'utf8'), id === 'client/ui-kit');
  const marker = '    /* ════════════ 模块 ' + id + '（拓扑序依赖在前） ════════════ */';
  const start = combo.indexOf(marker);
  if (start < 0) throw new Error('marker not found: ' + id);
  const nextOrder = ORDER[ORDER.indexOf(id) + 1];
  const limit = nextOrder ? combo.indexOf('    /* ════════════ 模块 ' + nextOrder + '（', start) : combo.indexOf('模块 client/client（entry', start);
  const regTag = "__kgM('" + id + "', {";
  const regIdx = combo.indexOf(regTag, start);
  if (regIdx < 0 || (limit > 0 && regIdx > limit)) throw new Error('reg not inside section: ' + id);
  const lineEnd = combo.indexOf(NL, regIdx);
  const regEnd = (lineEnd < 0 ? combo.length : lineEnd);
  const cleanBody = body.replace(/^\s+/, '').replace(/\s+$/, NL);
  const newSeg = cleanBody + "    __kgM('" + id + "', { " + names.join(', ') + ' })';
  const afterMarkerLine = combo.indexOf(NL, start) + 1;
  combo = combo.slice(0, afterMarkerLine) + newSeg + combo.slice(regEnd);
  changed++;
  console.log('synced ' + id + ' (' + names.length + ')');
}
fs.writeFileSync(comboPath, combo, 'utf8');
console.log('combo written bytes=' + Buffer.byteLength(combo) + ' changed=' + changed);