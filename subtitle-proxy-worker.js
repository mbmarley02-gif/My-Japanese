/**
 * My Japanese - SubtitleDB proxy for Cloudflare Workers
 * Deploy this file as a Worker. It does not alter index(9).html.
 *
 * GET /lookup?imdb=tt0434665&season=12&episode=7&lang=ja
 */
const API = "https://api.thesubtitledb.org";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      "cache-control": "no-store"
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Content-Type",
          "access-control-max-age": "86400"
        }
      });
    }

    if (request.method !== "GET") return json({ error: "Use GET." }, 405);
    if (url.pathname !== "/lookup") {
      return json({ error: "Not found. Use /lookup." }, 404);
    }

    const rawImdb = (url.searchParams.get("imdb") || "").trim();
    const imdb = rawImdb.startsWith("tt") ? rawImdb : "tt" + rawImdb;
    const season = Number(url.searchParams.get("season"));
    const episode = Number(url.searchParams.get("episode"));
    const lang = (url.searchParams.get("lang") || "ja").trim().toLowerCase();

    if (!/^tt\d{7,10}$/.test(imdb)) return json({ error: "IMDb ID must look like tt0434665." }, 400);
    if (!Number.isInteger(season) || season < 0 || season > 1000) return json({ error: "Invalid season." }, 400);
    if (!Number.isInteger(episode) || episode < 1 || episode > 10000) return json({ error: "Invalid episode." }, 400);
    if (!/^[a-z]{2,3}$/.test(lang)) return json({ error: "Invalid language code." }, 400);

    const upstream = new URL(API + "/v1/by-imdb/" + encodeURIComponent(imdb) +
      "/season/" + season + "/episode/" + episode);
    upstream.searchParams.set("lang", lang);
    upstream.searchParams.set("limit", "100");
    upstream.searchParams.set("client", "my-japanese/1.0");

    try {
      const response = await fetch(upstream.toString(), {
        headers: { "accept": "application/json" }
      });
      const body = await response.text();
      let data;
      try { data = JSON.parse(body); }
      catch { data = { upstream_text: body.slice(0, 1200) }; }

      return json({
        ok: response.ok,
        upstream_status: response.status,
        request: { imdb, season, episode, lang },
        data
      }, response.ok ? 200 : 502);
    } catch (error) {
      return json({
        error: "Worker could not reach SubtitleDB.",
        detail: String(error && error.message ? error.message : error)
      }, 502);
    }
  }
};
