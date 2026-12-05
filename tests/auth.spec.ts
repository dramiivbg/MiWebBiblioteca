import { test, expect, apiUrl } from './fixtures';

// Ajusta la ruta a donde vive este componente en tu app
const AUTH_URL = '/login';
const USER = process.env['User'] ?? 'reader@example.com';
const PASSWORD = process.env['Password'] ?? 'secreto123';

test.describe('Pantalla de acceso', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(AUTH_URL);
  });

  test.describe('selección de perfil', () => {
    test('muestra las dos opciones de perfil', async ({ page }) => {
      await expect(page.getByRole('heading', { name: '¿Cómo quieres entrar?' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Soy usuario/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /Soy administrador/ })).toBeVisible();
    });

    test('al elegir usuario muestra el login de usuario', async ({ page }) => {
      await page.getByRole('button', { name: /Soy usuario/ }).click();

      await expect(page.getByText('ACCESO USUARIO')).toBeVisible();
      await expect(page.getByLabel('Correo electrónico')).toBeVisible();
      await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Regístrate' })).toBeVisible();
    });

    test('al elegir administrador oculta recuperación y registro', async ({ page }) => {
      await page.getByRole('button', { name: /Soy administrador/ }).click();

      await expect(page.getByText('ACCESO ADMINISTRADOR')).toBeVisible();
      await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Regístrate' })).toHaveCount(0);
    });

    test('"Cambiar perfil" vuelve a la selección', async ({ page }) => {
      await page.getByRole('button', { name: /Soy usuario/ }).click();
      await page.getByRole('button', { name: /Cambiar perfil/ }).click();

      await expect(page.getByRole('heading', { name: '¿Cómo quieres entrar?' })).toBeVisible();
    });
  });

  test.describe('formulario de login', () => {
    test.beforeEach(async ({ page }) => {
      await page.getByRole('button', { name: /Soy usuario/ }).click();
    });

    test('muestra errores de validación al salir de los campos', async ({ page }) => {
      const email = page.getByLabel('Correo electrónico');
      const password = page.getByLabel('Contraseña');

      await email.fill('correo-invalido');
      await email.blur();
      await expect(page.getByText('Escribe un correo electrónico válido.')).toBeVisible();
      await expect(email).toHaveAttribute('aria-invalid', 'true');

      await password.focus();
      await password.blur();
      await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
    });

    test('no muestra errores con datos válidos', async ({ page }) => {
      const email = page.getByLabel('Correo electrónico');
      await email.fill('user@example.com');
      await email.blur();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toHaveCount(0);
    });

    test('enviar el formulario vacío no inicia sesión', async ({ page }) => {
      await page.getByRole('button', { name: /Iniciar sesión/ }).click();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toBeVisible();
      await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
    });

    test('login correcto redirige fuera de la pantalla de acceso', async ({ page }) => {
      await page.getByLabel('Correo electrónico').fill(USER);
      await page.getByLabel('Contraseña').fill(PASSWORD);
      await page.getByRole('button', { name: /Iniciar sesión/ }).click();

      await expect(page).not.toHaveURL(/\/auth/);
    });

    test('credenciales incorrectas muestran una alerta', async ({ page }) => {
      await page.route(apiUrl('/auth/login'), (route) =>
        route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Credenciales inválidas.' }),
        }),
      );

      await page.getByLabel('Correo electrónico').fill('user@example.com');
      await page.getByLabel('Contraseña').fill('clave-equivocada');
      await page.getByRole('button', { name: /Iniciar sesión/ }).click();

      await expect(page.getByRole('alert')).toBeVisible();
    });
  });
});
