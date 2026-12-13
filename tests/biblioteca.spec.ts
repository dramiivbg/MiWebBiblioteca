import { test, expect, authToken } from './fixtures';

const USER = process.env['User'];
const PASSWORD = process.env['Password'];

interface ReservationRecord {
  id: number;
  userId: string;
  bookId: number;
  reservationDate: string;
  dueDate: string;
  isReturned: boolean;
}

test('inicia sesión y reserva un libro sin llamar al servidor', async ({ page }) => {
  test.skip(!USER || !PASSWORD, 'Configura User y Password en .env para ejecutar esta prueba.');

  const books = [
    {
      id: 501,
      title: 'El jardín de las historias',
      author: 'Autora de prueba',
      description: 'Un libro preparado para la prueba de reserva.',
      publishedDate: '2024-01-01',
      stock: 3,
      pages: 240,
    },
  ];
  let reservations: ReservationRecord[] = [];
  let reservationReads = 0;
  let reservationWrites = 0;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const pathname = new URL(request.url()).pathname.toLowerCase().replace(/^\/api\/?/, '');

    if (method === 'POST' && pathname === 'auth/login') {
      const credentials = request.postDataJSON() as Record<string, unknown>;
      if (credentials['email'] !== USER || credentials['password'] !== PASSWORD) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Credenciales inválidas.' }),
        });
        return;
      }

      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: authToken({
            sub: 'e2e-reader-501',
            name: 'Lector de prueba',
            role: 'user',
          }),
          accessTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        }),
      });
      return;
    }

    if (method === 'GET' && pathname === 'book') {
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(books) });
      return;
    }

    if (method === 'GET' && pathname === 'reservation') {
      reservationReads++;
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(reservations),
      });
      return;
    }

    if (method === 'POST' && pathname === 'reservation') {
      const payload = request.postDataJSON() as Omit<ReservationRecord, 'id' | 'isReturned'>;
      const created: ReservationRecord = {
        ...payload,
        id: reservationWrites + 1,
        isReturned: false,
      };
      reservationWrites++;
      reservations = [created, ...reservations];
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(created) });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Ruta no simulada en esta prueba.' }),
    });
  });

  await page.goto('/login');
  await page.getByRole('button', { name: /Soy usuario/ }).click();
  await page.getByLabel('Correo electrónico').fill(USER!);
  await page.getByLabel('Contraseña').fill(PASSWORD!);
  await page.getByRole('button', { name: /Iniciar sesión/ }).click();

  await expect(page).toHaveURL(/\/user$/);
  await expect(page.getByRole('heading', { name: 'Encuentra tu próxima historia.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: books[0].title })).toBeVisible();

  await page.getByRole('button', { name: /Reservar libro/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
  await expect(page.getByRole('status')).toContainText(`Reservaste «${books[0].title}»`);

  await page.reload();
  await expect(page.getByRole('heading', { name: books[0].title })).toBeVisible();
  await page.getByRole('button', { name: 'Mis reservas' }).click();

  await expect(page.getByRole('heading', { name: 'Tus lecturas, a mano.' })).toBeVisible();
  const reservationRow = page.getByRole('row').filter({ hasText: books[0].title });
  await expect(reservationRow).toBeVisible();
  await expect(reservationRow).toContainText('En préstamo');
  expect(reservationWrites).toBe(1);
  expect(reservationReads).toBeGreaterThanOrEqual(2);
  expect(reservations).toHaveLength(1);
});
