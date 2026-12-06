# Guía de Despliegue: MongoDB Atlas + Render + Celular (PWA)

Esta guía te permite subir **Control de Gastos Pro** a internet de forma gratuita con HTTPS, base de datos en la nube y autenticación real con PIN en el servidor.

---

## Paso 1: Crear base de datos gratuita en MongoDB Atlas

1. Entra a [https://www.mongodb.com/atlas](https://www.mongodb.com/atlas) y crea una cuenta gratuita.
2. Crea un cluster con el plan **Free (M0)**.
3. En **Database Access**, crea un usuario y contraseña (guárdalos, evita caracteres especiales en la contraseña o codifícalos).
4. En **Network Access**, haz clic en **Add IP Address** → **Allow Access from Anywhere (`0.0.0.0/0`)** *(necesario para que Render pueda conectarse)*.
5. En tu cluster haz clic en **Connect** → **Drivers** y copia tu cadena de conexión, agregando el nombre de la base de datos antes del `?`:
   ```text
   mongodb+srv://USUARIO:PASSWORD@cluster0.xxxxx.mongodb.net/control_gastos_db?retryWrites=true&w=majority
   ```

---

## Paso 2: Subir los cambios a GitHub

Asegúrate de que tu código actualizado esté en tu repositorio de GitHub (recuerda que `backend/.env` y `backend/node_modules/` ya están ignorados en `.gitignore`):

```powershell
git add .
git commit -m "Preparar despliegue en Render y auth con PIN en servidor"
git push
```

> **Nota de seguridad:** Si en un commit antiguo subiste tu `GEMINI_API_KEY`, genera una nueva clave en Google AI Studio y revoca la anterior.

---

## Paso 3: Desplegar en Render (Gratis)

1. Entra a [https://render.com](https://render.com) e inicia sesión con GitHub.
2. Haz clic en **New +** → **Blueprint** (detecta automáticamente `render.yaml`) **o** **Web Service**:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. En la pestaña **Environment**, agrega estas variables:
   - `MONGO_URI`: la cadena de conexión de MongoDB Atlas (Paso 1).
   - `GEMINI_API_KEY`: tu API key de Google Gemini.
   - `APP_PIN`: tu PIN de 4 dígitos (por ejemplo `4829` — **no dejes `1234`**).
   - `AUTH_SECRET`: una frase larga y aleatoria (si usas Blueprint, Render la genera automáticamente).
4. Haz clic en **Deploy**. Cuando termine, Render te dará una URL como:
   `https://control-de-gastos-pro.onrender.com`

> *Nota sobre el plan gratuito de Render:* Si la app no recibe visitas durante 15 minutos, el servidor entra en reposo y la primera carga siguiente tarda ~30–50 segundos en despertar.

---

## Paso 4: Instalar como App en tu celular (PWA)

- **Android (Chrome):**
  1. Abre tu URL `https://...onrender.com`.
  2. Toca el menú `⋮` → **Instalar aplicación** (o **Agregar a la pantalla principal**).
- **iPhone (Safari):**
  1. Abre tu URL en Safari.
  2. Toca el botón **Compartir** → **Agregar a inicio**.

¡Listo! Al abrirla te pedirá el PIN configurado en `APP_PIN`, recordará tu sesión por 7 días y sincronizará tus transacciones y categorías entre tu celular y tu PC.
