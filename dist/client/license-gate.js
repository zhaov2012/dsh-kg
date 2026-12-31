/**
 * client/license-gate.js — Activation paywall overlay & license status context.
 * Note: real enforcement is server-side (dist/server/license.js). This component
 * only renders the UI and reacts to server rejection responses.
 */
import { React, h } from './ui-kit.js';

export const KgLicenseCtx = React.createContext({ status: null, refresh: () => {} });

let _listeners = new Set();
let _sharedStatus = null;
function notifyStatus(st) {
  _sharedStatus = st;
  for (const fn of _listeners) { try { fn(st); } catch {} }
}

// Intercept fetch once so any backend response with licenseRequired / trialExhausted refreshes the lock overlay
if (typeof window !== 'undefined' && !window.__kgLicenseFetchWrapped) {
  window.__kgLicenseFetchWrapped = true;
  const of = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const r = await of(...args);
    try {
      const url = String((args[0] && args[0].url) || args[0] || '');
      if (url.includes('/api/') && !url.includes('/api/license/')) {
        const ct = r.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const clone = r.clone();
          clone.json().then(j => {
            if (j && (j.licenseRequired || j.code === 'LICENSE_REQUIRED' || j.code === 'TRIAL_EXHAUSTED')) {
              if (_sharedStatus && !_sharedStatus.activated) {
                notifyStatus({ ..._sharedStatus, showLockModal: true, lastBlock: j });
              }
            }
          }).catch(() => {});
        }
      }
    } catch {}
    return r;
  };
}

function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return true; }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    return true;
  } catch { return false; }
}

function goBuy(url) {
  if (!url) return false;
  try {
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    return true;
  } catch { try { window.open(url, '_blank', 'noopener'); return true; } catch { return false; } }
}

export function KgLicenseProvider({ base, wsKey, children }) {
  const [status, setStatus] = React.useState(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [input, setInput] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [err, setErr] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [copiedWx, setCopiedWx] = React.useState(false);
  const baseRef = React.useRef(base);

  React.useEffect(() => { baseRef.current = base; }, [base]);

  const refresh = React.useCallback(async () => {
    const candidates = [baseRef.current, '', window.location.origin + '/dsh-kg', 'http://127.0.0.1:8410', 'http://127.0.0.1:8411'].filter((v, i, a) => a.indexOf(v) === i);
    for (const b of candidates) {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 2500);
        const probeUrl = b ? ((/^https?:/.test(b) ? b : window.location.origin + b) + '/api/license/status') : (window.location.origin + '/api/license/status');
        const r = await window.fetch(probeUrl, { signal: ctl.signal });
        clearTimeout(timer);
        if (!r.ok) continue;
        const j = await r.json();
        if (j && typeof j.activated === 'boolean') {
          baseRef.current = b || '';
          setStatus(prev => ({ ...j, showLockModal: j.activated ? false : (prev ? prev.showLockModal : false) }));
          notifyStatus(j);
          return;
        }
      } catch {}
    }
  }, []);

  React.useEffect(() => { refresh(); const t = setInterval(refresh, 20000); return () => clearInterval(t); }, [refresh]);
  // Auto-open unlock modal once when 20-question trial is exhausted
  const autoShownRef = React.useRef(false);
  React.useEffect(() => {
    if (status && !status.activated && status.trial && status.trial.remaining <= 0 && !autoShownRef.current) {
      autoShownRef.current = true;
      setModalOpen(true);
    }
  }, [status && status.activated, status && status.trial && status.trial.remaining]);

  React.useEffect(() => {
    const fn = (st) => { setStatus(st); if (st && st.showLockModal && !st.activated) setModalOpen(true); };
    _listeners.add(fn);
    return () => { _listeners.delete(fn); };
  }, []);

  const submit = async () => {
    if (!input.trim() || busy) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const apiBase = baseRef.current || window.location.origin + '/dsh-kg';
      const r = await window.fetch(apiBase + '/api/license/activate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: input.trim() }),
      });
      const j = await r.json();
      if (j && j.ok) {
        setMsg(j.message || '解锁成功');
        setInput('');
        setModalOpen(false);
        await refresh();
      } else {
        setErr((j && j.error) || '激活失败');
      }
    } catch {
      setErr('网络异常，请稍后重试');
    } finally { setBusy(false); }
  };

  const ctxVal = React.useMemo(() => ({ status, refresh, openUnlock: () => setModalOpen(true) }), [status, refresh]);
  React.useEffect(() => {
    const onOpen = () => setModalOpen(true);
    window.addEventListener('kg:open-unlock', onOpen);
    window.__kgOpenUnlock = () => setModalOpen(true);
    return () => window.removeEventListener('kg:open-unlock', onOpen);
  }, []);
  const showTrialBanner = status && !status.activated && !modalOpen;

  return h(KgLicenseCtx.Provider, { value: ctxVal },
    children,
    showTrialBanner ? h('div', {
      style: {
        position: 'fixed', right: 16, bottom: 16, zIndex: 9998, maxWidth: 380,
        background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', color: '#fff', borderRadius: 12,
        padding: '10px 14px', boxShadow: '0 8px 24px rgba(79,70,229,.28)', fontSize: 12.5,
        display: 'flex', alignItems: 'center', gap: 10,
      },
    },
      h('span', null, '🔓 试用模式：已体验 ' + (status.trial ? status.trial.used : 0) + '/' + (status.trial ? status.trial.limit : 20) + ' 题（套卷/错题本/计划/题库未解锁）'),
      h('button', {
        onClick: () => setModalOpen(true),
        style: { background: '#fff', color: '#4f46e5', border: 'none', borderRadius: 8, padding: '5px 10px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' },
      }, '¥' + (status.priceYuan || 100) + ' 解锁')
    ) : null,
    modalOpen ? h('div', {
      onClick: (e) => { if (e.target === e.currentTarget) setModalOpen(false); },
      style: {
        position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15,23,42,.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
      },
    },
      h('div', {
        style: {
          width: 520, maxWidth: '96vw', maxHeight: '92vh', overflowY: 'auto', background: '#fff', color: '#0f172a',
          borderRadius: 16, padding: '24px 26px', boxShadow: '0 24px 60px rgba(0,0,0,.3)', fontFamily: 'system-ui, sans-serif',
        },
      },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } },
          h('div', null,
            h('div', { style: { fontSize: 20, fontWeight: 800, color: '#0f172a' } }, '🔐 解锁考公学习完整版'),
            h('div', { style: { fontSize: 13, color: '#64748b', marginTop: 4 } }, '一次性买断 ¥' + ((status && status.priceYuan) || 100) + ' · 永久使用全部功能')
          ),
          true ? h('button', { onClick: () => setModalOpen(false), style: { border: 'none', background: '#f1f5f9', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' } }, '✕') : null
        ),
        h('div', { style: { display: 'flex', gap: 20, marginTop: 16, flexWrap: 'wrap' } },
          h('div', { style: { textAlign: 'center', width: 210, flexShrink: 0 } },
            h('div', { style: { border: '1px solid #e2e8f0', borderRadius: 12, padding: 8, background: '#f8fafc' } },
              h('img', { src: (baseRef.current || '/dsh-kg') + '/api/license/qr', alt: '微信收款码', style: { width: 190, height: 'auto', display: 'block', borderRadius: 6 } })
            ),
            h('div', { style: { fontSize: 12, color: '#64748b', marginTop: 6, lineHeight: 1.5 } }, '微信扫码支付 ¥' + ((status && status.priceYuan) || 100) + '，备注你的微信号方便核对')
          ),
          h('div', { style: { flex: 1, minWidth: 230 } },
            h('div', { style: { background: 'linear-gradient(135deg,#f0fdf4,#ecfdf5)', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 12px', fontSize: 12.5, color: '#166534', lineHeight: 1.7 } },
              h('div', { style: { fontWeight: 800, fontSize: 13.5, color: '#15803d' } }, '微信扫码付款 → 发机器码给卖家 → 粘贴专属解锁码'),
              '① 微信扫码支付 ¥' + ((status && status.priceYuan) || 100) + '，添加卖家微信 ',
              h('b', { style: { color: '#0f172a', fontFamily: 'monospace', fontSize: 13 } }, (status && status.wechatId) || 's130283'),
              h('button', {
                onClick: () => { copyText((status && status.wechatId) || 's130283'); setCopiedWx(true); setTimeout(() => setCopiedWx(false), 1800); },
                style: { marginLeft: 6, border: '1px solid #86efac', background: '#fff', borderRadius: 5, padding: '1px 7px', fontSize: 11.5, color: '#15803d', cursor: 'pointer' },
              }, copiedWx ? '已复制✓' : '复制微信号'),
              h('br'),
              '② 把下方「本机机器码」复制发给卖家，卖家给你生成【本机专属解锁码】（一机一码，离线可用）',
              h('br'),
              '③ 把解锁码粘贴到下方输入框，点「立即解锁」'
            ),
            h('div', { style: { fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 12 } }, '本机机器码（复制后发给卖家微信）'),
            h('div', { style: { display: 'flex', gap: 6, marginTop: 6 } },
              h('input', { readOnly: true, value: (status && status.machineId) || '', style: { flex: 1, fontSize: 11.5, fontFamily: 'monospace', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#f8fafc' } }),
              h('button', {
                onClick: () => { copyText((status && status.machineId) || ''); setCopied(true); setTimeout(() => setCopied(false), 1800); },
                style: { border: '1px solid #cbd5e1', background: '#fff', borderRadius: 6, padding: '6px 9px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' },
              }, copied ? '已复制✓' : '复制')
            ),
            h('div', { style: { fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 12 } }, '粘贴卖家发给你的专属解锁码'),
            h('textarea', {
              value: input, onChange: (e) => setInput(e.target.value), rows: 3,
              placeholder: '粘贴以 KGL1. 开头的本机专属解锁码',
              style: { width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '8px 10px', fontSize: 12, fontFamily: 'monospace', border: '1px solid #94a3b8', borderRadius: 8, outline: 'none', resize: 'vertical' },
            }),
            err ? h('div', { style: { color: '#dc2626', fontSize: 12, marginTop: 6 } }, err) : null,
            msg ? h('div', { style: { color: '#059669', fontSize: 12, marginTop: 6 } }, msg) : null,
            h('button', {
              disabled: busy || !input.trim(), onClick: submit,
              style: { width: '100%', marginTop: 12, border: 'none', borderRadius: 8, padding: '10px 14px', fontWeight: 700, fontSize: 14, cursor: busy ? 'wait' : 'pointer', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', opacity: (busy || !input.trim()) ? 0.6 : 1 },
            }, busy ? '验证中…' : '立即解锁')
          )
        ),
        h('div', { style: { marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', fontSize: 11.5, color: '#94a3b8', lineHeight: 1.6 } },
          (status && status.trial) ? ('未激活可试用刷题（' + status.trial.limit + ' 题额度，已用 ' + status.trial.used + ' 题）。解锁后开放：真题套卷、模考、错题本、学习计划、图谱、题库管理、全部解析与方法论。') : '正在连接激活服务…'
        )
      )
    ) : null
  );
}
