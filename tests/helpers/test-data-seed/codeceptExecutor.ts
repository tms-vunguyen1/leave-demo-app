import { HttpRequestResult } from './client';
import { HttpMethod } from './types';

/**
 * The headers that say *who* a request is. The seed client sets the ones it wants on every
 * request; any other one must not arrive by inheritance.
 */
const IDENTITY_HEADERS = ['Authorization', 'Cookie'] as const;

/**
 * Methods the executor sends without a request body: REST's `sendGetRequest`/`sendDeleteRequest`
 * have no payload slot. POST/PUT/PATCH always carry a payload here (`{}` when the seed has none),
 * so their inherited `Content-Type` stays truthful — hence this is not `sendsBody()` from the client.
 */
const BODYLESS_METHODS: HttpMethod[] = ['GET', 'DELETE'];

type RestHelperLike = {
  sendGetRequest: (url: string, headers?: object) => Promise<unknown>;
  sendPostRequest: (url: string, payload?: object, headers?: object) => Promise<unknown>;
  sendPutRequest: (url: string, payload?: object, headers?: object) => Promise<unknown>;
  sendPatchRequest: (url: string, payload?: object, headers?: object) => Promise<unknown>;
  sendDeleteRequest: (url: string, headers?: object) => Promise<unknown>;
  /** REST's own config — `defaultHeaders` is the project's baseline, not a step's leftovers. */
  options?: { defaultHeaders?: Record<string, unknown> };
};

/**
 * REST merges its own request headers under the per-request ones
 * (`request.headers = { ...this.headers, ...request.headers }`), and `this.headers` is whatever
 * `I.amBearerAuthenticated()` / `I.haveRequestHeaders()` left there earlier in the same test. So
 * a seed that asks for no identity (`apiAuth.mode: none`) or for a cookie one (`login-cookie`)
 * would otherwise inherit that step's bearer and sign as the wrong user.
 *
 * Setting the key to `undefined` cancels the inherited value: axios drops an undefined header
 * instead of sending it (an empty string would send `Authorization:` with no value).
 *
 * `helpers.REST.defaultHeaders` is left alone: an `Authorization` configured there belongs to the
 * environment (staging behind Basic auth, a gateway key), not to a step, and cancelling it would
 * lock seeding out. A project that configures one that way and then calls
 * `I.amBearerAuthenticated()` mid-test keeps that step's value for that header — the two are
 * indistinguishable once REST has merged them.
 */
function onlySeedIdentity(headers: Record<string, string>, rest: RestHelperLike): Record<string, string | undefined> {
  const sent: Record<string, string | undefined> = { ...headers };
  const fromSeed = new Set(Object.keys(headers).map((key) => key.toLowerCase()));
  const fromConfig = new Set(Object.keys(rest.options?.defaultHeaders ?? {}).map((key) => key.toLowerCase()));

  for (const header of IDENTITY_HEADERS) {
    const key = header.toLowerCase();
    if (!fromSeed.has(key) && !fromConfig.has(key)) {
      sent[header] = undefined;
    }
  }
  return sent;
}

/**
 * REST merges `defaultHeaders` into every request, and a project's baseline normally declares
 * `Content-Type: application/json`. On a bodyless DELETE/GET that header is a lie, and a strict
 * server rejects the request (Fastify: 400 FST_ERR_CTP_EMPTY_JSON_BODY) — so every cleanup
 * would fail. The seed client only sets Content-Type when it actually sends a body; when it did
 * not, cancel whatever REST would have inherited.
 */
function dropContentTypeWhenBodyless(
  sent: Record<string, string | undefined>,
  method: HttpMethod
): Record<string, string | undefined> {
  if (!BODYLESS_METHODS.includes(method)) {
    return sent;
  }
  const declared = Object.keys(sent).some((key) => key.toLowerCase() === 'content-type' && sent[key] !== undefined);
  if (declared) {
    return sent;
  }
  return { ...sent, 'Content-Type': undefined };
}

function normalizeRestResponse(raw: unknown): HttpRequestResult {
  const response = raw as {
    status?: number;
    data?: unknown;
    body?: unknown;
    headers?: Record<string, string | string[]>;
  };

  const status = response.status ?? 200;
  const body = response.data ?? response.body ?? response;
  const headerMap = new Headers();
  const headers = response.headers ?? {};
  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) {
      value.forEach((item) => headerMap.append(key, item));
    } else if (value !== undefined) {
      headerMap.append(key, value);
    }
  }

  return { status, body, headers: headerMap };
}

/**
 * Run seed/cleanup HTTP through the REST helper while a scenario runs, so requests share the
 * suite's endpoint, timeout and request log.
 *
 * Deliberately REST and not APIHelper: the seed identity travels per request in `headers`, and
 * APIHelper adds its own `setToken()` bearer to any request that carries no Authorization of its
 * own. In `apiAuth.mode: none` / `login-cookie` a seed request carries none, so going through
 * APIHelper would have it sign as whichever role an unrelated `@api` step logged in as — the
 * opposite of a per-request identity. APIHelper's token also lives for the whole process, while
 * REST resets its request headers in `_before()`, i.e. per test — and `onlySeedIdentity` below
 * cancels even that one test's worth of inherited identity.
 *
 * Seeding never mutates REST's state either, so an unrelated `@api` step still sends its own.
 */
export function createCodeceptSeedExecutor(rest: RestHelperLike) {
  return async (
    method: HttpMethod,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {}
  ): Promise<HttpRequestResult> => {
    const sent = dropContentTypeWhenBodyless(onlySeedIdentity(headers, rest), method);

    let raw: unknown;
    switch (method) {
      case 'GET':
        raw = await rest.sendGetRequest(path, sent);
        break;
      case 'POST':
        raw = await rest.sendPostRequest(path, (body as object) ?? {}, sent);
        break;
      case 'PUT':
        raw = await rest.sendPutRequest(path, (body as object) ?? {}, sent);
        break;
      case 'PATCH':
        raw = await rest.sendPatchRequest(path, (body as object) ?? {}, sent);
        break;
      case 'DELETE':
        // REST's own sendDeleteRequest(url, headers) — no payload slot, unlike POST/PUT/PATCH.
        raw = await rest.sendDeleteRequest(path, sent);
        break;
      default:
        throw new Error(`Unsupported HTTP method: ${method}`);
    }
    return normalizeRestResponse(raw);
  };
}
