# BARTOLINK para móvil (beta de pruebas)

Esta carpeta es la app BARTOLINK preparada para instalarse en el teléfono:

| Teléfono | Cómo se instala | Qué recibe tu amigo |
|---|---|---|
| **Android** | APK (app nativa) | Un enlace para descargar `BARTOLINK-beta.apk` |
| **iPhone** | Web instalable (PWA) desde Safari | Un enlace web → "Añadir a pantalla de inicio" |
| Android (alternativa) | La misma web instalable desde Chrome | El mismo enlace web → "Instalar aplicación" |

Las dos versiones son **exactamente la misma app** que ves en el ordenador (v0.6.0, modo demo):
llevan dentro todas las librerías, tipografías e iconos, así que se abren aunque no haya cobertura
en la finca. Lo único que necesita internet es el tiempo (Open‑Meteo), el SIGPAC y el mapa de fondo
(las zonas del mapa ya vistas se guardan para verlas sin conexión).

Cada amigo se registra en su propio teléfono y sus datos se quedan **solo en su teléfono**
(hasta que tengamos el backend).

---

## Publicarla (una sola vez, ~15 minutos)

Se usa **GitHub** (gratis): compila el APK en sus servidores y publica la web con HTTPS,
que es obligatorio para poder instalarla en el iPhone.

1. Crea una cuenta en <https://github.com/signup> e instala **GitHub Desktop**: <https://desktop.github.com>.
2. En GitHub Desktop: **File → Add local repository…** → elige la carpeta
   `BARTOLINK\movil` → te dirá que no es un repositorio → **create a repository** →
   nombre `bartolink-movil` → **Create repository**.
3. Pulsa **Publish repository**. **Desmarca** "Keep this code private"
   (la web gratuita de GitHub solo funciona con repositorios públicos; en este repositorio
   solo está la app del móvil, **no** el backend ni ninguna clave).
4. En la web de GitHub, entra en tu repositorio → **Settings → Pages** →
   en *Source* elige **GitHub Actions**.
5. Ve a la pestaña **Actions** → **Publicar BARTOLINK** → **Run workflow**.
   Tarda unos 5 minutos. Cuando salgan los dos ticks verdes, ya está.

### Enlaces para tus amigos
Cambia `TU-USUARIO` por tu usuario de GitHub:

- **Android (APK):** `https://github.com/TU-USUARIO/bartolink-movil/releases/download/beta/BARTOLINK-beta.apk`
- **iPhone (y Android):** `https://TU-USUARIO.github.io/bartolink-movil/`

---

## Instrucciones para tus amigos

**Android**
1. Abre el enlace del APK en el móvil y descarga el archivo.
2. Ábrelo. Android avisará de que es de "origen desconocido": pulsa **Ajustes → Permitir de esta fuente** y luego **Instalar**.
   (Si Play Protect pregunta, pulsa **Instalar de todos modos**: es normal en apps que aún no están en Google Play.)
3. Aparece el icono de BARTOLINK. Ábrelo y pulsa **Regístrate**.

**iPhone**
1. Abre el enlace web **con Safari** (no funciona desde Chrome ni desde WhatsApp directamente: si se abre dentro de WhatsApp, pulsa el icono de la brújula/“Abrir en Safari”).
2. Pulsa el botón **Compartir** (cuadrado con flecha hacia arriba) → **Añadir a pantalla de inicio** → **Añadir**.
3. Abre BARTOLINK desde el icono nuevo (se abre a pantalla completa, sin barra de Safari) y pulsa **Regístrate**.

---

## Cuando cambie la app

Cuando hagamos cambios en `frontend`, se regenera la carpeta `www`
(`node scripts/build-www.mjs`, o pídeselo a Claude). Después, en GitHub Desktop:
**Commit to main → Push origin**. En 5 minutos:
- la web se actualiza sola en los iPhone (al abrirla dos veces);
- en Android, tus amigos descargan otra vez el APK del mismo enlace y lo instalan **encima** (no pierden datos).

## Contenido de la carpeta

- `www/` — la app lista para el móvil (generada desde `../frontend`, no editar a mano).
- `android/` — proyecto Android (Capacitor 6). Se puede abrir con Android Studio.
- `scripts/build-www.mjs` — genera `www/` sin dependencias de internet (Tailwind compilado, librerías y fuentes locales, service worker).
- `.github/workflows/publicar.yml` — compila el APK y publica la web automáticamente.
- `android/app/bartolink-beta.keystore` — firma **solo para la beta** (contraseña pública "android").
  Para publicar en Google Play se creará una firma privada que nunca se sube al repositorio.

## Limitaciones de la beta

- Los datos de cada usuario se guardan en su teléfono; una cuenta creada en un teléfono no existe en otro.
  Si alguien borra la app (o los datos de Safari) pierde lo que había anotado.
- En el APK de Android, los botones **Exportar PDF/CSV** pueden no descargar el archivo
  (las apps Android necesitan un permiso específico para guardar archivos; lo añadiremos en la siguiente versión).
- **App Store / iPhone nativo:** para tener BARTOLINK como app nativa del iPhone (TestFlight y App Store) hace falta
  una cuenta de Apple Developer (99 €/año) y compilarla en un Mac. Para recoger feedback, la web instalable es equivalente.
