# ManagerContentX

Tu oficina de agentes de Claude para YouTube, Shorts, Instagram Reels, TikTok y Facebook Reels.

## Empezar

1. Doble clic en **DEMO.bat** para ver al equipo trabajar sin gastar nada (respuestas de ejemplo; voz y video reales).
2. Copia `.env.example` como `.env` (INICIAR.bat lo hace por ti) y ábrelo con el Bloc de notas:
   - `ANTHROPIC_API_KEY`: clave de https://platform.claude.com. Da vida a los agentes y se paga por uso.
   - `UPLOAD_POST_API_KEY` y `UPLOAD_POST_USER`: de https://app.upload-post.com, después de conectar allí tus redes.
3. Doble clic en **INICIAR.bat**. Se abre http://localhost:4317.
4. En **Ajustes**, completa el perfil de tu canal. Luego pulsa **Nueva idea** o pídele un plan a Clara.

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

Voz, diseño y textos se hacen a la vez. Puedes tener varios videos en marcha.

**Nada se publica sin ti.** Los agentes no tienen ninguna herramienta para publicar; el envío solo ocurre al pulsar Aprobar.

## Dónde queda todo (`contenido/`)

- `00-musica`: pon aquí música con licencia
- `01-referencias`: canales, videos y capturas que sirven de guía, con su informe
- `02-producciones/<video>`: encargo, investigación, guion, voz, diseño, miniatura, animación, revisiones y `video.mp4`
- `03-personajes`: personajes reutilizables del canal
- `04-cronograma`: calendario por red
- `05-aprendizajes`: qué funciona y qué no
- `06-listos/<red>`: video, portada y texto aprobados

## Límites

- La animación es vectorial (dibujos, personajes, gráficos). No genera video realista.
- La voz usa el servicio de Microsoft Edge mediante una librería no oficial: envía allí el texto del guion y puede cambiar. Revisa sus condiciones antes de monetizar.
- Instagram, TikTok y Facebook suelen bloquear a los agentes. Sube capturas o videos como referencia. De los videos se analizan imágenes, no el audio.
- La oficina debe estar abierta para trabajar. Lo ya programado en Upload-Post sale aunque la cierres.
- YouTube no monetiza contenido repetitivo o producido en serie. Aporta ideas propias.

## Créditos

Guías de `conocimiento/`: [marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT). Idea visual inspirada en [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents); el arte y el código de la oficina son propios. Sin relación con Habbo ni Sulake.
