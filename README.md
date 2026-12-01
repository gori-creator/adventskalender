# Adventskalender

Ein animierter Adventskalender als Web-App, die man auf den Homescreen legen kann.
Jeden Tag um 0:00 Uhr (deutsche Zeit) geht ein neues Türchen auf. Drin können Texte, Bilder,
Videos und Audios bzw. Sprachnachrichten sein.

- **`index.html`**: der Kalender für sie
- **`edit.html`**: dein Editor (mit Login). Hier befüllst und änderst du Türchen, und zwar bis zu dem Moment, in dem sie aufgehen.

Spicken geht nicht: Der Server (Supabase) gibt Inhalte und Dateien eines Türchens erst ab 0:00 Uhr
des jeweiligen Tages heraus. Im Editor siehst du außerdem, wann sie ein Türchen geöffnet hat ♥.

## Einrichtung (ca. 10 Minuten)

### 1. Supabase
1. Auf [supabase.com](https://supabase.com) kostenlos ein neues Projekt anlegen (Region: Frankfurt).
2. **SQL Editor** öffnen, den Inhalt von `supabase/setup.sql` einfügen und auf **Run** klicken.
3. **Authentication → Users → Add user → Create new user**: deine E-Mail und ein Passwort eintragen,
   „Auto Confirm User“ anhaken.
4. Im **SQL Editor** noch einmal ausführen:
   ```sql
   insert into public.admins (user_id) select id from auth.users on conflict do nothing;
   ```
5. **Authentication → Sign In / Providers**: „Allow new users to sign up“ **ausschalten**.
6. **Project Settings → API**: die *Project URL* und den *Publishable key* (oder den alten *anon public* key)
   in `js/config.js` eintragen. Diese beiden Werte dürfen öffentlich sein, geschützt wird über die Datenbankregeln.

### 2. Online stellen (GitHub Pages)
Repo pushen, dann **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**.
Nach etwa einer Minute ist der Kalender unter `https://<user>.github.io/<repo>/` erreichbar
und der Editor unter `…/edit.html`.

### 3. Auf den Homescreen
- **iPhone (Safari):** Teilen → „Zum Home-Bildschirm“
- **Android (Chrome):** ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“

## Hinweise
- **Dateigröße:** Im Free-Plan sind max. 50 MB pro Datei erlaubt. Fotos werden automatisch verkleinert.
  Videos am besten kurz halten oder in 720p/1080p exportieren.
- **Videos vom iPhone** (.mov) laufen auf iPhones problemlos. Falls sie Android nutzt, lieber als MP4 exportieren.
- **Selbst testen:** Wenn du den Kalender auf deinem Handy öffnest und dabei im Editor eingeloggt bist,
  zählt das nicht als „von ihr geöffnet“. Falls doch mal was falsch markiert ist: im Editor auf „zurücksetzen“ tippen.
- **Demo:** Solange `js/config.js` leer ist, läuft alles im Demo-Modus. Mit `?today=7` an der URL lässt sich ein Tag simulieren.
- **Lokal starten:** `python3 -m http.server` im Ordner, dann http://localhost:8000

## Geschichte „Nussknacker und Mäusekönig“
Im Ordner `story/` liegt eine Vorlesefassung nach E. T. A. Hoffmann in 24 Kapiteln
(`nussknacker.md` zum Lesen, `nussknacker.json` für den Import). Im Editor gibt es dafür den Knopf
**„Geschichte einfügen“**: Er legt jedes Kapitel als Text-Block an den Anfang des jeweiligen Türchens.
Bereits vorhandene Inhalte und Überschriften bleiben erhalten.
