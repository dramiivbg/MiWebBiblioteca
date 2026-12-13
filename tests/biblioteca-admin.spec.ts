import { test, expect, authToken } from './fixtures';

const USER_ADMIN = process.env['UserAdmin'];
const PASSWORD_ADMIN = process.env['PasswordAdmin'];

interface ReservationRecord {
  id: number;
  userId: string;
  bookId: number;
  reservationDate: string;
  dueDate: string;
  isReturned: boolean;
}

test('el administrador confirma una devolución y el estado persiste', async ({ page }) => {
  test.skip(
    !USER_ADMIN || !PASSWORD_ADMIN,
    'Configura UserAdmin y PasswordAdmin en .env para ejecutar esta prueba.',
  );

  const books = [
    {
      id: 802,
      title: 'La biblioteca de medianoche',
      author: 'Matt Haig',
      description: 'Libro usado para comprobar el flujo de devolución del administrador.',
      publishedDate: '2020-08-13',
      stock: 2,
      pages: 336,
    },
  ];
  const users = [
    {
      id: 'reader-802',
      address: '',
      userName: 'lector_prueba',
      email: 'lector@example.test',
      emailConfirmed: true,
      phoneNumber: '',
      role: 0,
      phoneNumberConfirmed: false,
      lockoutEnd: null,
      lockoutEnabled: false,
      accessFailedCount: 0,
      fullName: 'Lector de prueba',
    },
  ];
  let reservations: ReservationRecord[] = [
    {
      id: 1802,
      userId: users[0].id,
      bookId: books[0].id,
      reservationDate: '2026-12-01T10:00:00.000Z',
      dueDate: '2026-12-20T10:00:00.000Z',
      isReturned: false,
    },
  ];
  let reservationReads = 0;
  let returnRequests = 0;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const pathname = new URL(request.url()).pathname.toLowerCase().replace(/^\/api\/?/, '');

    if (method === 'POST' && pathname === 'auth/login') {
      const credentials = request.postDataJSON() as Record<string, unknown>;
      if (credentials['email'] !== USER_ADMIN || credentials['password'] !== PASSWORD_ADMIN) {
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
            sub: 'e2e-admin-802',
            name: 'Administradora de prueba',
            role: 'admin',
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

    if (method === 'GET' && pathname === 'user') {
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(users) });
      return;
    }

    if (method === 'GET' && pathname === 'dashboard/booksreservations') {
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify([]) });
      return;
    }

    const returnMatch = pathname.match(/^reservation\/(\d+)\/return$/);
    if (method === 'PUT' && returnMatch) {
      const reservationId = Number(returnMatch[1]);
      const reservation = reservations.find((item) => item.id === reservationId);
      if (!reservation) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'No se encontró la reserva.' }),
        });
        return;
      }

      const returned = { ...reservation, isReturned: true };
      reservations = reservations.map((item) => (item.id === reservationId ? returned : item));
      returnRequests++;
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(returned) });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Ruta no simulada en esta prueba.' }),
    });
  });

  await page.goto('/login');
  await page.getByRole('button', { name: /Soy administrador/ }).click();
  await page.getByLabel('Correo electrónico').fill(USER_ADMIN!);
  await page.getByLabel('Contraseña').fill(PASSWORD_ADMIN!);
  await page.getByRole('button', { name: /Iniciar sesión/ }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Gestión de reservas' })).toBeVisible();
  const reservationRow = page.getByRole('row').filter({ hasText: books[0].title });
  await expect(reservationRow).toContainText('En préstamo');
  await expect(reservationRow.getByRole('button', { name: 'Confirmar devolución' })).toBeVisible();

  await reservationRow.getByRole('button', { name: 'Confirmar devolución' }).click();
  await expect(reservationRow).toContainText('Devuelto');
  await expect(reservationRow.getByText('Completado')).toBeVisible();
  await expect(reservationRow.getByRole('button', { name: 'Confirmar devolución' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Gestión de reservas' })).toBeVisible();
  const persistedRow = page.getByRole('row').filter({ hasText: books[0].title });
  await expect(persistedRow).toContainText('Devuelto');
  await expect(persistedRow.getByText('Completado')).toBeVisible();
  expect(returnRequests).toBe(1);
  expect(reservationReads).toBeGreaterThanOrEqual(2);
  expect(reservations).toHaveLength(1);
  expect(reservations[0].isReturned).toBe(true);
});
