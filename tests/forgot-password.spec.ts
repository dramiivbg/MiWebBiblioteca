/// <reference types="node" />
import { test, expect, apiUrl } from './fixtures';
import type { Page } from '@playwright/test';
const AUTH_URL = '/login'; // ajusta a tu ruta real
const FORGOT_API = apiUrl('/auth/forgot-password'); // ajusta a tu endpoint
const USER = process.env['User'] ?? 'reader@example.com';

const forgotEmail = (page: Page) => page.locator('#forgot-email');

test.describe('Recuperar contraseña', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(AUTH_URL);
    await page.getByRole('button', { name: /Soy usuario/ }).click();
    await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  });

  test('muestra el formulario de recuperación', async ({ page }) => {
    await expect(page.getByText('RECUPERAR CUENTA')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Restablecer contraseña.' })).toBeVisible();
    await expect(forgotEmail(page)).toBeVisible();
    await expect(page.getByRole('button', { name: /Enviar enlace/ })).toBeEnabled();
  });

  test('"Volver al acceso" regresa al login', async ({ page }) => {
    await page.getByRole('button', { name: /Volver al acceso/ }).click();

    await expect(page.getByText('ACCESO USUARIO')).toBeVisible();
    await expect(page.getByText('RECUPERAR CUENTA')).toHaveCount(0);
  });

  test.describe('validación', () => {
    test('correo inválido muestra error y marca aria-invalid', async ({ page }) => {
      const email = forgotEmail(page);
      await email.fill('correo-invalido');
      await email.blur();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toBeVisible();
      await expect(email).toHaveAttribute('aria-invalid', 'true');
    });

    test('correo vacío muestra error al salir del campo', async ({ page }) => {
      const email = forgotEmail(page);
      await email.focus();
      await email.blur();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toBeVisible();
    });

    test('correo válido no muestra error', async ({ page }) => {
      const email = forgotEmail(page);
      await email.fill(USER);
      await email.blur();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toHaveCount(0);
    });

    test('no envía la petición si el formulario es inválido', async ({ page }) => {
      let llamadas = 0;
      await page.route(FORGOT_API, route => {
        llamadas++;
        route.fulfill({ status: 200, json: {} });
      });

      await forgotEmail(page).fill('correo-invalido');
      await page.getByRole('button', { name: /Enviar enlace/ }).click();

      await expect(page.getByText('Escribe un correo electrónico válido.')).toBeVisible();
      expect(llamadas).toBe(0);
    });
  });

  test.describe('envío', () => {
    test('muestra mensaje de éxito cuando el enlace se envía', async ({ page }) => {
      await page.route(FORGOT_API, route =>
        route.fulfill({ status: 200, json: { message: 'Enlace enviado' } }),
      );

      await forgotEmail(page).fill(USER);
      await page.getByRole('button', { name: /Enviar enlace/ }).click();

      await expect(page.getByRole('status')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });

    test('muestra alerta de error cuando el servidor falla', async ({ page }) => {
      await page.route(FORGOT_API, route =>
        route.fulfill({ status: 500, json: { message: 'Error del servidor' } }),
      );

      await forgotEmail(page).fill(USER);
      await page.getByRole('button', { name: /Enviar enlace/ }).click();

      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page.getByRole('status')).toHaveCount(0);
    });

    test('deshabilita el botón y muestra "Enviando…" mientras espera', async ({ page }) => {
      await page.route(FORGOT_API, async route => {
        await new Promise(r => setTimeout(r, 1000));
        await route.fulfill({ status: 200, json: {} });
      });

      await forgotEmail(page).fill(USER);
      await page.getByRole('button', { name: /Enviar enlace/ }).click();

      const boton = page.getByRole('button', { name: /Enviando/ });
      await expect(boton).toBeDisabled();

      // al terminar vuelve al estado normal
      await expect(page.getByRole('button', { name: /Enviar enlace/ })).toBeEnabled();
    });

    test('envía el correo escrito en el cuerpo de la petición', async ({ page }) => {
      let cuerpo: unknown;
      await page.route(FORGOT_API, route => {
        cuerpo = route.request().postDataJSON();
        route.fulfill({ status: 200, json: {} });
      });

      await forgotEmail(page).fill(USER);
      await page.getByRole('button', { name: /Enviar enlace/ }).click();

      await expect.poll(() => cuerpo).toBe(USER);
    });
  });
});
