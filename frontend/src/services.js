export const cats = {
  marriage: 'Marriage',
  birthday: 'Birthday',
  mangala: 'Mangala Snanam',
  engagement: 'Engagement',
  entrance_gate: 'Entrance Gate',
};

const IS_GITHUB_PAGES = import.meta.env.BASE_URL === '/decoration-1/';
export const API_BASE_URL = (
  import.meta.env.VITE_API_URL
  || (IS_GITHUB_PAGES ? 'https://decoration-1-backend.onrender.com' : '')
).replace(/\/+$/, '');

function isGitHubPagesUrl(value) {
  try {
    const hostname = new URL(value).hostname;
    return hostname === 'github.io' || hostname.endsWith('.github.io');
  } catch {
    return false;
  }
}

function isSameOriginUrl(value) {
  if (typeof window === 'undefined') return false;
  try {
    return new URL(value).origin === window.location.origin;
  } catch {
    return false;
  }
}

export const IS_STATIC_PAGES = IS_GITHUB_PAGES
  && (!API_BASE_URL || isGitHubPagesUrl(API_BASE_URL) || isSameOriginUrl(API_BASE_URL));

function apiOrigin() {
  let url;
  try {
    url = new URL(API_BASE_URL);
  } catch {
    throw new Error('VITE_API_URL must be a public HTTPS origin without credentials or a path.');
  }
  const localDevelopment = !IS_GITHUB_PAGES
    && url.protocol === 'http:'
    && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash
      || (url.protocol !== 'https:' && !localDevelopment)) {
    throw new Error('VITE_API_URL must be a public HTTPS origin without credentials or a path.');
  }
  return url.origin;
}

export function apiUrl(path) {
  if (typeof path !== 'string' || !API_BASE_URL || /^[a-z][a-z\d+.-]*:/i.test(path)) return path;
  return new URL(path, `${apiOrigin()}/`).href;
}

export function photoPage(value, { page = 1, limit = 60, category } = {}) {
  if (Array.isArray(value)) {
    const photos = category ? value.filter(photo => photo.category === category) : value;
    const total = photos.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(page, totalPages);
    return {
      photos: photos.slice((currentPage - 1) * limit, currentPage * limit),
      page: currentPage,
      limit,
      total,
      totalPages,
      hasMore: currentPage < totalPages,
    };
  }
  if (!value || !Array.isArray(value.photos)
      || !Number.isSafeInteger(value.page) || value.page < 1
      || !Number.isSafeInteger(value.total) || value.total < 0
      || !Number.isSafeInteger(value.totalPages) || value.totalPages < 1) {
    throw new Error('The photo API returned an unsupported response. Restart the backend and try again.');
  }
  return {
    ...value,
    photos: value.photos.map(photo => ({
      ...photo,
      file: apiUrl(photo.file),
      small: apiUrl(photo.small),
    })),
  };
}

const pendingGets = new Map();

export async function api(url, options) {
  const method = (options?.method || 'GET').toUpperCase();
  if (method === 'GET' && !options?.signal && pendingGets.has(url)) return pendingGets.get(url);
  if (method !== 'GET') pendingGets.clear();

  const request = requestApi(url, options);
  if (method !== 'GET' || options?.signal) return request;
  pendingGets.set(url, request);
  try {
    return await request;
  } finally {
    if (pendingGets.get(url) === request) pendingGets.delete(url);
  }
}

async function requestApi(url, options) {
  if (IS_GITHUB_PAGES && !API_BASE_URL && url.startsWith('/api/')) {
    throw new Error('The backend URL is not configured for GitHub Pages. Set VITE_API_URL to your deployed backend HTTPS origin.');
  }
  const requestUrl = apiUrl(url);
  let response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    response = await fetch(requestUrl, {
      credentials: 'include',
      ...options,
      signal: options?.signal || controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The request timed out. Check the backend and MongoDB connection, then try again.');
    }
    throw new Error('Cannot reach the backend. Start npm start and check the MongoDB connection.');
  } finally {
    clearTimeout(timeout);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : {};

  if (!response.ok) {
    const serverMessage = data.error;
    if (response.status === 503) {
      throw new Error(serverMessage || 'The database is temporarily unavailable. Please try again shortly.');
    }
    if (response.status >= 500 && (!serverMessage || serverMessage.startsWith('Something went wrong'))) {
      throw new Error('The server could not complete this request. Check the server log for the cause.');
    }
    const error = new Error(serverMessage || 'The backend returned an unexpected response.');
    error.status = response.status;
    throw error;
  }

  if (!contentType.includes('application/json')) {
    throw new Error('The backend returned a page instead of API data. Check that the backend is running.');
  }

  return data;
}
