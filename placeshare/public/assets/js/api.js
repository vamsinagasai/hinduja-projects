let csrfToken = '';

export class ApiError extends Error {
  constructor(status, { code, message, fields = {} }) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function send(method, path, data) {
  let response;
  let body;
  try {
    response = await fetch(`api${path}`, {
      method,
      headers: {
        ...(method !== 'GET' && { 'X-CSRF-Token': csrfToken }),
        ...(data && { 'Content-Type': 'application/json' }),
      },
      body: data && JSON.stringify(data),
    });
    body = await response.json();
  } catch {
    throw new ApiError(0, { code: 'offline', message: 'We could not reach PlaceShare. Check your connection and try again.' });
  }
  if (!response.ok) throw new ApiError(response.status, body.error);
  if (body.csrf) csrfToken = body.csrf;
  return body;
}

export async function request(method, path, data) {
  try {
    return await send(method, path, data);
  } catch (error) {
    if (error.code !== 'csrf') throw error;
    // The session ended while the page was open. Get a new token and try once more.
    await send('GET', '/session');
    return send(method, path, data);
  }
}
