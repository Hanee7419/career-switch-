import { useCallback, useEffect, useRef, useState } from 'react';

export type Synced = { start: string; mode: string; done: Record<string, boolean>; updatedAt: number };
export type SyncStatus = 'off' | 'loading' | 'saving' | 'saved' | 'not_configured' | 'offline';

async function hashCode(code: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('career-switch:' + code.trim().toLowerCase()));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Keeps local state and the cloud copy in step. Newest change wins.
export function useCloudSync(
  code: string,
  local: Synced,
  apply: (s: Synced) => void,
): SyncStatus {
  const [status, setStatus] = useState<SyncStatus>(code ? 'loading' : 'off');
  const keyRef = useRef<string>('');
  const ready = useRef(false);
  const localRef = useRef(local);
  localRef.current = local;

  const push = useCallback(async () => {
    if (!keyRef.current) return;
    setStatus('saving');
    try {
      const r = await fetch('/api/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: keyRef.current, data: localRef.current }),
      });
      setStatus(r.status === 503 ? 'not_configured' : r.ok ? 'saved' : 'offline');
    } catch {
      setStatus('offline');
    }
  }, []);

  const pull = useCallback(async () => {
    if (!keyRef.current) return;
    try {
      const r = await fetch(`/api/progress?key=${keyRef.current}`);
      if (r.status === 503) return setStatus('not_configured');
      if (!r.ok) return setStatus('offline');
      const { data } = (await r.json()) as { data: Synced | null };
      if (data && data.updatedAt > localRef.current.updatedAt) {
        apply(data);
        setStatus('saved');
      } else if (!data || data.updatedAt < localRef.current.updatedAt) {
        await push();
      } else setStatus('saved');
    } catch {
      setStatus('offline');
    } finally {
      ready.current = true;
    }
  }, [apply, push]);

  // New or changed code: work out the key, then load.
  useEffect(() => {
    ready.current = false;
    if (!code.trim()) { keyRef.current = ''; setStatus('off'); return; }
    let live = true;
    setStatus('loading');
    hashCode(code).then((k) => { if (live) { keyRef.current = k; pull(); } });
    return () => { live = false; };
  }, [code, pull]);

  // Local change: save after a short pause.
  useEffect(() => {
    if (!ready.current || !keyRef.current) return;
    const t = setTimeout(push, 800);
    return () => clearTimeout(t);
  }, [local.updatedAt, push]);

  // Coming back to the tab: fetch changes made on another device.
  useEffect(() => {
    const onFocus = () => { if (keyRef.current && ready.current) pull(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [pull]);

  return status;
}
