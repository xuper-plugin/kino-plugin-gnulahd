# GnulaHD (Kino plugin)

Películas, series y anime de **gnulahd.ws** para [Kino](https://github.com/kinotvapp/kino-light).

Construido sobre la plantilla **channel-kit** (misma base que Cinemitas). Resuelve los
servidores de video con el plugin **[Kino Resolver](https://github.com/xuper-plugin/kino-plugin-kino-resolver)**
(la primera vez te ofrece instalarlo con un toque).

- Catálogo de películas, series y anime por géneros, con tabs y buscador.
- Series con temporadas y episodios.
- Reproducción vía el resolver (dropload, supervideo, doodstream, mixdrop…).

El scraper (`src/site.js`) lee los listados Next.js del sitio y hace el *token dance* del
reproductor `playlatinsrc.co` para obtener los enlaces finales de cada servidor.
