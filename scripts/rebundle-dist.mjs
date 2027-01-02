import fs from 'node:fs';
import path from 'node:path';
const root = 'C:/Users/abner.zhao/dsh-kg/repo';
const clientDir = root + '/dist/client';
const comboPath = clientDir + '/client.js';
let combo = fs.readFileSync(comboPath, 'utf8');
const modules = [
  { id: 'client/ui-kit', file: 'ui-kit.js' },
  { id: 'client/view-registry', file: 'view-registry.js' },
  { id: 'client/question/question-kit', file: 'question/question-kit.js' },
  { id: 'client/views/study-view', file: 'views/study-view.js' },
  { id: 'client/views/plan-view', file: 'views/plan-view.js' },
  { id: 'client/views/pool-view', file: 'views/pool-view.js' },
  { id: 'client/views/papers-view', file: 'views/papers-view.js' },
];
function stripModule(src) {
  // remove import lines for relative modules (bundler drops them at module top; all imports in these files are relative)
  let body = src.replace(/^[ \t]*import \{[^}]*\} from '[^']+';?[ \t]*\r?\n?/gm, '');
  // collect export names and strip export keyword
  const names = [];
  for (const m of body.matchAll(/^[ \t]*export\s+(?:(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)|\{([^}]*)\})/gm)) {
    if (m[1]) names.push(m[1]);
    else for (const n of m[2].split(',').map(s => s.trim()).filter(Boolean)) names.push(n);
  }
  body = body.replace(/^[ \t]*export (?=(?:async\s+)?(?:function|class|const|let|var)\s+[A-Za-z_$][\w$]*)/gm, '');
  body = body.replace(/^[ \t]*export \{[^}]*\};?[ \t]*\r?\n?/gm, '');
  return { body, names };
}
for (const mod of modules) {
  const src = fs.readFileSync(path.join(clientDir, mod.file), 'utf8');
  const { body, names } = stripModule(src);
  const marker = '    /* ════════════ 模块 ' + mod.id + '（拓扑序依赖在前） ════════════ */';
  const start = combo.indexOf(marker);
  if (start < 0) throw new Error('marker not found: ' + mod.id);
  const M = '__kgM(\'' + mod.id + '\', {';
  const mStart = combo.indexOf(M, start);
  if (mStart < 0) throw new Error('__kgM not found: ' + mod.id);
  const mEndIdx = combo.indexOf('})', mStart);
  const oldReg = combo.slice(mStart, mEndIdx + 2);
  const regNames = [...oldReg.matchAll(/[A-Za-z_$][\w$]*/g)].map(x => x[0]);
  // trust new names from source
  const newBody = '\n' + body.replace(/^\n+/, '').replace(/\s+$/, '\n') + '\n    __kgM(\'' + mod.id + '\', { ' + names.join(', ') + ' })';
  const afterMarker = combo.indexOf('\n', start) + 1;
  combo = combo.slice(0, afterMarker) + newBody + combo.slice(mEndIdx + 2);
  console.log('replaced', mod.id, 'exports', names.length, 'body chars', newBody.length);
}
combo = combo.replace("function __kgM(id, ex) { __kg_reg[id] = ex }", "function __kgM(id, ex) { __kg_reg[id] = ex; if (typeof window !== 'undefined') { window.__KGX = window.__KGX || {}; window.__KGX[id] = ex; } }");
fs.writeFileSync(comboPath, combo, 'utf8');
console.log('combo written', combo.length);