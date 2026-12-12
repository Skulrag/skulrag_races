// NUI bridge. In a regular browser (npm run dev) every call is answered by the mock backend.

export const isBrowser = typeof window !== 'undefined' && !window.invokeNative;

export class RpcError extends Error {
  constructor(code) {
    super(code);
    this.code = code || 'internal';
  }
}

const resourceName = () => (window.GetParentResourceName ? window.GetParentResourceName() : 'skulrag_races');

let mockModule = null;
async function mock() {
  if (!mockModule) mockModule = await import('./mock.js');
  return mockModule;
}

export async function fetchNui(event, data = {}) {
  if (isBrowser) return (await mock()).handleNui(event, data);
  const res = await fetch(`https://${resourceName()}/${event}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(data),
  });
  return res.json();
}

/** Calls a server action. Resolves with its data, rejects with an RpcError carrying the error code. */
export async function rpc(name, data = {}) {
  let result;
  try {
    result = await fetchNui('rpc', { name, data });
  } catch {
    result = null;
  }
  if (result && result.ok) return result.data;
  throw new RpcError(result && result.error);
}
