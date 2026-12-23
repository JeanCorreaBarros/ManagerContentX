# ManagerContentX

Tu oficina de agentes de Claude para YouTube, Shorts, Instagram Reels, TikTok y Facebook Reels.

## Empezar

1. Doble clic en **DEMO.bat** para ver al equipo trabajar sin gastar nada (respuestas de ejemplo; voz y video reales).
2. Abre **CONECTAR-CLAUDE.bat** y entra con tu cuenta de Claude. Solo hace falta una vez. La oficina usa siempre tu cuenta, nunca una clave de API.
3. Copia `.env.example` como `.env` (INICIAR.bat lo hace por ti) y ábrelo con el Bloc de notas:
   - `UPLOAD_POST_API_KEY` y `UPLOAD_POST_USER`: de https://app.upload-post.com, después de conectar allí tus redes.
4. Doble clic en **INICIAR.bat**. Se abre http://localhost:4317.
5. En **Ajustes**, completa el perfil de tu canal. Luego pulsa **Nueva idea** o pídele un plan a Clara.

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
- **Instagram:** necesita Upload-Post conectado a tu Instagram profesional, y que la otra cuenta también sea profesional. Si no, sube capturas o videos en Referencias.

## Series e historias por partes

**Serie:** elige una cuenta, cuántos videos (por ejemplo, 10), por dónde empezar, días y horas. Clara propone un plan que puedes editar. El primer video es el piloto: al aprobarlo, el equipo sigue con los demás, con dos como mucho esperando tu revisión. Son versiones propias, no copias.

**Historia por partes:** cada video termina con 2 a 4 opciones y pide comentar la letra. Al publicarse, Sol revisa los comentarios cada media hora. Cuando cierra la votación (24 h si no lo cambias), cuenta un voto por persona en cada red y el equipo prepara la parte siguiente con la opción ganadora. Tú la apruebas antes de publicarla. Si hay empate, no hay votos o alguna red falla, decides tú. También puedes pegar los comentarios a mano.

Para leer comentarios, conecta tus redes en Upload-Post con ese permiso. En TikTok y YouTube puede que tengas que volver a conectar la cuenta.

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
- La oficina debe estar abierta para trabajar. Lo ya programado en Upload-Post sale aunque la cierres, pero los votos solo se cuentan con la oficina abierta.
- YouTube no monetiza contenido repetitivo o producido en serie. Aporta ideas propias.

## Créditos

Guías de `conocimiento/`: [marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT). Idea visual inspirada en [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents); el arte y el código de la oficina son propios. Sin relación con Habbo ni Sulake.
