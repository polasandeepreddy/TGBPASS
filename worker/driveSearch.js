// Live Google Drive full-text search (finds numbers written inside PDFs).
// Returns only the names of application folders; the browser shows just those already in the public index.
// No file ids, file names or contents leave this endpoint.
// Secrets: GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN (read-only scope).

// A full file/permit number such as 1/C1/00000/2021. Anything else is rejected,
// so the endpoint cannot be used to probe document text freely.
export const REFERENCE = /^(?=.*\d{4,})[A-Za-z0-9-]{1,12}(\/[A-Za-z0-9-]{1,12}){2,5}$/;
// Application folders are the number with "/" written as "_".
export const APPLICATION_FOLDER = /^[A-Za-z0-9-]{1,12}(_[A-Za-z0-9-]{1,12}){2,5}$/;
const MAX_FOLDERS = 40; // stays under the Worker subrequest limit
const API = 'https://www.googleapis.com/drive/v3/files';

let cachedToken = { value: '', expires: 0 };

async function accessToken(env) {
  if (cachedToken.value && Date.now() < cachedToken.expires) return cachedToken.value;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env.GDRIVE_CLIENT_ID,
      client_secret: env.GDRIVE_CLIENT_SECRET,
      refresh_token: env.GDRIVE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const json = await res.json();
  cachedToken = { value: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1000 };
  return cachedToken.value;
}

async function driveGet(url, token) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`drive ${res.status}`);
  return res.json();
}

export async function findFolders(reference, token) {
  const params = new URLSearchParams({
    q: `fullText contains '"${reference}"' and mimeType='application/pdf' and trashed=false`,
    pageSize: '100',
    fields: 'files(parents)',
    corpora: 'allDrives',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const { files = [] } = await driveGet(`${API}?${params}`, token);
  const parents = [...new Set(files.flatMap((f) => f.parents || []))].slice(0, MAX_FOLDERS);
  const names = await Promise.all(parents.map(async (id) => {
    const folder = await driveGet(`${API}/${encodeURIComponent(id)}?fields=name&supportsAllDrives=true`, token)
      .catch(() => ({}));
    return folder.name || '';
  }));
  return [...new Set(names.filter((n) => APPLICATION_FOLDER.test(n)))];
}

export async function handleDriveSearch(request, env) {
  const reference = (new URL(request.url).searchParams.get('q') || '').trim();
  if (request.method !== 'GET' || !REFERENCE.test(reference)) {
    return Response.json({ success: false, error: 'Enter a full file or permit number.' }, { status: 400 });
  }
  if (!env.GDRIVE_CLIENT_ID || !env.GDRIVE_CLIENT_SECRET || !env.GDRIVE_REFRESH_TOKEN) {
    return Response.json({ success: false, error: 'Live search is not configured.' }, { status: 503 });
  }
  try {
    const data = await findFolders(reference, await accessToken(env));
    return Response.json({ success: true, data }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch (e) {
    console.error('drive search failed:', e.message);
    return Response.json({ success: false, error: 'Live search is unavailable.' }, { status: 502 });
  }
}
