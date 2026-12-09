import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { supabase } from "@/lib/supabase";

type CrawledPage = {
  url: string;
  titel: string;
  meta_beschreibung: string;
  h1: string;
  ueberschriften: string[];
  text: string;
  linksGefunden: number;
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const startUrlRaw = typeof body?.url === "string" ? body.url.trim() : "";
    const kundeId =
      typeof body?.kunde_id === "string" ? body.kunde_id.trim() : "";
    const maxPages =
      typeof body?.maxPages === "number" && body.maxPages > 0
        ? Math.min(body.maxPages, 50)
        : 15;

    if (!startUrlRaw) {
      return NextResponse.json(
        { error: "Bitte eine gültige URL angeben." },
        { status: 400 }
      );
    }

    let startUrl: URL;
    try {
      startUrl = new URL(startUrlRaw);
    } catch {
      return NextResponse.json(
        { error: "Ungültiges URL-Format (z. B. https://example.com)." },
        { status: 400 }
      );
    }

    const visited = new Set<string>();
    const queue: string[] = [startUrl.toString()];
    const results: CrawledPage[] = [];

    while (queue.length > 0 && results.length < maxPages) {
      const currentUrlStr = queue.shift()!;
      if (visited.has(currentUrlStr)) continue;
      visited.add(currentUrlStr);

      try {
        const response = await fetch(currentUrlStr, {
          headers: {
            "User-Agent": "SEO-Blog-Werkstatt-Crawler/1.0",
          },
          signal: AbortSignal.timeout(8000),
        });

        const contentType = response.headers.get("content-type") || "";
        if (!response.ok || !contentType.includes("text/html")) {
          continue;
        }

        const html = await response.text();
        const $ = cheerio.load(html);

        $("script, style, noscript, svg").remove();

        const titel = $("title").first().text().trim();
        const meta_beschreibung =
          $('meta[name="description"]').attr("content")?.trim() || "";
        const h1 = $("h1").first().text().trim();

        const ueberschriften: string[] = [];
        $("h1, h2, h3").each((_, el) => {
          const heading = $(el).text().replace(/\s+/g, " ").trim();
          if (heading) {
            ueberschriften.push(heading);
          }
        });

        const rawText = $("main").text().trim() || $("body").text().trim();
        const text = rawText.replace(/\s+/g, " ").trim();

        const discoveredInternalLinks: string[] = [];
        $("a[href]").each((_, el) => {
          const href = $(el).attr("href");
          if (!href) return;

          try {
            const resolved = new URL(href, currentUrlStr);
            if (
              resolved.origin === startUrl.origin &&
              (resolved.protocol === "http:" || resolved.protocol === "https:")
            ) {
              resolved.hash = "";
              const cleanUrl = resolved.toString();
              discoveredInternalLinks.push(cleanUrl);
              if (!visited.has(cleanUrl) && !queue.includes(cleanUrl)) {
                queue.push(cleanUrl);
              }
            }
          } catch {}
        });

        results.push({
          url: currentUrlStr,
          titel,
          meta_beschreibung,
          h1,
          ueberschriften,
          text: text.slice(0, 1000),
          linksGefunden: discoveredInternalLinks.length,
        });
      } catch {
        continue;
      }
    }

    let gespeichert = false;

    if (kundeId && results.length > 0) {
      const rows = results.map((page) => ({
        kunde_id: kundeId,
        url: page.url,
        titel: page.titel,
        ueberschriften: page.ueberschriften,
        text: page.text,
        gecrawlt_am: new Date().toISOString(),
      }));

      const { error: dbError } = await supabase
        .from("crawl_seiten")
        .insert(rows);

      if (dbError) {
        console.error("Supabase-Fehler beim Speichern:", dbError);
        return NextResponse.json(
          {
            error: `Crawl erfolgreich, aber Speichern in Supabase fehlgeschlagen: ${dbError.message}`,
          },
          { status: 500 }
        );
      }

      gespeichert = true;
    }

    return NextResponse.json({
      success: true,
      startUrl: startUrl.toString(),
      anzahlSeiten: results.length,
      gespeichert,
      seiten: results,
    });
  } catch (err) {
    console.error("Crawler-Fehler:", err);
    return NextResponse.json(
      { error: "Unerwarteter Fehler beim Crawlen." },
      { status: 500 }
    );
  }
}