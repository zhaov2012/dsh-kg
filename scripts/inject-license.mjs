#!/usr/bin/env node
/**
 * scripts/inject-license.mjs — Idempotently injects client/license-gate.js into the
 * combo factory scope and wraps KaogongMainBounded / KaogongTabBounded with KgLicenseProvider.
 * Run AFTER scripts/bundle-client.mjs or scripts/rebundle-dist.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const comboPath = path.join(root, 'dist/client/client.js');
let combo = fs.readFileSync(comboPath, 'utf8');

const anchor = 'function KaogongMainBounded(props)';
if (combo.indexOf(anchor) < 0) { console.error('KaogongMainBounded anchor missing'); process.exit(1); }

// Remove previously injected block if re-running
const S_MARK = '    // === KG_LICENSE_GATE_BEGIN ===';
const E_MARK = '    // === KG_LICENSE_GATE_END ===';
const sIdx = combo.indexOf(S_MARK);
if (sIdx >= 0) {
  const eIdx = combo.indexOf(E_MARK, sIdx);
  if (eIdx >= 0) combo = combo.slice(0, sIdx) + combo.slice(eIdx + E_MARK.length + 1);
}
// Restore unwrapped bounded fns before re-wrapping
combo = combo.replace(/function KaogongMainBounded\(props\) \{ return h\(KgLicenseProvider, \{ base: [^\n]*\); \}/g, 'function KaogongMainBounded(props) { return h(KaogongErrorBoundary, null, h(KaogongMainPanel, props)); }');
combo = combo.replace(/function KaogongTabBounded\(props\) \{ return h\(KgLicenseProvider, \{ base: [^\n]*\); \}/g, 'function KaogongTabBounded(props) { return h(KaogongErrorBoundary, null, h(KaogongTabBody, props)); }');

let src = fs.readFileSync(path.join(root, 'dist/client/license-gate.js'), 'utf8');
// strip import lines and export keywords (React & h already defined in factory scope)
src = src.replace(/^[ \t]*import \{[^}]*\} from '[^']+';?[ \t]*\r?\n?/gm, '');
src = src.replace(/export\s+(function|const|let)\s+/g, '$1 ');
// indent inside factory (4 spaces base; keep readability)
const block = S_MARK + '\n' + src.split('\n').map(l => l ? '    ' + l : '').join('\n') + '\n' + E_MARK + '\n';
const pos = combo.indexOf(anchor);
combo = combo.slice(0, pos) + block + combo.slice(pos);

// Wrap bounded components (base falls back to '/dsh-kg' or '/dsh-kg' constant from MOUNT_PATH)
combo = combo.replace(
  'function KaogongMainBounded(props) { return h(KaogongErrorBoundary, null, h(KaogongMainPanel, props)); }',
  "function KaogongMainBounded(props) { return h(KgLicenseProvider, { base: (typeof MOUNT_PATH !== 'undefined' ? MOUNT_PATH : '/dsh-kg') }, h(KaogongErrorBoundary, null, h(KaogongMainPanel, props))); }"
);
combo = combo.replace(
  'function KaogongTabBounded(props) { return h(KaogongErrorBoundary, null, h(KaogongTabBody, props)); }',
  "function KaogongTabBounded(props) { return h(KgLicenseProvider, { base: (typeof MOUNT_PATH !== 'undefined' ? MOUNT_PATH : '/dsh-kg') }, h(KaogongErrorBoundary, null, h(KaogongTabBody, props))); }"
);
if (!combo.includes('h(KgLicenseProvider,')) { console.error('Failed to wrap bounded components'); process.exit(1); }
fs.writeFileSync(comboPath, combo);
console.log('inject-license: OK, client.js =', combo.length, 'bytes');
