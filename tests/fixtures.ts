import { expect, test as base, type Page, type Route } from '@playwright/test';

const APP_API_BASE = 'http://localhost:5000/api';
const ENV_API_BASE = (process.env['API_BASE'] ?? '').replace(/\/+$/, '');

export const API_BASE = ENV_API_BASE || APP_API_BASE;

const API_BASES = Array.from(new Set([APP_API_BASE, API_BASE]));

export const apiUrl = (path: string): string =>
  `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;

export interface MockResponse {
  status?: number;
  body?: unknown;
}

export function authToken(claims: Record<string, unknown> = {}): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const issuedAt = Math.floor(Date.now() / 1000);
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    sub: 'e2e-user',
    name: 'Usuario de pruebas',
    role: 'user',
    iat: issuedAt,
    exp: issuedAt + 60 * 60,
    ...claims,
  })}.`;
}

function defaultResponse(route: Route): MockResponse {
  const request = route.request();
  const method = request.method().toUpperCase();
  const pathname = new URL(request.url()).pathname.toLowerCase();
  const apiPath = pathname.replace(/^\/api(?=\/|$)/, '');

  switch (`${method} ${apiPath}`) {
    case 'post /auth/login':
      return {
        body: {
          accessToken: authToken(),
          accessTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
      };
    case 'post /auth/forgot-password':
      return {
        body: {
          message: 'Si el correo existe, recibirás un enlace para restablecer tu contraseña.',
        },
      };
    case 'get /book':
    case 'get /reservation':
    case 'get /user':
    case 'get /dashboard/booksreservations':
      return { body: [] };
    default:
      return { body: {} };
  }
}

export async function installApiMocks(page: Page): Promise<void> {
  for (const base of API_BASES) {
    await page.route(`${base}/**`, (route) => {
      const { status = 200, body = {} } = defaultResponse(route);
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    });
  }
}

type Fixtures = { apiMocks: void };

export const test = base.extend<Fixtures>({
  apiMocks: [
    async ({ page }, use) => {
      await installApiMocks(page);
      await use();
    },
    { auto: true },
  ],
});

export { expect };
