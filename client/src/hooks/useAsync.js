import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../api/client';

/**
 * Runs an async function whenever `deps` change and tracks loading / error / data.
 * Ignores results from stale calls (e.g. fast typing in a search box).
 */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, meta: null, loading: true, error: null });
  const callId = useRef(0);

  const run = useCallback(() => {
    const id = ++callId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    return Promise.resolve()
      .then(fn)
      .then((result) => {
        if (id !== callId.current) return;
        const isEnvelope = result && typeof result === 'object' && 'items' in result && 'meta' in result;
        setState({
          data: isEnvelope ? result.items : result,
          meta: isEnvelope ? result.meta : null,
          loading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (id !== callId.current) return;
        setState((s) => ({ ...s, loading: false, error: getErrorMessage(err) }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  return { ...state, reload: run, setData: (data) => setState((s) => ({ ...s, data })) };
}
