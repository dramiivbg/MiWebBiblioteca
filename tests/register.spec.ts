/// <reference types="node" />
import { test, expect, Page } from '@playwright/test';
const API_BASE = process.env['API_BASE'] ?? '';

const AUTH_URL = '/auth';                        // ajusta a tu ruta real
const REGISTER_API = API_BASE + '/auth/register';   // ajusta a tu endpoint

const datosValidos = {
  fullName: 'Ana Pérez',
  userName: 'anaperez',
  email: 'ana@example.com',
  phoneNumber: '+34 600 000 000',
  address: 'Calle Falsa 123',
  password: 'secreto123',
};

const registerPassword = (page: Page) => page.locator('#register-password');
const registerEmail  = (page: Page) => page.locator('#register-email');

async function llenarFormulario(page: Page, datos = datosValidos) {
  await page.getByLabel('Nombre completo').fill(datos.fullName);
  await page.getByLabel('Nombre de usuario').fill(datos.userName);
  await page.getByLabel('Correo electrónico').fill(datos.email);
  await page.getByLabel('Teléfono').fill(datos.phoneNumber);
  await page.getByLabel('Dirección').fill(datos.address);
  // exact: true evita que "Contraseña" también coincida con "Confirma tu contraseña"
  await page.getByLabel('Contraseña', { exact: true }).fill(datos.password);
  await page.getByLabel('Confirma tu contraseña').fill(datos.password);
}

test.describe('Registro', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(AUTH_URL);
    await page.getByRole('button', { name: /Soy usuario/ }).click();
    await page.getByRole('button', { name: 'Regístrate' }).click();
  });

  test('muestra el formulario de registro', async ({ page }) => {
    await expect(page.getByText('NUEVA CUENTA')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Únete a la biblioteca.' })).toBeVisible();
    await expect(page.getByLabel('Nombre completo')).toBeVisible();
    await expect(page.getByLabel('Nombre de usuario')).toBeVisible();
    await expect(page.getByLabel('Correo electrónico')).toBeVisible();
    await expect(page.getByLabel('Teléfono')).toBeVisible();
    await expect(page.getByLabel('Dirección')).toBeVisible();
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Confirma tu contraseña')).toBeVisible();
    await expect(page.getByRole('button', { name: /Crear cuenta/ })).toBeEnabled();
  });

  test('"Volver al acceso" regresa al login de usuario', async ({ page }) => {
    await page.getByRole('button', { name: /Volver al acceso/ }).click();

    await expect(page.getByText('ACCESO USUARIO')).toBeVisible();
    await expect(page.getByText('NUEVA CUENTA')).toHaveCount(0);
  });

  test.describe('validación', () => {
    test('nombre completo obligatorio', async ({ page }) => {
      const campo = page.getByLabel('Nombre completo');
      await campo.focus();
      await campo.blur();

      await expect(page.locator('#register-name-error')).toHaveText('Este campo es obligatorio.');
      await expect(campo).toHaveAttribute('aria-invalid', 'true');
    });

    test('nombre de usuario obligatorio', async ({ page }) => {
      const campo = page.getByLabel('Nombre de usuario');
      await campo.focus();
      await campo.blur();

      await expect(page.locator('#register-username-error')).toBeVisible();
      await expect(campo).toHaveAttribute('aria-invalid', 'true');
    });

    test('correo inválido muestra error', async ({ page }) => {
      const campo = registerEmail(page);
      await campo.fill('correo-invalido');
      await campo.blur();

      await expect(page.locator('#register-email-error')).toHaveText(
        'Escribe un correo electrónico válido.'
      );
    });

    test('contraseña de menos de 8 caracteres muestra error', async ({ page }) => {
      const campo = registerPassword(page);
      await campo.fill('1234567');
      await campo.blur();

      await expect(page.locator('#register-password-error')).toHaveText('Usa al menos 8 caracteres.');
    });

    test('contraseña de 8 caracteres es válida', async ({ page }) => {
      const campo = page.getByLabel('Contraseña', { exact: true });
      await campo.fill('12345678');
      await campo.blur();

      await expect(page.locator('#register-password-error')).toHaveCount(0);
    });

    test('teléfono y dirección son opcionales', async ({ page }) => {
      for (const label of ['Teléfono', 'Dirección']) {
        const campo = page.getByLabel(label);
        await campo.focus();
        await campo.blur();
        await expect(campo).not.toHaveAttribute('aria-invalid', 'true');
      }
    });

    test('formulario vacío no envía la petición y muestra errores', async ({ page }) => {
      let llamadas = 0;
      await page.route(REGISTER_API, route => {
        llamadas++;
        route.fulfill({ status: 200, json: {} });
      });

      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect(page.locator('#register-name-error')).toBeVisible();
      await expect(page.locator('#register-username-error')).toBeVisible();
      await expect(page.locator('#register-email-error')).toBeVisible();
      await expect(page.locator('#register-password-error')).toBeVisible();
      expect(llamadas).toBe(0);
    });

    test('contraseñas distintas no completan el registro', async ({ page }) => {
      // Depende de cómo valide register(): ajusta la aserción a tu implementación
      let llamadas = 0;
      await page.route(REGISTER_API, route => {
        llamadas++;
        route.fulfill({ status: 200, json: {} });
      });

      await llenarFormulario(page);
      await page.getByLabel('Confirma tu contraseña').fill('otra-clave-distinta');
      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect(page.getByText('VERIFICA TU CORREO')).toHaveCount(0);
      expect(llamadas).toBe(0);
    });
  });

  test.describe('envío', () => {
    test('registro correcto lleva a la pantalla de verificación', async ({ page }) => {
      await page.route(REGISTER_API, route => route.fulfill({ status: 200, json: {} }));

      await llenarFormulario(page);
      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect(page.getByText('VERIFICA TU CORREO')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Un paso más y listo.' })).toBeVisible();
    });

    test('envía los datos del formulario en la petición', async ({ page }) => {
      let cuerpo: unknown;
      await page.route(REGISTER_API, route => {
        cuerpo = route.request().postDataJSON();
        route.fulfill({ status: 200, json: {} });
      });

      await llenarFormulario(page);
      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect.poll(() => cuerpo).toMatchObject({
        fullName: datosValidos.fullName,
        userName: datosValidos.userName,
        email: datosValidos.email,
      });
    });

    test('deshabilita el botón y muestra "Creando cuenta…" mientras espera', async ({ page }) => {
      await page.route(REGISTER_API, async route => {
        await new Promise(r => setTimeout(r, 1000));
        await route.fulfill({ status: 200, json: {} });
      });

      await llenarFormulario(page);
      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect(page.getByRole('button', { name: /Creando cuenta/ })).toBeDisabled();
      await expect(page.getByText('VERIFICA TU CORREO')).toBeVisible();
    });

    test('error del servidor muestra alerta y mantiene el formulario', async ({ page }) => {
      await page.route(REGISTER_API, route =>
        route.fulfill({ status: 409, json: { message: 'El correo ya está registrado' } })
      );

      await llenarFormulario(page);
      await page.getByRole('button', { name: /Crear cuenta/ }).click();

      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page.getByText('NUEVA CUENTA')).toBeVisible();
      await expect(page.getByText('VERIFICA TU CORREO')).toHaveCount(0);
      // los datos escritos se conservan
      await expect(page.getByLabel('Correo electrónico')).toHaveValue(datosValidos.email);
    });
  });
});

test.describe('Verificación de correo', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(REGISTER_API, route => route.fulfill({ status: 200, json: {} }));

    await page.goto(AUTH_URL);
    await page.getByRole('button', { name: /Soy usuario/ }).click();
    await page.getByRole('button', { name: 'Regístrate' }).click();
    await llenarFormulario(page);
    await page.getByRole('button', { name: /Crear cuenta/ }).click();
    await expect(page.getByText('VERIFICA TU CORREO')).toBeVisible();
  });

  test('muestra las instrucciones para verificar el correo', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Un paso más y listo.' })).toBeVisible();
    // si message() no tiene valor, se muestra el texto por defecto
    const mensaje = page.getByRole('status');
    if ((await mensaje.count()) === 0) {
      await expect(page.getByText(/Confirma tu dirección de correo/)).toBeVisible();
    }
  });

  test('"Ir al inicio de sesión" lleva al login de usuario', async ({ page }) => {
    await page.getByRole('button', { name: /Ir al inicio de sesión/ }).click();

    await expect(page.getByText('ACCESO USUARIO')).toBeVisible();
    await expect(page.getByText('VERIFICA TU CORREO')).toHaveCount(0);
  });
});