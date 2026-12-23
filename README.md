# ManagerContentX

Tu oficina de agentes de Claude para YouTube, Shorts, Instagram Reels, TikTok y Facebook Reels.

## Empezar

1. Doble clic en **INSTALAR.bat**. Crea la app **ManagerContentX** en esta carpeta, con accesos en el escritorio y en el menú Inicio.
2. Abre la app y pulsa **Encender**. La oficina se abre en su propia ventana. Con **Apagar**, se guarda el trabajo y se detiene todo.
3. La primera vez, pulsa **Conectar Claude** y entra con tu cuenta. La oficina usa siempre tu cuenta, nunca una clave de API.
4. En **Cuentas**, pulsa **Conectar Uplika**, autoriza en su página y enlaza tus redes.
5. En **Ajustes**, completa el perfil de tu canal. Luego pulsa **Nueva idea** o pídele un plan a Clara.

Si mueves la carpeta, abre INSTALAR.bat otra vez. **DESINSTALAR.bat** quita la app y conserva tus videos. También puedes trabajar sin la app: **INICIAR.bat** abre la oficina y **DEMO.bat** la muestra con respuestas de ejemplo, sin gastar nada.

Necesita Node.js 21 o superior, ffmpeg y Chrome o Edge. No subas `.env` a ningún sitio.

## El equipo

| Agente | Trabajo | Quién lo revisa |
|---|---|---|
| Clara | Líder: encargos, visto bueno final, habla contigo | Tú |
| Nico | Analista: referencias, métricas, aprendizajes | |
| Vera | Guion e historia | Nico |
| Leo | Voz | Clara, al final |
| Maia | Personajes y diseño | Clara, al final |
| Tito | Animación y montaje | Vera |
| Iris | Miniaturas | Maia |
| Gael | Textos por red y cronograma | Clara, al final |
| Sol | Lee los comentarios y cuenta los votos de las historias | Tú, si hay empate o dudas |

Voz, diseño y textos se hacen a la vez. Puedes tener varios videos en marcha.

**Nada se publica sin ti.** Los agentes no tienen ninguna herramienta para publicar; el envío solo ocurre al pulsar Aprobar.

## Leer cuentas

En **Cuentas**, pega el enlace de un perfil. Nico lee la lista de videos (hasta 3000) con vistas, likes y fechas, mira las portadas, lee lo que se dice en los más vistos cuando hay subtítulos y escribe un informe.

- **TikTok y YouTube:** usan [yt-dlp](https://github.com/yt-dlp/yt-dlp/releases). Descarga `yt-dlp.exe` y ponlo en `herramientas/`. No se descargan los videos ajenos. TikTok limita las lecturas: una cuenta grande tarda varios minutos y puede quedar incompleta; la oficina te avisa.
- **Instagram:** no deja leer cuentas ajenas y Uplika tampoco lo ofrece. Sube capturas o videos en Referencias. Como opción, un perfil de Upload-Post en `.env` permite leer cuentas profesionales.

## Series e historias por partes

**Serie:** elige una cuenta, cuántos videos (por ejemplo, 10), por dónde empezar, días y horas. Clara propone un plan que puedes editar. El primer video es el piloto: al aprobarlo, el equipo sigue con los demás, con dos como mucho esperando tu revisión. Son versiones propias, no copias.

**Historia por partes:** cada video termina con 2 a 4 opciones y pide comentar la letra. Al publicarse, Sol revisa los comentarios cada media hora. Cuando cierra la votación (24 h si no lo cambias), cuenta un voto por persona en cada red y el equipo prepara la parte siguiente con la opción ganadora. Tú la apruebas antes de publicarla. Si hay empate, no hay votos o alguna red falla, decides tú. También puedes pegar los comentarios a mano.

Sol lee los comentarios de YouTube, Instagram y Facebook. TikTok no permite leerlos: pega los suyos a mano si quieres que cuenten.

## Reels con tu marca

En **Reels**, pega el enlace de un Reel tuyo o que tengas permiso para publicar, o elige un video de tu equipo. Se guarda en `contenido/08-reels` con tu marca de agua. Si el video es de otra cuenta, te da el texto «Video de @autor» para la descripción.

Con **Subir a mis cuentas**, Gael escribe los textos y propone fecha. El Reel aparece en **Aprobar** y sale cuando tú lo apruebas. Si es de otra cuenta, confirmas el permiso y la descripción nombra a su autor. Las marcas que su autor puso dentro de la imagen no se borran.

## Publicar con Uplika

La oficina se conecta con [Uplika](https://uplika.com) por su conector oficial (MCP). Autorizas en tu navegador y el permiso queda en `datos/uplika.json`, que no se sube a GitHub y que los agentes no pueden leer.

- Las redes se enlazan en la página de Uplika. En **Cuentas** ves cuáles están listas y eliges con cuál publicar si tienes varias.
- En TikTok, tú eliges en cada video quién puede verlo. Es una norma de TikTok.
- Facebook solo admite páginas y videos de hasta 90 segundos.
- Uplika anuncia un plan gratis con límite mensual de publicaciones. Mira sus condiciones actuales: cada red cuenta como una publicación aparte.

## La oficina

Cada especialidad tiene su área. Cuando no hay trabajo, el equipo descansa en el sofá, come, toma café o juega. Si llega un encargo, vuelve a su puesto. Estos descansos no gastan nada de tu plan de Claude.

## Dónde queda todo (`contenido/`)

- `00-musica`: pon aquí música con licencia
- `01-referencias`: canales, videos y capturas que sirven de guía, con su informe
- `02-producciones/<video>`: encargo, investigación, guion, voz, diseño, miniatura, animación, revisiones y `video.mp4`
- `03-personajes`: personajes reutilizables del canal
- `04-cronograma`: calendario por red
- `05-aprendizajes`: qué funciona y qué no
- `06-listos/<red>`: video, portada y texto aprobados
- `07-cuentas/<cuenta>`: lista de videos, portadas, transcripciones e informe

## Límites

- Los agentes gastan del límite de uso de tu plan de Claude, el mismo que usas para conversar. Es para tu uso personal: si algún día ofreces esta oficina a otras personas, Anthropic pide usar claves de API. Si se agota, espera a que se renueve y pulsa Continuar.
- La animación se hace por código: 2D ilustrada o 3D con Three.js. No genera video realista. El 3D tarda más en montarse.
- La voz usa el servicio de Microsoft Edge mediante una librería no oficial: envía allí el texto del guion y puede cambiar. Revisa sus condiciones antes de monetizar.
- En Referencias, Instagram, TikTok y Facebook suelen bloquear los enlaces: sube capturas o videos. De los videos se analizan imágenes, no el audio.
- La oficina debe estar abierta para trabajar. Lo ya programado en Uplika sale aunque la cierres, pero los votos solo se cuentan con la oficina abierta.
- YouTube no monetiza contenido repetitivo o producido en serie. Aporta ideas propias.

## Créditos

Guías de `conocimiento/`: [marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT). Idea visual inspirada en [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents); el arte y el código de la oficina son propios. Sin relación con Habbo ni Sulake.
