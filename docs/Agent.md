# Soll-Ist-Analyse & Arbeitspakete bis zum Sprintwechsel (23.12.2026)

**Stand der Analyse:** 16.12.2026  
**Zieltermin:** 23.12.2026 (Sprintwechsel)  
**Grundlage:** Abgleich von `/docs` (`Anforderungen.md`, `Fachkonzept.md`, `SolutionDesign.md`, `Risiko.md`, `StakeholderAnalyse.md`, `Entscheidung_Cloudflare.md`, `Arbeiten_mit_KI.md`, `KRUGAblauf.bpmn`, `ERD.png`), `supabase/` sowie dem aktuellen Quellcode in `tool/` und `testseite/`.

---

## 1. Soll-Ist-Abgleich

### 1.1 Bereits umgesetzt (Ist-Zustand)

- **Datenbank-Schema & Storage (`supabase/`):**
  - Initiale Migration `supabase/migrations/20261104101403_init_schema.sql` mit allen 6 produktiven Tabellen (`kunden`, `crawl_seiten`, `suchbegriffe`, `vorlagen`, `beitraege`, `bilder`), SEO-CHECK-Constraints (`titel <= 100`, `meta_titel <= 60`, `meta_beschreibung <= 160`), Status-Constraints (`entwurf`, `veroeffentlicht`, `offline`), Unique-Constraints, RLS-Policies sowie dem öffentlichen Storage-Bucket `blog-images`.
  - `supabase/seed.sql` mit Start-Vorlage (`Ratgeber Standard (Version 1)`).
- **Tool-Basis, Auth & Kundenverwaltung (`tool/`):**
  - Next.js 16 + TypeScript App mit zentralem Supabase-Client (`tool/src/lib/supabase.ts`).
  - Inline-Login/Logout via Supabase Auth im Header von `tool/src/app/page.tsx`.
  - Kunden anlegen (`name`, `url`), auflisten, durchsuchen und löschen in der Tabelle `kunden`.
- **Basis-Web-Crawler (`tool/`):**
  - Cheerio-basierter Crawler in `tool/src/app/api/crawl/route.ts` (extrahiert `title`, `meta description`, `h1`, `h1–h3`, Fließtext, interne Links; Hard-Limit max. 50 Seiten).
  - Anzeige der Crawl-Ergebnisse in `tool/src/app/page.tsx` und clientseitiges Speichern in `crawl_seiten`.
- **Testseite-Basispräsenz & Cloudflare-Hosting (`testseite/`):**
  - Vollständige Firmen-Basispräsenz für den fiktiven Betrieb *„Malerei Beispiel“* (`testseite/src/data/betrieb.ts`) mit Startseite (`/`), dynamischen Leistungsseiten (`/leistungen/[slug]`), Über uns (`/ueber-uns`), Kontakt (`/kontakt`) und statischem Blog-Platzhalter (`/blog`).
  - Cloudflare-Deployment via `@opennextjs/cloudflare` und `wrangler.jsonc` eingerichtet und live erreichbar.

### 1.2 Noch offen / Abweichungen gegenüber `/docs`

- **Etappe 1 (Crawler, Sicherheit & Architektur-Lücken):**
  - **Crawler:** Keine `robots.txt`-Prüfung und kein Rate-Limiting (max. 1 Anfrage/Sekunde) in `tool/src/app/api/crawl/route.ts`.
  - **Schema-Bug & Datenverlust:** `tool/src/app/api/crawl/route.ts` versucht serverseitig nicht existierende Spalten (`ueberschriften`, `text`, `gecrawlt_am`) ohne User-Session in `crawl_seiten` zu schreiben; das clientseitige Speichern in `tool/src/app/page.tsx` verwirft dafür `h1`, `ueberschriften` und `meta_beschreibung`, schneidet Text bei 1.000 Zeichen ab und erzeugt bei wiederholtem Crawlen Duplikate.
  - **Sicherheit (kritisch):** `docs/Geheim.md` enthält Zugangsdaten/API-Keys im Klartext im Repository (Verstoß gegen `Anforderungen.md` & `Arbeiten_mit_KI.md`). Zudem prüfen API-Routen in `tool/` noch keine Authentifizierung (Risiko unautorisierter API-Kosten auf der Live-URL).
  - **Altlasten & Setup:** Doppelter Supabase-Client (`tool/src/app/lib/supabase.ts`), ungenutzte `tool/src/app/components/AuthGuard.tsx` (zeigt auf gelöschte `/login`-Route), Tippfehler-Route `tool/src/app/api/test-superbase/route.ts`, fehlende `.env.example`-Dateien und fehlende `@opennextjs/cloudflare`-/`wrangler.jsonc`-Konfiguration in `tool/`.
- **Etappe 2 (KI-Unternehmensprofil & Startbegriffe – Gemini Prompt 1):**
  - Komplett offen: Keine Gemini-Integration, kein `zod`, keine API-Route, keine Nutzung von `vorlagen.prompt_1`, `kunden.profil` und `kunden.startbegriffe`, keine Kunden-Detailansicht / Etappen-Führung.
- **Etappe 3 (Automatisierte Keyword-Recherche – Mangools API & Vorfilter):**
  - Komplett offen: Keine Mangools-Anbindung (`/kwfinder/related-keywords`, `/kwfinder/serps`), kein HTTP-429-Handling (`retry_after` vs. Credit-Limit-Abbruch), kein Max-9-Calls-Limit, keine code-seitige Vorfilterung (Volumen < 20, Konkurrenzmarken, Kaufabsicht), keine Speicherung/Auswahl in `suchbegriffe`.
- **Etappe 4 (KI-Beitrags- & Bildgenerierung – Gemini Prompt 2 + WebP-Pipeline):**
  - Komplett offen: Keine Blog-Generierung im 5-Block-Schema (`ueberschrift`, `absatz`, `bild`, `liste`, `faq`) auf österreichischem Deutsch ohne Halluzinationen, keine `zod`-Validierung inkl. 1x Auto-Retry, keine Symbolbild-Generierung, keine WebP-Konvertierung in `800px` und `1600px` (`sharp` / Cloudflare-kompatible Verarbeitung), kein Upload in `blog-images` und keine Speicherung in `beitraege` / `bilder`.
- **Etappe 5 (Block-Inhalts-Editor & Freigabe):**
  - Komplett offen: Keine Beitragsübersicht, kein Editor zum Bearbeiten/Verschieben der 5 Block-Typen, kein „Bild neu generieren“, kein Veröffentlichen-/Offline-Workflow (`status`).
- **Testseite (Dynamischer Blog, SEO & Schema.org):**
  - Komplett offen: Kein `@supabase/supabase-js` in `testseite/`, `testseite/src/app/blog/page.tsx` ist ein statischer Platzhalter, Detailseite `testseite/src/app/blog/[slug]/page.tsx` fehlt samt Block-Renderer, dynamischen SEO-Meta-Tags (`meta_titel`, `meta_beschreibung`), responsiven WebP-Bildern (`800px`/`1600px`) und Schema.org-JSON-LD (`FAQPage` / `BlogPosting`).
  - RLS-Prüfung: `anon` hat aktuell keine `SELECT`-Policy auf `bilder` (für veröffentlichte Beiträge).
- **Dokumentation & KI-Konventionen:**
  - `ReadME.md` im Repo-Root enthält nur 2 URLs (es fehlen Node-Version, Startbefehle, Umgebungsvariablen, Migrations-Hinweise); `CLAUDE.md` / `.github/copilot-instructions.md` laut `Arbeiten_mit_KI.md` fehlen noch.

---

## 2. Neue Arbeitspakete bis zum Sprintwechsel (23.12.2026)

> **Empfohlene Arbeitsweise laut `/docs/Arbeiten_mit_KI.md`:** Jedes Arbeitspaket wird in einem eigenen `feature/...`-Branch umgesetzt, lokal + im Cloudflare-Preview getestet und nach 2-stufigem Review (KI + Teammitglied) per Pull Request nach `main` gemergt.

---

### AP 1: Fundament, Sicherheit & regelkonformer Web-Crawler (Etappe 1 abschließen)

- **Fachliche User Story:**  
  Als Content-Manager bei KRUG möchte ich mich sicher im Tool anmelden und Kunden-Websites ressourcenschonend sowie regelkonform (`robots.txt`, max. 1 Anfrage/Sekunde) crawlen lassen, sodass alle relevanten Seiteninhalte (Titel, Überschriften, Meta-Daten, Haupttext) ohne Duplikate dauerhaft beim Kunden gespeichert werden und Unbefugte keine API-Aufrufe auslösen können.

- **Technische Sub-Tasks („huckepack“):**
  - [x] Sicherheitsbereinigung: `docs/Geheim.md` entfernen (und Zugangsdaten/Mangools-Key rotieren) sowie vollständige Vorlagen `tool/.env.example` und `testseite/.env.example` ohne echte Werte anlegen.
  - [x] Altlasten in `tool/` bereinigen: doppelten Client `tool/src/app/lib/supabase.ts` und veraltete `tool/src/app/components/AuthGuard.tsx` entfernen bzw. auf den aktuellen Login-Flow anpassen; Tippfehler-Route `tool/src/app/api/test-superbase/route.ts` bereinigen oder entfernen.
  - [x] Serverseitigen Auth-Helper `tool/src/lib/auth-server.ts` erstellen, der den `Authorization: Bearer <access_token>`-Header gegen Supabase validiert und einen authentifizierten Supabase-Client für API-Routen liefert.
  - [x] Crawler in `tool/src/app/api/crawl/route.ts` härten:
    - [x] Auth-Check über `tool/src/lib/auth-server.ts` erzwingen.
    - [x] `robots.txt`-Abruf und -Auswertung (`Disallow`-Regeln für eigenen User-Agent / `*`) implementieren (`tool/src/lib/robots.ts`) sowie `testseite/public/robots.txt` anlegen.
    - [x] Rate-Limiting / Throttle auf maximal 1 Anfrage pro Sekunde (mind. 1.000 ms Pause zwischen Requests) einbauen.
    - [x] Text-Kürzung sinnvoll anheben (5.000 Zeichen) und `h1`, `ueberschriften` (`h1–h3`), `meta_beschreibung` sowie Haupttext strukturiert in `crawl_seiten.inhalt` speichern (`tool/src/lib/crawl-format.ts`).
    - [x] Schema-Mismatch beheben (nur existierende Spalten `kunde_id`, `url`, `titel`, `inhalt` verwenden) und vor dem Speichern alte `crawl_seiten` des Kunden ersetzen, um Duplikate zu vermeiden.
  - [x] Frontend `tool/src/app/page.tsx` anpassen: Dashboard-Funktionen klar an den Login-Status binden, Bearer-Token an `/api/crawl` übergeben und automatisches + duplikatfreies Speichern integrieren.
  - [x] Cloudflare-Build-Setup für `tool/` angleichen (`tool/package.json` um `@opennextjs/cloudflare` und `wrangler` erweitern; `tool/open-next.config.ts`, `tool/wrangler.jsonc`, `tool/public/_headers` und `tool/cloudflare-env.d.ts` anlegen).

- **Akzeptanzkriterium:**
  - **Lokal:** Ohne Login liefert `POST /api/crawl` HTTP `401`. Nach Login crawlt das Tool `http://localhost:3001` (oder die Live-Testseite) mit messbarem Abstand von >= 1 s pro Request, respektiert Disallow-Regeln einer `robots.txt`, speichert die Seiten ohne Schemafehler in `crawl_seiten` und erzeugt bei erneutem Crawl desselben Kunden keine Duplikate. `npm run build` (und `npm run preview`) in `tool/` laufen fehlerfrei durch.
  - **Live:** Auf `https://4a-tool-fuer-content-generierung.thalhammern23076.workers.dev/` ist der Login aktiv, unauthentifizierte API-Aufrufe werden abgewiesen und ein Crawl der Live-Testseite (`https://4a-tool-fuer-content-generierung-testsite.thalhammern23076.workers.dev/`) wird sauber in Supabase persistiert. `docs/Geheim.md` existiert nicht mehr im Branch/Repo.

---

### AP 2: Kunden-Workspace & KI-Unternehmensprofil (Etappe 2 – Gemini Prompt 1)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich aus den gecrawlten Website-Inhalten eines Kunden per Klick automatisch ein faktenbasiertes Unternehmensprofil (Zielgruppe, Leistungen, Region, Tonalität) sowie passende SEO-Startbegriffe auf österreichischem Deutsch erstellen, prüfen und bei Bedarf anpassen können.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Gemini-SDK (`@google/genai`) und `zod` in `tool/package.json` einbinden; `GEMINI_API_KEY` in `tool/.env.example` dokumentieren.
  - [ ] Zentrale Schemas & Typen in `tool/src/lib/schemas.ts` definieren (`KundenProfilSchema` inkl. `startbegriffe: string[]` mit sinnvollen Grenzen).
  - [ ] Wiederverwendbaren Gemini-Wrapper `tool/src/lib/gemini.ts` erstellen: strukturierte JSON-Antworten, strenge System-Instruction (*österreichisches Deutsch, striktes Verbot erfundener Fakten/Preise/Auszeichnungen*), `zod`-Validierung und automatischer Retry (maximal 1 Wiederholungsversuch bei ungültigem JSON).
  - [ ] API-Route `tool/src/app/api/profile/route.ts` (geschützt via `auth-server.ts`) implementieren: lädt `crawl_seiten` des Kunden und `prompt_1` aus `vorlagen`, ruft Gemini auf und speichert das validierte Ergebnis in `kunden.profil` und `kunden.startbegriffe`.
  - [ ] Kunden-Detailseite `tool/src/app/kunden/[id]/page.tsx` mit klarer 5-Etappen-Navigation (1. Crawl -> 2. Profil -> 3. Keywords -> 4. Beitrag -> 5. Editor) anlegen und von der Kundenübersicht (`tool/src/app/page.tsx`) verlinken.
  - [ ] UI-Komponente `tool/src/components/ProfilSection.tsx` für Etappe 2 erstellen: Button „Firmenprofil erstellen/aktualisieren“, übersichtliche Darstellung des Profils sowie Bearbeiten/Speichern der `startbegriffe` in Supabase.

- **Akzeptanzkriterium:**
  - **Lokal:** Für den angelegten Kunden *„Malerei Beispiel“* werden die gespeicherten `crawl_seiten` über `POST /api/profile` verarbeitet. In Supabase sind `kunden.profil` und `kunden.startbegriffe` mit validem JSON befüllt; die Inhalte enthalten ausschließlich Fakten der Website (z. B. Wels, Innenanstrich, Fassadenanstrich, Tapezieren – keine erfundenen Preise). Ein künstlich provozierter JSON-Validierungsfehler löst genau 1 automatischen Retry aus.
  - **Live:** Im Live-Tool öffnet ein Klick auf den Kunden die Detailseite `/kunden/[id]`; Profil und Startbegriffe werden live über Gemini generiert, nach Reload persistent aus Supabase geladen und lassen sich manuell nachbearbeiten.

---

### AP 3: Automatisierte Keyword-Recherche & Vorfilterung (Etappe 3 – Mangools API)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich auf Basis der Startbegriffe eines Kunden automatisch verwandte Keywords samt Suchvolumen und Schwierigkeit über Mangools abrufen, wobei unpassende oder zu schwache Begriffe automatisch aussortiert werden und das API-Budget streng geschützt bleibt, damit ich direkt das vielversprechendste Keyword für den nächsten Blogbeitrag auswählen kann.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `MANGOOLS_API_KEY` (und ggf. Region/Sprache für Österreich: `location_id` / `language_id`) in `tool/.env.example` dokumentieren.
  - [ ] Reine, testbare Filter-Logik in `tool/src/lib/keyword-filter.ts` implementieren:
    - [ ] Aussortieren von Keywords mit Suchvolumen `< 20`.
    - [ ] Aussortieren offensichtlicher Konkurrenzmarken / fremder Firmennamen sowie unpassender transaktionaler/irrelevanter Begriffe (konfigurierbare Ausschlussregeln + Kundenkontext).
    - [ ] Deduplizierung und Ranking nach Potenzial (Suchvolumen vs. Schwierigkeit).
  - [ ] Mangools-API-Client in `tool/src/lib/mangools.ts` für `/kwfinder/related-keywords` (und optional `/kwfinder/serps` für die Top-Kandidaten) implementieren:
    - [ ] Hard-Limit auf maximal **9 API-Aufrufe pro Durchlauf** (Budgetschutz laut `Risiko.md`).
    - [ ] HTTP-`429`-Behandlung: Bei Rate-Limit automatische Warteschleife anhand von `retry_after`; bei Credit-Limit sofortiger harter Abbruch mit klarer Fehlermeldung fürs UI.
  - [ ] API-Route `tool/src/app/api/keywords/route.ts` (authentifiziert) erstellen: liest `kunden.startbegriffe` & `kunden.profil`, ruft `mangools.ts` auf, filtert über `keyword-filter.ts`, speichert Ergebnisse per Upsert in `suchbegriffe` (`unique(kunde_id, begriff)`) und liefert Filter-Statistiken zurück.
  - [ ] UI-Komponente `tool/src/components/KeywordSection.tsx` in `tool/src/app/kunden/[id]/page.tsx` einbinden: Button „Keywords recherchieren“, sortierbare Tabelle (`begriff`, `suchvolumen`, `schwierigkeit`), Anzeige verworfener Begriffe/API-Aufrufzähler sowie Auswahl-Funktion (`ausgewaehlt = true` in `suchbegriffe`).

- **Akzeptanzkriterium:**
  - **Lokal:** Ein Durchlauf für *„Malerei Beispiel“* führt nachweislich maximal 9 Mangools-API-Requests aus, filtert alle Begriffe mit `suchvolumen < 20` und Konkurrenzbegriffe aus und speichert die verbleibenden Keywords per Upsert in `suchbegriffe`. Ein simulierter HTTP-429-Rate-Limit-Response wartet `retry_after` ab; ein simuliertes Credit-Limit bricht sofort ab und zeigt eine verständliche Fehlermeldung im UI.
  - **Live:** Im Live-Tool werden für einen Kunden echte Mangools-Daten geladen, in der Tabelle nach Suchvolumen/Schwierigkeit angezeigt und die Auswahl eines Ziel-Keywords bleibt nach Neuladen der Seite erhalten.

---

### AP 4: KI-Beitragsgenerierung im strikten 5-Block-Schema (Etappe 4a – Gemini Prompt 2)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich für ein ausgewähltes Keyword per Klick einen vollständigen, faktengetreuen SEO-Blogbeitrag auf österreichischem Deutsch erzeugen lassen, der strikt aus den fünf erlaubten Inhaltsblöcken (Überschrift, Absatz, Bildplatzhalter mit Bildbeschreibung, Liste, FAQ) besteht und als Entwurf gespeichert wird.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Striktes Blog-Schema in `tool/src/lib/schemas.ts` mit `zod` definieren:
    - [ ] Metadaten exakt passend zu den DB-Constraints: `titel` (<= 100 Zeichen), `meta_titel` (<= 60 Zeichen), `meta_beschreibung` (<= 160 Zeichen), URL-sicherer `slug`.
    - [ ] Diskriminierte Union für `inhalt`-Blöcke – ausschließlich: `ueberschrift` (`ebene: 2 | 3`, `text`), `absatz` (`text`), `bild` (`prompt`, `alt`, optional `url_800`, `url_1600`, `bild_id`), `liste` (`stil: 'bullet' | 'nummeriert'`, `eintraege: string[]`), `faq` (`eintraege: { frage: string; antwort: string }[]`).
  - [ ] Slug-Generator & Eindeutigkeits-Helper in `tool/src/lib/slug.ts` erstellen (Umlaute `ä/ö/ü/ß` sauber normalisieren, Kollisionsprüfung gegen `beitraege(kunde_id, slug)`).
  - [ ] API-Route `tool/src/app/api/generate-post/route.ts` (authentifiziert) implementieren:
    - [ ] Lädt Kunde (`profil`), gespeicherte Crawl-Fakten, Ziel-Keyword (`suchbegriffe`) sowie `prompt_2` & `wireframe` aus `vorlagen`.
    - [ ] Ruft Gemini via `tool/src/lib/gemini.ts` auf (österreichisches Deutsch, keine erfundenen Fakten/Preise/Auszeichnungen, `zod`-Validierung + 1x Auto-Retry).
    - [ ] Speichert Beitrag mit `status = 'entwurf'` in `beitraege` (inkl. sauberer Behandlung des `unique(suchbegriff_id)`-Constraints beim Neu-Generieren/Überschreiben eines Entwurfs gemäß `KRUGAblauf.bpmn`).
  - [ ] Beitragsübersicht & Generierungs-Trigger in `tool/src/components/BeitraegeSection.tsx` (eingebunden in `tool/src/app/kunden/[id]/page.tsx`) umsetzen: Status-Badges (`entwurf`, `veroeffentlicht`, `offline`), Button „Beitrag generieren“ für das gewählte Keyword und Link zum Editor.

- **Akzeptanzkriterium:**
  - **Lokal:** Nach Auswahl eines Keywords erzeugt `POST /api/generate-post` einen gültigen Datensatz in `beitraege` mit `status = 'entwurf'`. Alle Längen-Checks (`titel <= 100`, `meta_titel <= 60`, `meta_beschreibung <= 160`) sind erfüllt; `inhalt` enthält ausschließlich die 5 erlaubten Block-Typen inkl. mindestens eines `faq`- und `bild`-Blocks; der Text ist in österreichischem Deutsch verfasst und erfindet keine Betriebsdaten.
  - **Live:** Auf der Live-Tool-URL lässt sich für *„Malerei Beispiel“* ein kompletter Entwurf generieren, in der Kunden-Übersicht anzeigen und bei Bedarf neu generieren, ohne dass Timeouts oder DB-Constraint-Fehler auftreten.

---

### AP 5: KI-Bildgenerierung, WebP-Pipeline (800px & 1600px) & Supabase Storage (Etappe 4b)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich, dass zu den Bildbeschreibungen meines Blogbeitrags automatisch passende Symbolbilder erzeugt, platzsparend als WebP in 800 px und 1600 px gespeichert und direkt im Beitrag verknüpft werden – und dass ich einzelne Bilder bei Nichtgefallen gezielt neu generieren lassen kann.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Bildverarbeitung (`sharp` für Node.js + Edge/Cloudflare-Kompatibilitätsstrategie, z. B. WebP-Encoder/Cloudflare-Images-Fallback prüfen, da native `sharp`-Binaries nicht direkt im Cloudflare-Worker laufen) dokumentieren und in `tool/src/lib/image-processing.ts` kapseln, sodass exakt zwei WebP-Dateien (`800px` und `1600px` Breite) entstehen.
  - [ ] Bildgenerierung über die Gemini API (Image Generation / Imagen) in `tool/src/lib/gemini-image.ts` implementieren, inkl. Fehlerbehandlung und max. 1 Retry.
  - [ ] API-Route `tool/src/app/api/generate-image/route.ts` (authentifiziert) erstellen:
    - [ ] Nimmt `beitrag_id`, `block_index` (oder `block_id`) und `prompt` entgegen.
    - [ ] Erzeugt das Symbolbild, konvertiert in WebP (`800px` und `1600px`) und lädt beide Varianten in den Supabase Storage Bucket `blog-images` unter sauberem Pfad (`<kunde_id>/<beitrag_id>/<uuid>-800.webp` & `-1600.webp`) hoch.
    - [ ] Legt die zwei Einträge in der Tabelle `bilder` (`beitrag_id`, `storage_pfad`, `breite`, `format: 'webp'`) an und aktualisiert die URLs (`url_800`, `url_1600`) im entsprechenden `bild`-Block von `beitraege.inhalt`.
  - [ ] Automatischen/angeleiteten Bild-Generierungsschritt im UI nach der Texterstellung sowie einen „Bild neu generieren“-Trigger vorbereiten (um Worker-Timeouts bei mehreren Bildern zu vermeiden, pro Bild als eigener Request).
  - [ ] Supabase-Migration `supabase/migrations/<timestamp>_bilder_public_read.sql` ergänzen, damit `anon` (Testseite) Metadaten aus `bilder` für veröffentlichte Beiträge lesen darf (falls benötigt).

- **Akzeptanzkriterium:**
  - **Lokal:** Ein Aufruf von `POST /api/generate-image` erzeugt ein thematisch passendes Symbolbild, legt zwei `.webp`-Dateien (800 px und 1600 px Breite) im Bucket `blog-images` ab, trägt beide in der Tabelle `bilder` ein und aktualisiert den `bild`-Block in `beitraege.inhalt`. Beide WebP-URLs lassen sich im Browser ohne Login öffnen.
  - **Live:** Im Live-Tool auf Cloudflare Workers lassen sich Bilder ohne Runtime-Crash (insb. ohne Native-Binary-Fehler) generieren und neu generieren; die erzeugten WebP-Bilder werden im Tool-Preview sofort sichtbar.

---

### AP 6: Block-Inhalts-Editor & Freigabe-Workflow (Etappe 5)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich jeden generierten Blogbeitrag vor der Veröffentlichung in einem übersichtlichen Block-Editor prüfen, Texte, Listen, FAQs und SEO-Metadaten korrigieren, Blöcke umsortieren, Bilder neu erzeugen lassen und den Beitrag per Klick veröffentlichen oder wieder offline nehmen.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Editor-Route `tool/src/app/kunden/[id]/beitraege/[beitragId]/page.tsx` anlegen (lädt Beitrag + zugehörige Bilder aus Supabase).
  - [ ] Metadaten-Formular `tool/src/components/editor/MetaEditor.tsx` erstellen: Bearbeitung von `titel`, `slug`, `meta_titel`, `meta_beschreibung` mit Live-Zeichenzählern und Warnung/Sperre bei Überschreitung der DB-Limits (`100` / `60` / `160`).
  - [ ] Block-Editor `tool/src/components/editor/BlockEditor.tsx` für alle 5 Block-Typen umsetzen:
    - [ ] Inline-Bearbeitung für `ueberschrift` (H2/H3 + Text), `absatz`, `liste` (Einträge hinzufügen/löschen/bearbeiten), `faq` (Frage/Antwort-Paare hinzufügen/löschen/bearbeiten) und `bild` (Vorschau, Alt-Text, Bild-Prompt bearbeiten + Button „Bild neu generieren“ über `/api/generate-image`).
    - [ ] Blöcke verschieben (Nach oben / Nach unten), neuen Block (aus den 5 erlaubten Typen) einfügen und Block löschen.
  - [ ] Freigabe- & Speicherleiste implementieren:
    - [ ] „Entwurf speichern“ (validiert vor dem Update gegen `zod`-Schema aus `tool/src/lib/schemas.ts`).
    - [ ] „Veröffentlichen“ (`status = 'veroeffentlicht'`), „Offline nehmen“ (`status = 'offline'`) und „Neu generieren“ (BPMN-Schleife mit Sicherheitsabfrage).
    - [ ] Direktlink zur Live-Vorschau auf der Testseite (`/blog/<slug>`), sobald `status === 'veroeffentlicht'`.

- **Akzeptanzkriterium:**
  - **Lokal:** Im Editor lassen sich alle 5 Block-Typen bearbeiten, umsortieren, hinzufügen und löschen; Zeichenlimits verhindern ungültige DB-Updates; „Bild neu generieren“ tauscht das Bild sichtbar aus; ein Klick auf „Veröffentlichen“ setzt `beitraege.status` in Supabase auf `'veroeffentlicht'`, ein Klick auf „Offline nehmen“ auf `'offline'`.
  - **Live:** Ein im Live-Tool bearbeiteter und veröffentlichter Beitrag speichert alle Block-Änderungen persistent in Supabase (bleiben nach Reload identisch) und ändert den Status zuverlässig.

---

### AP 7: Dynamische Blog-Anbindung auf der Testseite, SEO/Schema.org & Abnahme-Doku

- **Fachliche User Story:**  
  Als Website-Besucher und für Suchmaschinen möchte ich alle im Tool freigegebenen Blogbeiträge sofort und ohne Verzögerung auf der Firmen-Testseite lesen können – sauber formatiert mit responsiven WebP-Bildern, korrekten SEO-Meta-Tags und strukturierten Schema.org-FAQ-Daten –, während Entwürfe und offline gesetzte Beiträge strikt verborgen bleiben.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `@supabase/supabase-js` in `testseite/package.json` installieren; Supabase-Client `testseite/src/lib/supabase.ts` und `testseite/.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, optional `NEXT_PUBLIC_KUNDE_ID`) anlegen.
  - [ ] Blog-Übersicht `testseite/src/app/blog/page.tsx` dynamisch anbinden (`export const dynamic = "force-dynamic"`): lädt bei jedem Seitenaufruf echtzeit alle `beitraege` mit `status = 'veroeffentlicht'` (neueste zuerst) aus Supabase und verlinkt auf `/blog/[slug]`.
  - [ ] Beitrags-Detailseite `testseite/src/app/blog/[slug]/page.tsx` (`export const dynamic = "force-dynamic"`) erstellen:
    - [ ] Lädt Beitrag anhand `slug` + `status = 'veroeffentlicht'`; bei unbekanntem Slug oder Status `entwurf`/`offline` wird `notFound()` (HTTP 404) ausgelöst.
    - [ ] Implementiert `generateMetadata` mit `title: beitrag.meta_titel` und `description: beitrag.meta_beschreibung`.
    - [ ] Erstellt Block-Renderer `testseite/src/components/BlogBlockRenderer.tsx`, der alle 5 Block-Typen (`ueberschrift`, `absatz`, `bild` mit responsivem `srcSet` für `800px`/`1600px` WebP + `alt`, `liste`, `faq`) semantisch sauber in HTML rendert.
    - [ ] Gibt gültiges **Schema.org JSON-LD** (`<script type="application/ld+json">`) für `FAQPage` (aus allen `faq`-Blöcken) sowie `BlogPosting` aus.
  - [ ] Projektdokumentation & Team-Konventionen finalisieren:
    - [ ] `ReadME.md` im Repo-Root vollständig ausarbeiten (Projektübersicht, Node.js-Version, Einrichtung mit leerem Supabase-Projekt & Migrationen, alle Umgebungsvariablen, Start-/Build-/Deploy-Befehle für `tool/` und `testseite/`, Live-URLs).
    - [ ] Projektregeln für KI-Assistenten (`CLAUDE.md` / `.github/copilot-instructions.md` gemäß `docs/Arbeiten_mit_KI.md`) anlegen und `docs/SolutionDesign.md` (Tabellenanzahl) kurz glattziehen.

- **Akzeptanzkriterium:**
  - **Lokal:** Ein im lokalen Tool auf `entwurf` stehender Beitrag erscheint **nicht** unter `/blog` und liefert unter `/blog/<slug>` HTTP `404`. Sobald er im Tool auf `veroeffentlicht` gestellt wird, erscheint er nach einem einfachen Browser-Reload sofort auf `http://localhost:3001/blog` und `/blog/<slug>`. Im Seitenquelltext sind `<title>`, `<meta name="description">`, `<img srcset="...800... 800w, ...1600... 1600w">` und ein gültiges `<script type="application/ld+json">` mit `"@type": "FAQPage"` enthalten. `npm run preview` in `testseite/` läuft fehlerfrei.
  - **Live:** Kompletter End-to-End-Durchlauf auf den Live-Cloudflare-URLs: *Malerei Beispiel* im Tool crawlen -> Profil erstellen -> Keywords abrufen -> Beitrag + WebP-Bilder generieren -> im Editor prüfen & veröffentlichen -> sofortiger Abruf auf `https://4a-tool-fuer-content-generierung-testsite.thalhammern23076.workers.dev/blog` und `/blog/<slug>` (und Prüfung der FAQ-Strukturdaten z. B. im Schema Markup Validator).

---

## 3. Empfohlener Zeitplan bis 23.12.2026

| Zeitraum | Arbeitspaket | Fokus / Meilenstein |
| :--- | :--- | :--- |
| **16.–17.12.** | **AP 1** | Sicherheit (`Geheim.md`, Auth-Check), `robots.txt` + Rate-Limit im Crawler, Cloudflare-Setup `tool/` |
| **17.–18.12.** | **AP 2** | Kunden-Detailansicht, Gemini-Wrapper (`zod` + Retry), Firmenprofil & Startbegriffe |
| **18.–19.12.** | **AP 3** | Mangools-Client (429/Credit-Limit/Max 9 Calls), Vorfilterung, Keyword-Auswahl |
| **19.–20.12.** | **AP 4** | Gemini Prompt 2 (5-Block-Schema, österr. Deutsch), Entwurf-Speicherung |
| **20.–21.12.** | **AP 5** | Symbolbild-Generierung, WebP 800px/1600px, Upload in `blog-images` & `bilder` |
| **21.–22.12.** | **AP 6** | Block-Editor (5 Typen bearbeiten/verschieben), Bild neu generieren, Freigabe-Workflow |
| **22.–23.12.** | **AP 7** | Dynamischer Blog auf `testseite/` (Echtzeit, SEO-Tags, Schema.org FAQ), `ReadME.md` & E2E-Abnahme |
