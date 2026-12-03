// Serves the static frontend (via assets), answers live Drive search, and proxies other /api/* to the Flask backend at env.API_ORIGIN.
import { handleDriveSearch } from './driveSearch.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/drive-search') return handleDriveSearch(request, env);
    if (!env.API_ORIGIN) {
      return Response.json({ success: false, error: 'Backend is offline.' }, { status: 503 });
    }
    const target = new URL(url.pathname + url.search, env.API_ORIGIN);
    const upstream = new Request(target, request);
    upstream.headers.delete('host');
    try {
      return await fetch(upstream);
    } catch (e) {
      return Response.json({ success: false, error: 'Backend is unreachable.' }, { status: 502 });
    }
  },
};
