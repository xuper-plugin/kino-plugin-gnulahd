// GnulaHD (gnulahd.ws) — site scraper. Next.js SSR (no WordPress): el detalle trae JSON-LD con el embedUrl de
// playlatinsrc.co, un reproductor de 2ª capa con token. findvideos hace el "token dance" y entrega los hosts
// finales (dropload/supervideo/dood/mixdrop) que resuelve kino-resolver. Todo lo genérico (UI, resolver) es el kit.
import { single, multi, dl, clean } from "./kit/scrape.js";

export const HOST = "https://gnulahd.ws/";
export const NAME = "GnulaHD";
const PLAYER = "https://playlatinsrc.co";

const UA = "Mozilla/5.0 (Linux; Android 11; Redmi Note 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const BASE_HDRS = {
  "User-Agent": UA,
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "es-419,es;q=0.9,en;q=0.5",
};
const gget = (url, extra) => dl(url, null, { ...BASE_HDRS, Referer: HOST, ...(extra || {}) });
// POST JSON por kino.fetch ({json} -> Content-Type application/json, ver sdk/kino-shim.mjs); dl solo hace form.
async function jpost(url, obj, extra) {
  const r = await kino.fetch(url, { method: "POST", body: { json: obj }, headers: { ...BASE_HDRS, ...(extra || {}) } });
  return typeof r.text === "function" ? await r.text() : "";
}

const abs = (href) => (/^https?:\/\//.test(href) ? href : HOST.replace(/\/$/, "") + href);

// Año del título: el del chip de la card (películas: "2026") o, si no, el del slug ("street-fighter-2026-online").
// Solo 1900..año que viene, y el del slug nunca si el propio título trae ese número ("November 1963", "Blade Runner 2099").
const yearOk = (y) => { const n = Number(y); return n >= 1900 && n <= new Date().getFullYear() + 1; };
export function yearOf(chip, href, title) {
  const c = /^\s*(\d{4})\s*$/.exec(chip || "");
  if (c && yearOk(c[1])) return c[1];
  const m = /-((?:19|20)\d\d)-online$/.exec(String(href || ""));
  return m && yearOk(m[1]) && !String(title || "").includes(m[1]) ? m[1] : "";
}

// Una card del grid: <a class="cv" href="/ver/{slug}-online" title="..." ...><img src="poster" .../>...<div class="cv-m">{año|N Temporada}</div></a>
function parseCards(html) {
  const out = [];
  for (const block of multi(html, '<a class="cv"(.*?)</a>')) {
    const href = single(block, 'href="(/ver/[^"]+)"');
    const title = clean(single(block, 'title="([^"]*)"'));
    if (!href || !title) continue;
    const thumb = single(block, '<img[^>]+src="([^"]+)"');
    const cvm = clean(single(block, 'class="cv-m">([^<]*)<'));
    const type = /temporada/i.test(cvm) ? "tvshow" : "movie";
    const year = yearOf(cvm, href, title);
    out.push({ url: abs(href), title, thumb, year, type });
  }
  return out;
}

// El kit pagina al estilo WordPress (<url>page/N/); gnulahd es Next.js (?page=N). Lo traducimos acá.
function normPage(url) {
  const m = String(url).match(/^(.*?)\/?page\/(\d+)\/?$/);
  if (!m) return url;
  const base = m[1], n = Number(m[2]);
  if (n <= 1) return base;
  return base + (base.includes("?") ? "&" : "?") + "page=" + n;
}

export async function listPage(url) {
  return parseCards(await gget(normPage(url)));
}

export async function search(q) {
  return parseCards(await gget(HOST + "buscar?q=" + encodeURIComponent(String(q || ""))));
}

// Filas de Home tipadas (genre = etiqueta de tipo de Kino para estantear).
export const HOME_ROWS = [
  { id: "estrenos", title: "Estrenos", titleEn: "New releases", genre: "peliculas", urls: [HOST + "ver/peliculas"] },
  { id: "series", title: "Series recientes", titleEn: "Recent series", genre: "series", urls: [HOST + "ver/series"] },
  { id: "anime", title: "Anime", titleEn: "Anime", genre: "anime", urls: [HOST + "ver/anime"] },
  { id: "accion", title: "Acción", titleEn: "Action", genre: "peliculas", urls: [HOST + "genero/accion"] },
  { id: "terror", title: "Terror", titleEn: "Horror", genre: "peliculas", urls: [HOST + "genero/terror"] },
];

// Géneros para las filas del catálogo de pelis/series (los slugs que gnulahd no tenga devuelven vacío y se descartan).
const GENRES = [
  ["accion", "Acción"], ["comedia", "Comedia"], ["terror", "Terror"], ["drama", "Drama"],
  ["ciencia-ficcion", "Ciencia ficción"], ["animacion", "Animación"], ["romance", "Romance"], ["aventura", "Aventura"],
];

// Filas del catálogo para una pestaña. kind: "movie" | "tvshow" | "anime" | "popular".
export async function catalog(kind) {
  const base = kind === "tvshow" ? "ver/series" : kind === "anime" ? "ver/anime" : kind === "popular" ? "explorar?sort=reciente" : "ver/peliculas";
  const recentTitle = kind === "tvshow" ? "Series recientes" : kind === "anime" ? "Anime reciente" : kind === "popular" ? "Populares" : "Estrenos";
  const rows = [];
  try {
    const items = await listPage(HOST + base);
    if (items.length) rows.push({ title: recentTitle, url: HOST + base, items });
  } catch { /* fila vacía: se omite */ }
  if (kind === "movie" || kind === "tvshow") {
    const genreRows = await Promise.all(GENRES.slice(0, 6).map(async ([slug, label]) => {
      try { const items = await listPage(HOST + "genero/" + slug); return items.length ? { title: label, url: HOST + "genero/" + slug, items } : null; } catch { return null; }
    }));
    for (const r of genreRows) if (r) rows.push(r);
  }
  return rows;
}

// El embedUrl del detalle ("https://playlatinsrc.co/movie/tt0133093" | ".../serial/tt0903747") trae el id de IMDb: solo si el
// tipo de la ruta coincide con el del título (movie ↔ movie, serial ↔ serie). Nunca el data-id de las cards (numeración propia).
export function idsOf(html, kind) {
  const embed = (single(html, '"embedUrl":\\s*"([^"]+)"') || "").replace(/\\\//g, "/");
  const m = /\/(movie|serial)\/(tt\d{5,10})(?:[/?#]|$)/.exec(embed);
  return m && m[1] === (kind === "tvshow" ? "serial" : "movie") ? { imdb: m[2] } : null;
}

// Series: los episodios son <a href=".../temporada-S/episodio-E" data-gn-ep="S:E">.
export async function seasons(url, learn) {
  const html = await gget(url);
  const ids = idsOf(html, "tvshow");
  if (ids && learn) learn(ids);
  const ses = [...new Set(multi(html, 'data-gn-ep="(\\d+):\\d+"'))];
  return (ses.length ? ses : ["1"]).map((s) => ({ season: String(s) }));
}

export async function episodesOf(url, season) {
  const html = await gget(url);
  const seen = new Set();
  const out = [];
  for (const [href, s, e] of multi(html, 'href="([^"]+/temporada-(\\d+)/episodio-(\\d+))"')) {
    if (String(s) !== String(season)) continue;
    const key = s + ":" + e;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ url: abs(href), season: s, epis: e, title: "T" + s + " · E" + e });
  }
  out.sort((a, b) => Number(a.epis) - Number(b.epis));
  return out;
}

const mapLang = (v) => {
  const s = String(v || "").toLowerCase();
  return /lat/.test(s) ? "Lat" : /cast|españ|espa/.test(s) ? "Esp" : /sub|vose/.test(s) ? "Vose" : "?";
};

// Resuelve los hosts finales de un título (peli o episodio) vía el token dance de playlatinsrc.
export async function findvideos(url, learn) {
  const epm = String(url).match(/\/temporada-(\d+)\/episodio-(\d+)/);
  const season = epm ? Number(epm[1]) : null;
  const episode = epm ? Number(epm[2]) : null;

  let html = await gget(url);
  let embed = single(html, '"embedUrl":\\s*"([^"]+)"');
  if (!embed && epm) {
    const baseDetail = String(url).replace(/\/temporada-\d+\/episodio-\d+.*$/, "");
    html = await gget(baseDetail);
    embed = single(html, '"embedUrl":\\s*"([^"]+)"');
  }
  if (!embed) return [];
  if (!epm && learn) { const ids = idsOf(html, "movie"); if (ids) learn(ids); }
  embed = embed.replace(/\\\//g, "/");
  const id = (embed.match(/(tt\d+)/) || [])[1];
  if (!id) return [];
  const type = /\/serial\//.test(embed) ? "tv" : "movie";

  const player = await gget(embed, { Referer: HOST });
  const token = single(player, 'token:\\s*"([^"]+)"');
  if (!token) return [];

  const payload = type === "tv"
    ? { type: "tv", id, token, season: season || 1, episode: episode || 1 }
    : { type: "movie", id, token };
  const raw = await jpost(PLAYER + "/api/embed-links", payload, { Referer: embed, Origin: PLAYER });
  let data = null;
  try { data = JSON.parse(raw); } catch { return []; }
  // Peli: { sources:[{url,version,...}] }. Serie: { tv:{ version, seasons:[{season_number, episodes:[{episode_number, sources}]}] } }
  let sources = [], serieLang = "";
  if (type === "tv" && data && data.tv) {
    serieLang = data.tv.version || "";
    const se = (data.tv.seasons || []).find((s) => Number(s.season_number) === (season || 1));
    const ep = se && (se.episodes || []).find((e) => Number(e.episode_number) === (episode || 1));
    sources = (ep && ep.sources) || [];
  } else {
    sources = (data && data.sources) || [];
  }
  return sources
    .filter((s) => s && s.url && /^https?:\/\//.test(s.url))
    .map((s) => ({ url: String(s.url), lang: mapLang(s.version || serieLang) }));
}
