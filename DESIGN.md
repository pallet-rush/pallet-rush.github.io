# Pallet Rush – Design-Dokument

Stand: 10.12.2026 · Version 1.0.0
Autor: Nino Bernhardt · Technik: Claude Code

Dieses Dokument hält alle abgestimmten Entscheidungen fest. Bei Änderungen
wird es mitgepflegt.

---

## 1. Kurzbeschreibung

Pallet Rush ist ein Stau- und Lade-Rätsel für das Handy. Auf einem Logistikhof
stehen farbige LKWs dicht an dicht. Der Spieler tippt LKWs an, die dann
vorwärts aus dem Stau fahren, aber nur wenn der Weg frei ist. Jeder LKW, der
rauskommt, fährt über die Ringstraße und parkt rückwärts an einer der 4
**Laderampen**. Aus der Halle kommt eine lange **Schlange farbiger Paletten**
über zwei Zulieferbänder und ein rundes Förderband. Unten im U liegen drei
**Ausgabeplätze** (links, Mitte, rechts) mit je einem Block aus 4 Paletten.
Diese drei Blöcke können verladen werden, jeder nur in einen LKW derselben
Farbe. Ist ein LKW voll, fährt er ab und die Rampe wird frei.

Das Spielprinzip entspricht dem bekannten Genre-Vorbild. Name, Grafik, Sounds,
Level und Optik sind vollständig eigenständig, es werden keine fremden
Inhalte übernommen.

## 2. Grundregeln

| Regel | Festlegung |
|---|---|
| Antippen | Der LKW fährt vorwärts in Pfeilrichtung (Fahrerhaus = vorne) aus dem Hof. Ist der Weg durch einen LKW versperrt, fährt er bis an diesen heran, stößt kurz an (der Blocker blinkt) und setzt zurück – so sieht man sofort, wer im Weg steht (ab v0.4.9). Bei anderen Hindernissen ruckelt er nur kurz. |
| Rampe nötig | Ein LKW fährt nur los, wenn eine Rampe frei ist. Sonst kommt der Hinweis „Keine Rampe frei“. |
| Zuglimit | Keins. |
| Beladen | Die Schlange besteht aus Blöcken zu 4 gleichfarbigen Paletten. Die Schlange läuft auf zwei Zulieferbändern (jede Farbgruppe auf einem Band, die nächste Gruppe auf dem anderen). Der linke Ausgabeplatz bekommt nur Blöcke vom linken Band, der rechte nur vom rechten, die Mitte den vordersten wartenden Block beider Bänder (ab v0.6.4; vorher einfach die vordersten 3 Blöcke). Die Blöcke an den Ausgabeplätzen werden jeweils als ganzer Block in einen geparkten LKW gleicher Farbe geladen (vorderster Block zuerst). Passt keiner davon, wartet die Schlange. Bei zwei passenden LKWs bekommt der den Block, dem am wenigsten bis „voll“ fehlt. Ein frei gewordener Ausgabeplatz wird mit dem nächsten Block der Schlange gefüllt. |
| Paletten-Blöcke | Paletten kommen immer in Blöcken zu 4 gleichfarbigen Paletten, die nebeneinander auf dem breiten Band fahren. Alle Ladekapazitäten (8 / 24 / 40) sind Vielfache von 4. Farbgruppen bleiben auf einer Bandseite, die Gruppen wechseln sich links/rechts ab. |
| Schlange | Feste Reihenfolge. Sie kommt aus zwei Hallentoren über gerade Zulieferbänder, die in das runde Förderband münden; beide Spuren treffen sich unten am mittleren Auslauf (seit v0.4.4 ohne Weiche und Ladestation). Man sieht etwa 20 Paletten im Voraus. |
| Abfahrt | Ein voller LKW fährt sofort ab, die Rampe ist frei. |
| Gewonnen | Alle LKWs sind voll beladen abgefahren. |
| Verloren | Alle Rampen sind belegt und keiner der 3 Blöcke an den Ausgabeplätzen passt zu einem geparkten LKW. Dann ist keine Aktion mehr möglich. |
| Undo | Gibt es nicht. |
| Leben | Kein Leben-System. Nach einer Niederlage startet man das Level sofort neu, ohne Wartezeit. |
| Warnung | Keine Einblendung bei „nur noch 1 Rampe frei“ (ab v0.5.2 entfernt, sie hat gestört). Die Niederlage wird nur gemeldet, wenn sie laut Spiellogik wirklich feststeht, also keine falschen Meldungen. |

Die Palettenzahl jeder Farbe entspricht exakt der Ladekapazität aller LKWs
dieser Farbe.

## 3. Fahrzeuge

| Typ | Länge im Hof | Paletten |
|---|---|---|
| Transporter | 2 Felder | 8 |
| LKW | 3 Felder | 24 |
| Sattelzug | 4 Felder | 40 |
| Anhängerzug (ab Welt 6) | 5 Felder | 2 Abteile, je 8, auch zweifarbig |
| Sondertransport (ab Level 301) | 4 Felder | 8 Kunstwerke (schwarzer Tieflader mit Goldrahmen) |

## 4. Rampen

- Immer 4 Rampen (Parkbuchten nebeneinander). Sind alle 4 belegt, kann kein
  weiterer LKW losfahren.
- Bonus „Extra-Rampe“: +1 für den Rest des Levels
- Ein LKW setzt erst rückwärts in die Bucht, wenn sie wirklich frei ist; sonst
  wartet er davor. LKWs fahren nie ineinander.

## 5. Welten und Mechaniken (2000 Level)

Eine Welt umfasst 20 Level (ab v0.6.6; vorher 10 Level je Welt und 30 Welten).
Die Level sind in Abschnitte zu 10 Level gebaut (Fahrplan der Mechaniken: siehe
unten „Mechanik-Fahrplan und Schwierigkeit“). Level 10 und 20 jeder Welt sind Boss-Level. Die erste Begegnung mit einer
Mechanik wird mit einem kurzen Hinweis-Fenster erklärt. Bis Level 300 gibt es
keine Echtzeit-Uhren, alles läuft zug- oder abfahrtsbasiert, damit der Solver
jedes Level garantiert prüfen kann. Einzige Ausnahme ab v0.8.0 sind die
Zeitlevel (siehe Abschnitte 31–100): Die Uhr ist großzügig bemessen, die
Lösbarkeit selbst prüft der Solver wie immer zugbasiert.

### Mechanik-Fahrplan und Schwierigkeit (ab v1.1.0 – gilt für alle 2000 Level)

v1.1.0 hat alle 2000 Level neu erzeugt. Die Unterabschnitte weiter unten
(„Abschnitte 1–10“ … „101–200“) beschreiben die alten Stände; ihre Erklärungen der
Mechaniken gelten weiter, ihre Level-Nummern und Kombinationen nicht mehr.

**Neue Mechanik:** bis Level 100 alle 20 Level, von 101 bis 500 alle 50 Level, ab 501
alle 100 Level. Damit gibt es 27 Mechaniken (Plan: `MECH_SCHEDULE` in
`js/data/levelplan.js`, Erklärfenster: `MECH_INTRO` in `js/main.js`):

| Level | Mechanik | Level | Mechanik | Level | Mechanik |
|---|---|---|---|---|---|
| 21 | Plane | 301 | Sondertransport | 1001 | Kaltstart |
| 41 | Tor | 351 | Kühl-LKW | 1101 | Rolltor |
| 61 | Schranke | 401 | Ampel | 1201 | Zollkontrolle |
| 81 | Eilauftrag | 451 | Konvoi | 1301 | Rampe in Wartung |
| 101 | Anhängerzug | 501 | Chamäleon | 1401 | Pendel-LKW |
| 151 | Kette | 601 | Pause | 1501 | Lackiererei |
| 201 | Kartonpaletten | 701 | Kehrmaschine | 1601 | Farbrampe |
| 251 | Drehscheibe | 801 | Baustelle | 1701 | Panne / Abschleppwagen |
|  |  | 901 | Tankwagen | 1801 | Überbreite |
|  |  |  |  | 1901 | Frischware |

Level-Typen (erstes Auftreten): Zeitlevel 123, Enger Hof 173, Großlieferung 225,
Nachtschicht 327, Präzision 437, Abschlusslevel 20.

Erklärfenster erscheinen je Mechanik/Typ nur einmal (`seenTips`). Ab v1.1.2 kommt eine
noch nicht gesehene Erklärung auch im ersten Level, in dem die Mechanik oder der Typ
vorkommt – für Spieler, die das Einführungslevel vor dem Update schon geschafft hatten.
Schon gesehene Erklärungen werden nicht wiederholt (Lexikon zum Nachlesen).

**Die 10 neuen Mechaniken (ab Level 1001):** Alle werden nach der Referenz-Partie
aus der Lösung gesetzt und mit der echten Spiellogik nachgespielt.

| Mechanik | Regel | Leveldaten |
|---|---|---|
| Kaltstart | Blaue Schneeflocken-Plakette. Der erste Tipp startet den Motor (kostet einen Zug, geht auch bei blockiertem Weg), erst der zweite fährt los. | Truck `g` |
| Rolltor | Tor in Farbe X auf einem Feld; offen nur, solange ein LKW der Farbe X an einer Rampe steht. | `doors: [{x,y,c}]` |
| Zollkontrolle | Stempel-Plakette mit Zahl: An der Rampe bekommt der LKW so viele Züge lang keine Paletten (Countdown an der Rampe). | Truck `i` |
| Rampe in Wartung | Eine Rampe ist gesperrt, bis N LKWs abgefahren sind (Zahl auf der Rampe). | `maint: [{r,n}]` |
| Pendel-LKW | Zwei Fahrerhäuser, wechselt mit jedem Zug die Fahrtrichtung. | Truck `pv` |
| Lackiererei | Farbklecks auf einem Feld: Wer darüber fährt, wird umlackiert (anfangs falsche Farbe `pc`, Ziel = echte Farbe). | `paints: [{x,y,c}]` |
| Farbrampe | Eine Rampe nimmt nur LKWs ihrer Farbe. | `rampCol: [{r,c}]` |
| Panne | Grauer Pannen-LKW (Farbe 10, Warndreieck) fährt nicht selbst; der Abschleppwagen mit Haken nimmt ihn mit, wenn er losfährt. | Truck `bt` (Abschlepper-ID) |
| Überbreite | Belegt an der Rampe zwei Plätze, braucht also zwei freie Rampen. | Truck `o` |
| Frischware | Paletten mit Blatt müssen nach dem Erscheinen am Ausgabeplatz innerhalb N Zügen verladen sein, sonst verloren. | `fresh: [{b,k}]` |

Nicht kombiniert werden: Tor + Schranke + Ampel, Wartung/Überbreite/Konvoi
untereinander (außer Konvoi + Überbreite), Wartung oder Überbreite im Engen Hof.

**Häufigkeit:** Jedes Level ab 21 hat mindestens eine Mechanik. Die neueste ist in
ihren ersten 10 Leveln immer dabei (in den ersten 3 allein), danach in jedem zweiten
Level und in jedem schweren Level. Die übrigen Plätze bekommen die freigeschalteten
Mechaniken reihum – die am längsten nicht gesehene zuerst. So kommt jede Mechanik
nach ihrer Einführung immer wieder (im Plan höchstens ~30 Level Pause). Anzahl je
Level: bis 100 eine (ab 61 teils zwei), bis 300 zwei bis drei, ab 301 zwei bis drei,
ab 1001 in 4 von 10 Leveln drei; schwere und sehr schwere Level je eine mehr.

**Schwierigkeit je Zehnerblock:** Level 6 ist „schwer“, Level 10 „sehr schwer“
(`planDifficulty`). Schwer liegt immer über allen normalen Leveln des Blocks: eine Falle
mehr als das Maximum der normalen, 2 LKWs mehr, dichter, längere LKWs, der simulierte
Spieler darf nur 85 % so oft gewinnen wie im schwersten normalen Level. Sehr schwer
legt auf „schwer“ noch einmal dasselbe drauf (Fallen-Obergrenze 8 bis Level 100,
sonst 9). Abschlusslevel (alle 20) sind sehr schwer plus eine Falle mehr; sie nehmen
die neueste, zwei häufige der Welt und ältere Mechaniken (bis 100 drei, bis 500 vier, danach
fünf; Ausnahmen siehe „Abschlusslevel“). Die Grundkurve steigt weiter mit dem Kapitel (ab 1001 alle 100 Level eine Stufe).

Schafft der Generator ein Level nicht, nimmt `relaxPlan` Stufe 1–3 (ab Level 11 erlaubt;
Stufe 3 behält nur die ersten zwei Mechaniken).

**Nach der Erzeugung umsortiert (`tools/reorder.py`):** Weil der Plan nur Mindestwerte
setzt und schwere Level öfter gelockert werden müssen, waren erzeugte normale Level oft
schwerer als die schweren. Darum wird je Zehnerblock nach **gemessener** Schwierigkeit
sortiert (Fallen × 10 + LKWs − Gewinnquote des simulierten Spielers × 20): das schwerste
Level auf Platz 10, das zweitschwerste auf Platz 6, die übrigen behalten ihre Reihenfolge.
Fest bleiben die Typ-Level und das Einführungslevel einer neuen Mechanik.
Ergebnis: Vorher 364 Auffälligkeiten, danach 4 Grenzfälle (fast gleich schwer).

**Unbeaufsichtigt erzeugen:** `tools/levelgen.html?auto=1&w=3` (z. B. in
Headless-Chrome mit niedriger Priorität) erzeugt alle Level, sichert den Fortschritt
laufend in `js/data/genprogress.js` (nicht im Repo) und setzt nach einem Abbruch dort
wieder an. Durchgang 2 wiederholt Fehlschläge mit 1200 Versuchen und `relaxPlan` bis
Stufe 3, danach wird `levels.js` gespeichert.

Ergebnis v1.1.0: Alle 2000 Level erzeugt (3 Worker, gut 3 Stunden), alle Lösungen
spielen fehlerfrei nach. Jedes Einführungslevel enthält seine Mechanik. Danach kommt jede
Mechanik regelmäßig wieder (höchstens 47 Level Pause, meist unter 35; z. B. Tor 498×,
Plane 329×, Frischware 73× in 100 Leveln). 1831 der 1900 Level ab 101 haben mindestens
zwei Mechaniken.

### Die 100 Welten

| Welt | Level | Name | Optik |
|---|---|---|---|
| 1 | 1–20 | Stadtlager | Stadt, Tag |
| 2 | 21–40 | Hafen | Wasser, Tag |
| 3 | 41–60 | Wüstendepot | Sand, Kakteen, Tag |
| 4 | 61–80 | Schneeberge | Schnee, Tannen, Tag |
| 5 | 81–100 | Neonstadt | Neon, Tag |
| 6 | 101–120 | Waldsägewerk | Wald, Tag |
| 7 | 121–140 | Tropenhafen | Palmen, Tag |
| 8 | 141–160 | Fabrikviertel | Kies, Tag |
| 9 | 161–180 | Flughafen | Asphalt, Tag |
| 10 | 181–200 | Goldlager | Gold, Tag |
| 11 | 201–220 | Abendhafen | Wasser, Abend |
| 12 | 221–240 | Herbstwald | Herbstlaub, Abend |
| 13 | 241–260 | Sternenwüste | Sand, Nacht |
| 14 | 261–280 | Neonnacht | Neon, Nacht |
| 15 | 281–300 | Schatzkammer | Gold, Nacht |
| 16 | 301–320 | Kirschblütenhof | Stadt, Kirschblüte, Tag |
| 17 | 321–340 | Leuchtturmbucht | Hafen, Kiefern, Abend |
| 18 | 341–360 | Oasenmarkt | Wüste, Oase, Tag |
| 19 | 361–380 | Polarlicht | Schnee, Nacht |
| 20 | 381–400 | Synthwave-Boulevard | Neon, Abend |
| 21 | 401–420 | Mondscheinwald | Wald, Nacht |
| 22 | 421–440 | Korallenküste | Tropen, Abend |
| 23 | 441–460 | Stahlwerk | Fabrik, Nacht |
| 24 | 461–480 | Nachtflug | Flughafen, Nacht |
| 25 | 481–500 | Königsschatz | Gold, Abend |
| 26 | 501–520 | Wintermarkt | Stadt, Winter, Tag |
| 27 | 521–540 | Eishafen | Hafen, Winter, Tag |
| 28 | 541–560 | Canyonrand | Wüste, Abend |
| 29 | 561–580 | Gletscherdepot | Schnee, Abend |
| 30 | 581–600 | Pixelgarten | Neon, Kirschblüte, Nacht |
| 31 | 601–620 | Ahornallee | Wald, Herbst, Tag |
| 32 | 621–640 | Lagunennacht | Tropen, Nacht |
| 33 | 641–660 | Rostwerk | Fabrik, Herbst, Abend |
| 34 | 661–680 | Wolkenterminal | Flughafen, Abend |
| 35 | 681–700 | Goldgräberstadt | Gold, Kakteen, Tag |
| 36 | 701–720 | Sternenstadt | Stadt, Nacht |
| 37 | 721–740 | Frühlingshafen | Hafen, Kirschblüte, Tag |
| 38 | 741–760 | Oasennacht | Wüste, Oase, Nacht |
| 39 | 761–780 | Winterwald | Wald, Winter, Tag |
| 40 | 781–800 | Sakura-Arkade | Neon, Kirschblüte, Tag |
| 41 | 801–820 | Pinienküste | Tropen, Kiefern, Tag |
| 42 | 821–840 | Laternenviertel | Stadt, Abend |
| 43 | 841–860 | Polarflughafen | Flughafen, Winter, Tag |
| 44 | 861–880 | Kristallhöhle | Gold, Winter, Nacht |
| 45 | 881–900 | Mitternachtshafen | Hafen, Nacht |
| 46 | 901–920 | Herbstmarkt | Stadt, Herbst, Abend |
| 47 | 921–940 | Abendoase | Wüste, Oase, Abend |
| 48 | 941–960 | Frostneon | Neon, Winter, Nacht |
| 49 | 961–980 | Dschungelwerk | Fabrik, Dschungel, Tag |
| 50 | 981–1000 | Kronjuwelen | Gold, Kirschblüte, Nacht |
| 51 | 1001–1020 | Lavendelfelder | Stadt, Lavendel, Tag |
| 52 | 1021–1040 | Vulkanhafen | Hafen, Vulkan, Abend |
| 53 | 1041–1060 | Marsdepot | Wüste, Mars, Tag |
| 54 | 1061–1080 | Zuckerwattenstadt | Stadt, Zuckerwatte, Tag |
| 55 | 1081–1100 | Tundrastation | Schnee, Tundra, Tag |
| 56 | 1101–1120 | Riffhafen | Tropen, Riff, Tag |
| 57 | 1121–1140 | Erntehof | Wald, Ernte, Tag |
| 58 | 1141–1160 | Mondbasis | Flughafen, Mond, Nacht |
| 59 | 1161–1180 | Lavaschmiede | Fabrik, Vulkan, Nacht |
| 60 | 1181–1200 | Neonmarkt | Neon, Zuckerwatte, Abend |
| 61 | 1201–1220 | Frühlingswiese | Stadt, Frühling, Tag |
| 62 | 1221–1240 | Wüstenrose | Wüste, Lavendel, Abend |
| 63 | 1241–1260 | Nordlichtfjord | Hafen, Tundra, Nacht |
| 64 | 1261–1280 | Goldene Ernte | Gold, Ernte, Tag |
| 65 | 1281–1300 | Dschungeltempel | Gold, Dschungel, Abend |
| 66 | 1301–1320 | Roter Planet | Flughafen, Mars, Abend |
| 67 | 1321–1340 | Bonbonfabrik | Fabrik, Zuckerwatte, Tag |
| 68 | 1341–1360 | Mitternachtsriff | Tropen, Riff, Nacht |
| 69 | 1361–1380 | Lavendelnacht | Wald, Lavendel, Nacht |
| 70 | 1381–1400 | Kraterlager | Schnee, Mond, Nacht |
| 71 | 1401–1420 | Blütennacht | Stadt, Kirschblüte, Nacht |
| 72 | 1421–1440 | Kaktustal | Wüste, Kakteen, Tag |
| 73 | 1441–1460 | Eisvulkan | Schnee, Vulkan, Abend |
| 74 | 1461–1480 | Pinienhafen | Hafen, Kiefern, Tag |
| 75 | 1481–1500 | Erntemond | Wald, Ernte, Nacht |
| 76 | 1501–1520 | Arkadenhalle | Neon, Frühling, Tag |
| 77 | 1521–1540 | Sternwarte | Flughafen, Tundra, Nacht |
| 78 | 1541–1560 | Kupferwerk | Fabrik, Mars, Abend |
| 79 | 1561–1580 | Palmenlagune | Tropen, Oase, Abend |
| 80 | 1581–1600 | Diamantmine | Gold, Mond, Nacht |
| 81 | 1601–1620 | Blütenhafen | Hafen, Kirschblüte, Abend |
| 82 | 1621–1640 | Dünenmeer | Wüste, Mars, Nacht |
| 83 | 1641–1660 | Raureifwald | Wald, Winter, Abend |
| 84 | 1661–1680 | Bonbonnacht | Neon, Zuckerwatte, Nacht |
| 85 | 1681–1700 | Tropensturm | Tropen, Dschungel, Abend |
| 86 | 1701–1720 | Mooswerk | Fabrik, Tundra, Tag |
| 87 | 1721–1740 | Lavendelterminal | Flughafen, Lavendel, Tag |
| 88 | 1741–1760 | Glutwüste | Wüste, Vulkan, Abend |
| 89 | 1761–1780 | Frostschatz | Gold, Winter, Tag |
| 90 | 1781–1800 | Mondstadt | Stadt, Mond, Nacht |
| 91 | 1801–1820 | Korallengarten | Tropen, Frühling, Tag |
| 92 | 1821–1840 | Herbsthafen | Hafen, Herbst, Tag |
| 93 | 1841–1860 | Polarnacht | Schnee, Winter, Nacht |
| 94 | 1861–1880 | Kaktusneon | Neon, Kakteen, Abend |
| 95 | 1881–1900 | Erntefest | Stadt, Ernte, Abend |
| 96 | 1901–1920 | Vulkaninsel | Tropen, Vulkan, Nacht |
| 97 | 1921–1940 | Sternenhafen | Flughafen, Zuckerwatte, Nacht |
| 98 | 1941–1960 | Urwaldlager | Wald, Dschungel, Tag |
| 99 | 1961–1980 | Marsnacht | Fabrik, Mars, Nacht |
| 100 | 1981–2000 | Meisterpalast | Gold, Kirschblüte, Abend |

Welten 16–50 (ab v0.8.0) mischen die zehn Grundthemen mit Tageszeit (Tag, Abend,
Nacht) und einem Extra (`js/render/themes.js`): Kirschblüte (rosa Bäume und Büsche),
Winter (Schnee auf Boden, Rasen, Bäumen und LKWs), Oase (Palmen und grüner Rasen in
der Wüste), Kiefern, Kakteen, Dschungel, Herbst. Ihre Banner sind Farbvarianten der
Banner 1–10 (Extra-Tönung, dann Abend-/Nachtfilter, jedes zweite gespiegelt), erzeugt
mit Pillow. (Die Level-Auswahl nutzte früher `content-visibility: auto`; seit v0.9.8
nicht mehr, weil dabei die Sterne oft fehlten.)

Welten 51–100 (ab v1.0.0) genauso, mit neuen Extras: Lavendel, Vulkan (dunkler
Basaltboden, Lava-Beete), Mars (rostroter Sand), Zuckerwatte (rosa Boden, Mint-Beete),
Tundra, Riff (türkises Wasser, Korallen-Büsche), Ernte (goldene Felder), Mond (graues
Geröll) und Frühling. Banner per `tools/tintbanners.py` aus w1–w10 getönt.

**Abschlusslevel (ab v1.0.0):** Das letzte Level jeder Welt (20, 40, … 2000) ist das
Abschlusslevel – das schwerste der Welt. Es enthält die Mechaniken, die in der Welt
vorkamen, und ältere aus früheren Kapiteln (Anzahl siehe v1.1.9 unten), mindestens
so viele Fallen und LKWs wie das schwerste andere Level der Welt und eine Falle mehr
(ab Level 101). Erst wer es schafft, kommt in die nächste Welt (das galt durch den
linearen Fortschritt schon, jetzt ist es sichtbar): goldener Knoten mit Zielflagge auf
der Levelkarte, Banner „🏁 Abschlusslevel“, beim ersten Mal ein Erklärfenster (Level 20),
gesperrte Welten sind grau mit „🔒 Schaffe das Abschlusslevel von Welt N“.
Die 50 Abschlusslevel der Welten 1–50 wurden dafür neu erzeugt.

**Abschlusslevel mit vielen Mechaniken (ab v1.1.9):** 91 der 100 wurden neu erzeugt. Jedes
enthält die neueste Mechanik des Kapitels plus ältere, die lange nicht dran waren: bis Level
100 drei, bis 500 vier, danach fünf. 20 davon haben eine weniger (`FINAL_FEWER` in
levelplan.js), weil der Generator mit voller Zahl nichts Schweres fand. Der Jagd-Modus
(`levelgen.html?auto=1&only=hunt`) suchte bis zu 15 Minuten je Level nach einer schwereren
Variante. 360, 580, 620, 780, 1040, 1520, 1540, 1800 und 1860 behielten ihre alte Fassung,
weil die neue mindestens zwei Fallen weniger hätte. 72 der 100 sind nach Messwert (Fallen × 10
+ LKWs) mindestens so schwer wie das schwerste andere Level ihrer Welt; die übrigen 28 haben
mehr Mechaniken gleichzeitig, aber etwas weniger Fallen.

Ab v0.7.0 sind die Level ab 11 schwerer: mehr LKWs, der simulierte Spieler darf
seltener gewinnen (Boss-Level höchstens 7 %), und Level 4 und 8 jedes Zehner-Abschnitts
sind lange Level: mehr und größere LKWs (mehr Paletten), sobald Tore bekannt sind ein
Tor mit 4–6 wartenden LKWs. Ab v0.7.1 sind alle Level ab 11 nach diesem Plan neu erzeugt.
Level, die der Generator mit dem vollen Plan nicht schafft, bekommen einen zweiten
(`RELAX`: 3 LKWs weniger, eine Falle weniger, nur ein kleines Tor) und notfalls einen
dritten Versuch (`RELAX2`: nochmals etwas leichter, Tor mit 2–3 LKWs) – beide Listen
stehen am Ende von `js/data/levelplan.js`. Betroffen sind vor allem lange und Boss-Level.

### Abschnitte 1–10 (Level 1–100)

| Level | Abschnitt | Neue Mechanik |
|---|---|---|
| 1–10 | Grundkurs | Transporter, LKW, Sattelzug, 4 Rampen |
| 11–20 | Plane | Die Farbe einiger LKWs ist unter einer grauen Plane verdeckt, bis ihr Weg frei ist. |
| 21–30 | Tor | Aus einem Hallentor fahren neue LKWs nach, sobald der Platz davor frei ist. Die Anzahl wartender LKWs steht am Tor. |
| 31–40 | Schranke | Eine Schranke sperrt Felder und öffnet sich nach X Abfahrten. |
| 41–50 | Eilauftrag | Ein markierter LKW muss innerhalb von X Zügen aus dem Hof gefahren sein, sonst ist das Level verloren. |
| 51–60 | Anhängerzug | Lange Züge mit 2 Abteilen, die beide voll sein müssen. |
| 61–70 | Kette | Ein LKW ist angekettet, bis ein bestimmter Nachbar-LKW (gleiches Schloss-Symbol) den Hof verlassen hat. |
| 71–80 | Kartonpaletten | Manche Paletten in der Schlange sind verpackt, ihre Farbe sieht man erst an der Ladestation. |
| 81–90 | Drehscheibe | Ein LKW auf einer Drehscheibe dreht sich bei jedem Zug um 90°. |
| 91–100 | Meisterwelt | Alle Mechaniken gemischt. |

Kette (ab v0.7.5): Schloss (auf dem angeketteten LKW) und Schlüssel (auf dem LKW, der es öffnet)
sind gut doppelt so groß und liegen auf einer dunklen Scheibe mit weißem Rand.

### Abschnitte 11–20 (ab v0.6.0, Level 101–200)

Keine neue Mechanik mehr. Jeder Abschnitt kombiniert zwei bekannte Mechaniken, die in
jedem seiner Level vorkommen (ab Level 6 des Abschnitts verstärkt). Das Boss-Level
nimmt eine Mechanik des nächsten Abschnitts dazu. Die Schwierigkeit läuft als
Sägezahn: Jeder Abschnitt beginnt etwas leichter, Level 5 ist eine Verschnaufpause,
dann steigt sie bis zum Boss-Level. Zwei Tore in einem Level gibt es hier nicht
(zu wenig Platz), stattdessen warten mehr LKWs hinter dem Tor.

| Abschnitt | Level | Mechaniken |
|---|---|---|
| 11 | 101–110 | Plane + Tor |
| 12 | 111–120 | Schranke + Eilauftrag |
| 13 | 121–130 | Anhängerzug + Kette |
| 14 | 131–140 | Kartonpaletten + Drehscheibe |
| 15 | 141–150 | Tor + Schranke |
| 16 | 151–160 | Kette + Drehscheibe |
| 17 | 161–170 | Plane + Anhängerzug |
| 18 | 171–180 | Eilauftrag + Kartonpaletten |
| 19 | 181–190 | Tor + Kette |
| 20 | 191–200 | Schranke + Drehscheibe |

### Abschnitte 21–30 (ab v0.6.1, Level 201–300)

Gleiches Prinzip, eine Stufe schwerer (dichter, mehr Fallen, der simulierte
Spieler gewinnt im Schnitt nur noch rund 10 %). Boss-Level hier mit 6 Fallen
(drei Mechaniken und viele LKWs, 7 ließen sich nicht erzeugen).

| Abschnitt | Level | Mechaniken |
|---|---|---|
| 21 | 201–210 | Plane + Schranke |
| 22 | 211–220 | Tor + Eilauftrag |
| 23 | 221–230 | Anhängerzug + Kartonpaletten |
| 24 | 231–240 | Kette + Plane |
| 25 | 241–250 | Drehscheibe + Tor |
| 26 | 251–260 | Eilauftrag + Anhängerzug |
| 27 | 261–270 | Kartonpaletten + Schranke |
| 28 | 271–280 | Kette + Eilauftrag |
| 29 | 281–290 | Drehscheibe + Plane |
| 30 | 291–300 | Tor + Kartonpaletten |

Simulierter Spieler (Gewinnquote Ø): Abschnitte 11–20 zwischen 9 und 17 %,
Abschnitte 21–30 zwischen 7 und 14 %. Erzeugt parallel in Web Workern
(`tools/levelgen-worker.js`, `lg.generateParallel(von, bis, worker, versuche)`).

Weltbanner 11–15 sind Farbvarianten der Banner 2, 6, 3, 5 und 10 (11–12 in
Abendstimmung, 13–15 bei Nacht, warme Lichter bleiben hell). Erzeugt mit
Pillow, ohne neue Grafiken.

### Abschnitte 31–100 (ab v0.8.0, Level 301–1000)

Ab Level 300 kamen bisher nur noch bekannte Mechaniken in neuen Paaren. Damit es
nie eintönig wird, bringt v0.8.0 vier neue Mechaniken, drei Level-Typen und
700 neue Level.

**Neue Mechaniken**

| Mechanik | Erklärung | Erstes Level |
|---|---|---|
| Sondertransport | Schwarzer Tieflader (4 Felder, Goldrahmen auf dem Dach) holt nur Kunstwerke: Marmor-Kisten mit goldener Statue (Farbe 8, eigene Palettenart). Normale LKWs nehmen keine Statuen, der Tieflader nichts anderes. Kunstwerke können auch verpackt kommen. | 301 |
| Kühl-LKW | Schneeflocken-Plakette mit Zahl: so viele Züge darf der LKW an der Rampe stehen, bis er voll sein muss, sonst „Aufgetaut!“ (verloren). An der Rampe läuft die Zahl neben der Füllanzeige herunter, die letzte Runde blinkt rot. Ab v0.9.7 zählt die Zahl den letzten erlaubten Zug mit („1“ = der nächste Zug muss ihn füllen; vorher stand dort schon „0“, Regel unverändert), und sie verschwindet, sobald er laut Spiel voll ist (vorher „0“, während noch Paletten flogen). Das Limit wird aus der Referenzlösung abgeleitet (genau so knapp oder einen Zug großzügiger). | 321 |
| Ampel | Steht auf einem Feld im Weg. Sie schaltet mit jedem Zug zwischen Rot und Grün. Bei Rot blockiert sie wie ein Hindernis, bei Grün ist das Feld frei. Tippt man einen LKW, der nur an einer roten Ampel hängt, kommt „Rote Ampel!“. Die Spiellogik kennt die Phase (Teil des Solver-Schlüssels). Nur das Ampelfeld selbst ist rot/grün umrandet (v1.1.1: vorher bekam ein zuvor gezeichneter LKW versehentlich dieselbe Umrandung, weil der Zeichenpfad nicht neu begonnen wurde). | 341 |
| Konvoi | Zwei gekoppelte LKWs (orange Kupplungsstange) fahren nur zusammen los. Beide brauchen freie Bahn (der Partner zählt nicht als Hindernis) und es müssen zwei Rampen frei sein, sonst „Der Konvoi braucht zwei freie Rampen“. Ein Kran-Bonus löst die Kupplung. Der Zug zählt einmal. | 361 |

Einführung: Die Abschnitte 31–38 stellen die neuen Mechaniken nacheinander vor
(je zwei Abschnitte: erst mit Planen, dann mit einer alten Mechanik). Danach
kombiniert jeder Abschnitt eine neue mit einer alten Mechanik, jeder fünfte zwei
neue. Boss-Level nehmen eine weitere neue und eine alte Mechanik dazu.
Tor + Schranke + Ampel zusammen gibt es nicht (zu wenig Platz), dann entfällt die Schranke.

**Level-Typen** (Banner beim Start zeigt den Typ)

| Typ | Wo | Regel |
|---|---|---|
| Zeitlevel | Level 3 jedes geraden Abschnitts | Countdown oben in der Leiste. Startet mit dem ersten Zug, steht bei offenen Fenstern. Limit = 30 s + 6 s je Zug der Lösung (auf 5 s gerundet), dafür eine Falle weniger. Test: Die Ideallösung mit allen Animationen braucht rund 40 % der Zeit. Kein Weiterspielen nach Ablauf. |
| Enger Hof | Level 3 jedes ungeraden Abschnitts | Nur 3 Rampen, eine Falle und 3 LKWs weniger. |
| Großlieferung | Level 5 jedes ungeraden Abschnitts | Nur 4 Farben, viele große LKWs, lange Palettenschlangen. |

Schwierigkeit: Abschnitte 31–60 auf der Stufe von 21–30, ab Abschnitt 61
(Level 601) eine Stufe dichter mit mehr Fallen. Der erste Level eines
Einführungs-Abschnitts ist etwas leichter (eine Falle weniger). Schwere und sehr schwere Level folgen den bekannten
Regeln (`difficulty(n)`), `HARDER` gilt für alle 1000 Level. Schafft der Generator
ein Level ab 301 nicht, versucht er `relaxPlan` Stufe 1 (weniger LKWs und Fallen,
der simulierte Spieler darf öfter gewinnen) und Stufe 2 (zusätzlich höchstens eine
Mechanik pro Typ).

Erklärfenster: 301 Sondertransport, 303 Zeitlevel, 313 Enger Hof, 315 Großlieferung,
321 Kühl-LKW, 341 Ampel, 361 Konvoi.

Ergebnis v0.8.0 (700 neue Level, 6 Worker, gut 20 Minuten): Jedes Level ab 301 enthält
mindestens eine neue Mechanik und mindestens zwei Mechaniken insgesamt (Ø 2,4). Je rund
200 Level mit Kühl-LKW, Sondertransport, Konvoi und Ampel; je 35 Zeitlevel, enge Höfe und
Großlieferungen. Simulierter Spieler gewinnt Ø 6,7 % (301–600) bzw. 4,6 % (601–1000),
Fallen Ø 5,6 bzw. 6,3 – also schwerer als 201–300. 516 Level mit vollem Plan, 105 mit
`relaxPlan` Stufe 1, 78 mit Stufe 2, eines (604) mit Stufe 3 (nur beim Nachgenerieren
der 34 Fehlschläge mit `generateParallel(liste, 0, 6, 1200, 3)` erlaubt).
Prüfung: Alle 1000 Level spielen ihre Lösung fehlerfrei nach. Stau-Dauertest
(`tools/traffictest.js`, Konvoi braucht dort wie im Spiel zwei sichtbar freie Buchten):
Hochformat 54/54 gewonnen, Querformat 6/6, Zufallszüge 24 Partien ohne Stillstand.

### Abschnitte 101–200 (ab v1.0.0, Level 1001–2000)

Fünf neue Mechaniken, zwei neue Level-Typen, 1000 neue Level. Alle neuen Mechaniken
werden wie Eilauftrag und Kühl-LKW **nach** der Referenz-Partie anhand der Lösung
gesetzt und danach mit der echten Spiellogik nachgespielt – jedes Level bleibt
garantiert lösbar.

| Mechanik | Erklärung | Erstes Level |
|---|---|---|
| Chamäleon-LKW | Wechselt mit jedem Zug zwischen zwei Farben (Plakette: halb aktuelle, halb nächste Farbe, Kreispfeile). Fährt er los, behält er die Farbe, die er gerade hat. Der Takt passt so, dass er in der Lösung die richtige Farbe hat; fährt man im falschen Moment los, braucht er Paletten, die anderen fehlen. Leveldaten `m` (zweite Farbe), `mp` (Takt). **Ab v1.1.7** tragen die Paletten-Blöcke, die laut Lösung in ein Chamäleon geladen werden, in der Schlange dessen Zeichen (Kreispfeile). Man muss vorausschauen: Sind sie noch nicht sichtbar, lässt man das Chamäleon warten oder plant anders. Technik: Bit 32 im Palettencode (`main.js` `markChamPallets`), wandert beim Umsortieren mit, die Spiellogik rechnet mit `code & 15`. (v1.1.6 zeigte die Zielfarbe direkt als Haken an der Plakette – das machte die Mechanik überflüssig und wurde wieder entfernt.) Vorher war es Glück, welche der beiden Farben die richtige ist. Die Erklärung erscheint einmal neu (`seenTips.cham117`). | 1001 |
| Pause | Der Fahrer trinkt Kaffee (lila Plakette mit Tasse und Zahl): Der LKW darf erst ab Zug `w` losfahren, „Fahrer macht Pause – noch N Züge“. `w` liegt bis zu 2 Züge vor seinem Zug in der Lösung. | 1021 |
| Kehrmaschine | Orange Kehrmaschine mit drehenden Bürsten fährt auf einer gelb gestrichelten Spur (2–3 freie Felder) mit jedem Zug ein Feld weiter, hin und zurück. Das Feld, auf dem sie steht, ist gesperrt. Kein LKW muss über zwei Felder ihrer Spur (sonst wäre er immer blockiert). `sweepers: [{ path, p }]`. | 1041 |
| Baustelle | Gegenteil der Schranke: 1–2 Felder sind frei (orange gestrichelt, Hütchen, Countdown), ab Zug `n` gesperrt (gelb-schwarze Platte mit Hütchen). Sie liegt dort, wo mehrere LKWs drüber müssen; `n` = Zug nach dem letzten dieser LKWs in der Lösung (manchmal einer später). `zones: [{ cells, n }]`. | 1061 |
| Tankwagen | Silberner LKW (Farbe 9) mit Tropfen-Plakette: holt keine Paletten, sondern belegt nach dem Losfahren `u` Züge lang eine Rampe und fährt dann ab (Countdown statt Füllanzeige). Entsteht aus einem kleinen LKW der Lösung, dessen Paletten aus der Schlange entfernt werden; `u` = so lange, wie er dort in der Lösung stand. | 1081 |

Drehscheiben dürfen sich nie auf Kehrmaschinen-Spuren oder Baustellen drehen.
Der Solver-Schlüssel enthält Takt (Chamäleons), Kehrmaschinen-Position,
Baustellen-Zustand, restliche Pausen und Pumpzeiten.

**Neue Level-Typen** (an Platz 7 jedes Abschnitts)

| Typ | Wo | Regel |
|---|---|---|
| Nachtschicht | Level 7 jedes geraden Abschnitts (erstmals 1007) | Szene immer bei Nacht; jeder anfangs blockierte LKW ist abgedeckt (Plane) – Farben erst sichtbar, wenn der Weg frei ist. |
| Präzision | Level 7 jedes ungeraden Abschnitts (erstmals 1017) | Höchstens 3 Fehltipps (LKW antippen, der nicht losfahren kann: blockiert, Schloss, rote Ampel, Pause). Zähler mit Zielscheibe oben; der 4. Fehltipp verliert das Level (kein Weiterspielen). Dafür eine Falle weniger. Nicht im Duell/Koop/Tageslevel. |

Zeitlevel, Enger Hof und Großlieferung bleiben an ihren Plätzen.

Aufbau: Abschnitte 101–110 stellen die neuen Mechaniken vor (je zwei: erst mit
Planen, dann mit einer älteren). Danach mischt jeder Abschnitt eine neue Mechanik
mit einer beliebigen der 12 älteren, jeder vierte zwei neue. Level 6 und 9 jedes
Abschnitts und das Boss-Level bekommen eine dritte Mechanik dazu.

Schwierigkeit: Start auf der Stufe von 601–1000, dann **alle 100 Level eine Stufe
schwerer** (Stufe h = 0…9): der simulierte Spieler darf um je 5 % seltener gewinnen,
alle 200 Level ein LKW mehr Mindestzahl, Stau je Stufe etwas dichter, ab Stufe 3 und 7
je eine Falle mehr (bis 8), ab Stufe 5 kleinere Paletten-Pakete. `relaxPlan` hat ab
Level 1001 eine dritte Stufe (etwas weniger dicht).

Erklärfenster: 1001 Chamäleon, 1007 Nachtschicht, 1017 Präzision, 1021 Pause,
1041 Kehrmaschine, 1061 Baustelle, 1081 Tankwagen.

## 6. Bonus-Items

Es gibt 5 Boni (ab v1.1.5; vorher 4). Jeder wird zu Beginn des Freischalt-Levels mit einem
kurzen Tutorial vorgestellt, man bekommt 3 Stück gratis. Danach kann man sie
mit Münzen kaufen.

| Bonus | Wirkung | Freigeschaltet | Preis |
|---|---|---|---|
| Extra-Rampe | +1 Rampe für den Rest des Levels (max. 1× pro Level) | Level 10 | 500 |
| Umsortieren | Holt die Blöcke für die geparkten LKWs aus der ganzen Schlange nach vorne und mischt die nächsten 10 übrigen Blöcke | Level 20 | 650 |
| Kran | Hebt einen beliebigen LKW aus dem Stau direkt an eine freie Rampe. Ab v0.8.1 rücken seine Paletten in der Schlange nach vorne (direkt hinter die der schon geparkten LKWs, Rest bleibt in Reihenfolge). Vorher stand er oft lange nutzlos an der Rampe, und in ~45 % der Fälle wurde das Level dadurch unlösbar; jetzt bleibt es in ~96 % lösbar (Solver-Test über 430 Kran-Situationen). **Ab v1.0.0** stellt der Kran nur noch den gewählten LKW an die Rampe: Die anderen geparkten LKWs werden nicht mehr mit vorgezogenen Paletten aufgefüllt. Die Schlange bleibt unverändert; nur wenn das Level laut Solver sonst unlösbar würde, rücken die Paletten des Kran-LKWs nach vorne. | Level 30 | 300 |
| Gabelstapler | Füllt einen geparkten LKW sofort mit passenden Blöcken vom Ende der Schlange | Level 40 | 400 |
| 1 Zug zurück (ab v1.1.5) | Nimmt den letzten Zug zurück: Das Spiel wird auf den Stand vor dem letzten Tipp gesetzt, die Anzeige springt ohne Animation dorthin (`view.restore`). Nur ein Schritt; nach einem anderen Joker gibt es nichts zurückzunehmen. Auch im Niederlage-Fenster als Knopf (nicht bei abgelaufener Zeit, nicht in Zeit-Leveln, nicht in Duell/Koop); die Niederlage zählt dann nicht. | Level 5 | 250 |

Ab v0.7.2 steigen die Preise mit der Stärke des Bonus. Ab v1.0.0 deutlich teurer
(vorher 250/300/350/400) und nach Stärke sortiert: Umsortieren (Zufall, schwächster) 400 <
Kran 550 < Gabelstapler 700 < Extra-Rampe 900 (hilft den ganzen Rest des Levels; dasselbe
kostet „Weiterspielen“ nach einer Niederlage).

**Ab v1.1.3 günstiger**, weil die Level sehr schwer geworden sind: Kran 300 < Gabelstapler
400 < Extra-Rampe 500 < Umsortieren 650 (in der Praxis der stärkste Joker). Weiterspielen
kostet weiter so viel wie die Extra-Rampe (500 statt 900), sonst würde niemand die Rampe
vorher kaufen.

**Ab v1.1.5** kommt „1 Zug zurück“ als günstigster Joker dazu (250). Wer schon über Level 5
hinaus ist, bekommt ihn beim nächsten Start mit 3 Stück gratis.

## 7. Wirtschaft

- Pro geschafftem Level: **20 Münzen**, **+5** wenn es beim ersten Versuch
  klappt (ab v1.0.0; vorher 30/+10, davor 50/+25 – man verdiente zu schnell zu viel
  und konnte trotz vieler Boni nie ins Minus kommen).
- Bereits geschaffte Level nochmal spielen: 2 Münzen (vorher 5, davor 10).
- **+1 Münze pro Kombo** (ab v0.7.3; ab v1.0.0 höchstens 5 pro Level): jedes Mal, wenn ein LKW innerhalb von 3,6 s
  (ab v0.9.0; vorher 2,6 s – höhere Kombos waren kaum zu schaffen)
  nach dem vorigen voll wird („Kombo x2“, „x3“ …). Steht als „+N Kombo“ im
  Sieg-Fenster; wird nicht mit dem Schwierigkeits-Faktor multipliziert.
- Ein Bonus kostet also etwa 11–24 Level Spielzeit (ab v1.1.3; v1.0.0: 15–33, davor 6–12).
  Wer täglich 10 Level spielt, verdient mit Tagesbonus, Tageslevel und Glücksrad rund
  450 Münzen am Tag.
- **Sterne** pro Level (ab v0.9.0 nach **Zeit**; vorher nach Bonus-Einsatz und
  Neustarts – die Zugzahl ist immer gleich, sie taugt nicht): Die Uhr läuft ab dem
  ersten Zug, Pause/Fenster/Hintergrund zählen nicht. Richtzeit aus der Palettenzahl
  (ein Bot, der die Lösung ohne Nachdenken tippt, braucht ≈ 0,3 s pro Palette):
  3 Sterne ≤ Bot-Zeit × 1,25 + 10 s, 2 Sterne ≤ × 1,8 + 25 s (auf 5 s aufgerundet),
  sonst 1 Stern. Im HUD stehen drei kleine Sterne mit der Restzeit bis zum nächsten
  verlorenen Stern (die letzten 10 s rot). Im Sieg-Fenster: Zeit, „Neue Bestzeit!“,
  Hinweis auf die Zeit für mehr Sterne. Bester Stern-Wert und Bestzeit werden gespeichert;
  Sterne pro Welt stehen auf dem Welt-Banner der Levelauswahl (max. 60).
  Die Mini-Sterne unter den Level-Knöpfen sind ab v0.9.7 eine SVG-Grafik (vorher clip-path +
  filter in Abschnitten mit `content-visibility: auto` – wurden oft erst nach Scrollen gezeichnet).
- **Tagesbonus**: 7-Tage-Serie 30 / 40 / 50 / 60 / 80 / 100 / 150 Münzen.
  Ein ausgelassener Tag setzt die Serie zurück. Ab v0.9.0 Serien-Bonus: jeder 7. Tag
  in Folge gibt zusätzlich **1 Ticket**; ab 2 Tagen steht „🔥 N Tage in Folge“ im Fenster.
- **Quiz-Serie** (ab v0.9.0): richtige Antworten an aufeinanderfolgenden Tagen zählen
  als Serie (🔥 im Quiz); jeder 7. richtige Tag in Folge gibt 1 Bonus-Ticket. Eine
  falsche Antwort setzt die Serie zurück.
- **Tageslevel** (ab v0.9.0, ab Level 21): jeden Tag ein sehr schweres, **eigenes** Level.
  Ab v0.9.7 kommen die Tageslevel aus `js/data/daily.js` (erst beim Öffnen nachgeladen):
  neu erzeugte Level nach den Plänen der Boss-Level (jedes 10.), aber mit eigenen Seeds –
  es gibt sie unter den normalen Leveln nicht. Erzeugt mit `tools/dailygen.html`
  (`dg.run(worker)`, 8 Varianten je Boss bis 100, 4 bis 300, danach 3; gleiche Pläne und
  Ersatzstufen wie die normalen Boss-Level, also nicht leichter; jede Lösung nachgespielt;
  fehlende Varianten mit `dg.retry(worker, pass, maxTries)` nachgeholt – Stand v0.9.8:
  344 Tageslevel, jedes Boss-Level hat mindestens eine Variante).
  Auswahl: nur Varianten mit `base <= maxLevel + 10`, deren Mechaniken der Spieler schon
  kennt (keine noch nicht freigeschalteten Fallen), davon die 40 nächstliegenden; per
  Datums-Hash gewählt, Farben neu gemischt (Lösung bleibt gültig). Der ganze Tag dasselbe
  Level: Es wird beim ersten Start des Tages festgehalten (`save.dailyLv.pick = {day, base, v}`,
  seit v0.9.6), weil die Auswahl vom Fortschritt abhängt. Erster Sieg am Tag:
  **1 Ticket + 50 Münzen**; nochmal spielen geht ohne Belohnung. Kein Einfluss auf den
  Level-Fortschritt. Knopf „Tageslevel“ (Kalenderblatt) oben links im Menü.
- **Erfolge** (ab v0.9.0): 11 Erfolge mit je 5 Stufen (Level geschafft, LKWs verladen,
  Sterne, 3-Sterne-Level, höchste Kombo, sehr schwere Level, Level ohne Bonus,
  Quiz richtig, Glücksrad-Drehungen, Tageslevel, Tage in Folge). Stufen werden mit
  „🏆 Erfolg geschafft!“ gemeldet und in der Erfolge-Liste abgeholt: 50 / 100 / 200 /
  400 / 800 Münzen, ab Stufe 3 zusätzlich 1 Ticket. Kachel „Erfolge“ im Menü mit Zähler.
- **Schwere Level**: Level 10 und jedes x6-Level ab 16 sind „Schwer“ (Münzen ×1,5),
  jedes 10. Level ab 20 ist „Sehr schwer“ (×2). Kennzeichnung im Start-Banner,
  im HUD und in der Levelauswahl.
- **Sehr schwere und schwere Level** (ab v0.7.6) noch einmal schwerer: dichterer Stau
  (+0,04 bzw. +0,06, also mehr LKWs; Mindest-LKWs +3 bzw. +4), eine Falle mehr,
  Gewinnquote des simulierten Spielers ×0,85 bzw. ×0,75 (`HARDER` in
  `js/data/levelplan.js`). Ließ sich ein Level damit nicht erzeugen, gab es einen zweiten
  Versuch ohne strengeren Testspieler (`HARDER_SOFT`). Ein neues Level ersetzt das alte nur,
  wenn es mindestens gleich viele LKWs hat. Ergebnis: 38 von 59 schweren Leveln neu, die
  übrigen 21 blieben (weniger LKWs oder nicht erzeugbar). Alle 300 Level ohne Boni lösbar.
- **Glücksrad** (ab v0.7.6, Knopf oben links im Hauptmenü): einmal am Tag gratis
  drehen, jedes weitere Mal kostet ein **Ticket**. Tickets: erster Sieg in einem
  sehr schweren Level +1 (ab v0.7.7; vorher schwer +1, sehr schwer +2) und die richtige
  Antwort im **Tagesquiz** +1 (ab v0.8.2). Felder: 20 Münzen, Extra-Rampe, 50 Münzen,
  Niete, Umsortieren, 100 Münzen, Kran, Gabelstapler – ab v0.8.2 hat **jedes Feld
  dieselbe Chance (1/8 = 12,5 %)** (vorher gewichtet: 22/10/17/20/9/8/6/5 %). Noch gesperrte Boni landen im Vorrat und sind ab ihrem
  Freischalt-Level nutzbar. Ein roter Punkt (! = Gratis-Dreh, Zahl = Tickets) zeigt,
  dass gedreht werden kann. Einsatz und Gewinn werden vor der Animation gespeichert.
- **Tagesquiz** (ab v0.8.2, Knopf „?“ neben dem Glücksrad): Jeden Tag eine
  Allgemeinwissen-Frage mit vier Antworten, ein Versuch pro Tag. Richtig = 1 Ticket
  fürs Glücksrad (danach Knopf „Zum Glücksrad“), falsch = richtige Antwort wird gezeigt.
  1500 Fragen auf Deutsch und Englisch (`js/data/quiz.js`, wird erst beim Öffnen
  geladen) – reicht gut 4 Jahre. Themen reihum gemischt: Natur und Tiere, Wissenschaft
  und Weltall, Körper und Essen, Erdkunde, Alltag/Mathe/Logik, Technik/Kunst/Geschichte.
  Bewusst ohne Politiker, Sportler, Promis, Marken oder Länder-Eigenheiten, damit
  jeder weltweit sie beantworten kann. Alle Spieler bekommen am selben Tag dieselbe
  Frage (Tag ab 01.12.2026, danach von vorn); die Antworten werden pro Tag fest gemischt.
  Die Antwort wird sofort gespeichert (kein zweiter Versuch durch Neuladen).
  Speicher: `quiz: { last, right, total }`. Roter Punkt „!“ = heutige Frage offen.
- **Menü-Knöpfe Glücksrad/Quiz** (ab v0.8.3): beide als beschriftete Kacheln oben links
  (dunkle, halbtransparente Karte mit weißem Rand, Symbol 46 px, darunter „Glücksrad“ /
  „Quiz“ bzw. „Lucky wheel“ / „Quiz“). Das Quiz-Symbol ist ein gelber Kreis mit großem
  „?“, damit es sich vom bunten Rad abhebt. Die Kachel wächst mit dem Text mit.
- **Glücksrad-Optik** (ab v0.8.4): goldener Außenring mit 16 Lämpchen (blinken im
  Wechsel, beim Drehen als schnelles Lauflicht, bei einem Gewinn flackern alle hell),
  Felder mit Farbverlauf (hell → dunkel), goldene Trennlinien und Stifte, Glanz- und
  Randschatten für 3D-Wirkung, goldene Nabe mit Stern (leuchtet beim Drehen), goldener
  Zeiger mit rotem Edelstein, der bei jedem Ticken kurz ausschlägt, goldener Ständer
  und sich langsam drehende Lichtstrahlen dahinter. Alles CSS/SVG, keine neuen Bilder.
  Das Mini-Rad im Menü hat passend einen Goldrand.
- **Glücksrad-Ergebnis** (ab v0.8.5): nach dem Drehen erscheint über dem Rad ein Effekt.
  Gewinn: goldener Strahlenkranz, Preis-Karte (großes Symbol + „+100 Münzen“ / „+1 Kran“)
  springt federnd auf, ~30 Konfetti-Teile fliegen heraus, Lämpchen flackern, der Zeiger
  wackelt jubelnd; bei Münzen fliegen zusätzlich Münzen zur Münzanzeige. Niete: Rad
  wackelt, wird grau, Lämpchen gehen aus, der Zeiger sackt ab und ein graues Schild mit
  rotem ✕ knallt wie ein Stempel auf (mit Staubwölkchen), dazu Doppel-Vibration. Der
  Effekt blendet nach ca. 2–2,5 s aus. Bei „Bewegung reduzieren“ ohne Konfetti/Wackeln.
- **Zeichen in Kreisen mittig** (ab v0.8.5): „!“ bzw. Ticketzahl im roten Punkt und das
  „?“ des Quiz-Knopfs sitzen in einer auf Versalhöhe gekürzten Textbox (`.cap-mid`,
  `text-box: trim-both cap alphabetic`) und sind damit schriftunabhängig genau mittig;
  das Play-Dreieck ist über die viewBox optisch zentriert.
- **Weiterspielen** nach „Alle Rampen belegt“: +1 Rampe aus dem Bonus-Vorrat
  (gratis) oder für 250 Münzen – so viel wie die Extra-Rampe im Bonus-Laden
  (ab v0.6.2; vorher 100–250 je nach Level, also billiger als der Bonus).
- Keine Werbung, keine Echtgeld-Käufe, keine Leben, keine Wartezeiten.

## 7b. Duell (ab v0.3.8)

- Menü-Kachel „Duell“: zufälliges Level aus den letzten 15 freigeschalteten.
  Die Uhr startet beim ersten LKW (Erklärfenster zählen nicht), stoppt beim Sieg.
  Keine Boni, kein Weiterspielen; „Nochmal“ setzt die Uhr zurück. Pause stoppt die Uhr nicht.
- Herausfordern per Link ohne Server: `?duel=<base64url JSON {v,l,t,m,n}>`
  (Level, Zeit in ms, Züge, Name). Teilen über das System-Teilen-Menü,
  sonst Zwischenablage, sonst Link-Feld zum Markieren.
- Link öffnen: Fenster „X hat Level N in Zeit geschafft“ → Annehmen spielt das
  Level (auch wenn noch nicht freigeschaltet), danach Vergleich und „Zurückfordern“.
- Name einmalig abfragen (max. 14 Zeichen, gespeichert in `save.nick`);
  Namen aus Links werden bereinigt und HTML-escaped.
- Sieg im Duell: +25 Münzen (ab v0.7.3, vorher 40), pro Herausforderung nur einmal (`save.duels`, letzte 50).
  Duelle ändern keinen Level-Fortschritt, keine Sterne, keine Fehlversuche.

## 7c. Querformat (ab v0.3.9)

- Der Spieler dreht einfach das Gerät (Manifest `orientation: any`); umgeschaltet
  wird, sobald Breite > 1,15 × Höhe (`body.land`, `view.land`).
- Szene quer: Fabrik (390 breit) links, Hof mit Ringstraße rechts (ab v0.7.5 so breit wie
  der Platz hergibt, 372–680; die Höhe begrenzt den Maßstab, die übrige Breite bekommt der Hof;
  Feldgröße im Hof quer bis 40 statt 30 → LKWs z. B. auf 844×390 gut 1,5× so groß)
  daneben. Die Unterseite des Rings ist die Rampenstraße; Verkehr im
  Uhrzeigersinn, LKWs fahren nach links an den Buchten vorbei, setzen nach rechts
  zurück ein und verlassen das Bild links. Stapler kommt von links.
- Boni als Spalte am rechten Rand, HUD oben flacher; Dialoge breiter und flacher,
  Buttons nebeneinander. Menü ab v0.9.3: Logo oben mittig, genau im Zentrum der
  Lichtstrahlen; unten eine Reihe mit den 4 Kacheln links und „Spielen“ rechts
  (vorher Logo links, Buttons rechts).
- Nach dem Drehen (ab v0.4.8): Die Leinwand wird per ResizeObserver bei jeder echten
  Größenänderung neu vermessen (iOS ändert die Höhe teils erst nach dem resize-Ereignis);
  Tipps werden zusätzlich auf die tatsächlich angezeigte Größe umgerechnet.
- Tipp-Versatz nach Hin- und Zurückdrehen unter iOS (ab v0.7.4): nach jedem Wechsel der
  Ausrichtung wird die Seite auf 0 gescrollt (auch bei `scroll`/`visualViewport`-Ereignissen)
  und die Leinwand einmal aus- und eingeblendet, damit WebKit ihre Lage neu berechnet.
  Vor jedem Tipp wird geprüft, ob die Leinwand noch die gemessene Größe hat (sonst neu vermessen).
  Diagnosezeile in den Einstellungen zeigt Scroll, sichtbaren Ausschnitt, Leinwand und den letzten
  Tipp (Bildschirm → Spielkoordinaten).
- Drehen während eines Levels: Abfahrende sind sofort weg, Ankommende stehen
  direkt an ihrer Rampe (oder fahren neu los, wenn sie noch belegt ist).

## 7d. Live-Duell in Echtzeit (ab v0.4.0)

- Duell-Menü: „Raum erstellen“, „Mit Code beitreten“, „Zeit-Duell per Link“ (7b).
- Raum-Code aus 4 Zeichen (ohne I/O/0/1); Link `?live=CODE` tritt direkt bei.
- Verbindung: WebRTC-Datenkanal direkt von Gerät zu Gerät. Nur der Aufbau
  (Angebot/Antwort/ICE) läuft über den öffentlichen PeerJS-Server
  (`js/net/live.js`, exaktes PeerJS-Nachrichtenformat). Kein TURN-Server.
  Ersatzweg ab v0.9.5: steht nach 6 s kein direkter Kanal (oder meldet WebRTC „failed“),
  laufen die Spieldaten über den PeerJS-Server weiter – verpackt als CANDIDATE-Nachricht
  mit `candidate: { sdpMid: 'pr', pr: 'h' | 'a' | 'm:<json>' }` (der Server reicht nur
  Nachrichten mit Kandidat-Objekt weiter; Reihenfolge bleibt erhalten). Hallo/Antwort
  schalten beide Seiten um; bricht die Server-Verbindung ab, wird mit derselben ID neu
  angemeldet und Ausstehendes nachgeschickt. Erst wenn auch darüber 10 s nichts kommt,
  Meldung „nicht direkt verbinden“. Nötig, weil sich Handys in verschiedenen WLANs oder
  im Mobilfunk oft nicht direkt erreichen.
- Raum bleibt bestehen (ab v0.9.4): Verliert der Gastgeber die Server-Verbindung, bevor
  ein Gegner da ist (typisch: kurz in WhatsApp wechseln, um den Code zu schicken – das
  Handy trennt dann den WebSocket), meldet er denselben Raum-Code bis zu 90 s lang
  automatisch neu an (nur wenn die App im Vordergrund ist; „ID belegt“ → alle 2,5 s neu).
  Nach mehr als 3 s im Hintergrund wird vorsorglich neu angemeldet, weil die Verbindung
  auch still abreißen kann. STUN: Google + Cloudflare.
- Ablauf: beide verbunden → Vorraum (ab v0.7.3): „Nächstes Level: Zufall | Nr.“ –
  beide dürfen ein Level wählen, der letzte Wunsch gilt und wird dem anderen angezeigt.
  Ohne Wahl: Zufallslevel ab 11. Ab v0.9.7 nur Level, die **beide Spieler** schon
  freigespielt haben (Wahl und Zufall, `mpMaxLevel()` = kleinerer Stand; den des anderen
  kennt man aus `hello.max`); unter der Auswahl steht „Möglich: Level 1–N“.
  Der Gastgeber tippt „Los geht’s“ → Countdown 3-2-1-Los, Uhr startet bei „Los“.
  Die Wahl gilt für eine Runde; im Ergebnis-Fenster kann man fürs nächste Level neu wählen.
- Spielstand (ab v0.7.3): Siege beider Spieler werden über alle Runden im selben
  Raum gezählt und nach jedem Level im Ergebnis-Fenster gezeigt („Stand Nino 2 : 1 Max“).
- HUD zeigt Name und Fortschrittsbalken des Gegners live. Neustart nach
  Verlust ist möglich, die Uhr läuft weiter. Wer zuerst fertig ist (kleinere
  Zeit), gewinnt: +20 Münzen (ab v0.7.3, vorher 30). Danach „Revanche“ (neues Level) oder Menü.
- Verlässt der Gegner das Duell oder bricht die Verbindung ab, gibt es eine Meldung.
  Keine Boni, kein Einfluss auf Level-Fortschritt oder Sterne.

## 7e. Koop zu zweit (ab v0.7.0)

- Im Menü „Mehrspieler“ → „Koop-Raum erstellen“; der zweite Spieler tritt wie beim
  Live-Duell mit dem 4-stelligen Code oder Link bei (gleiche Verbindung, WebRTC).
- Beide spielen dasselbe Level gemeinsam. Der Hof wird geteilt: Die LKWs werden nach
  ihrer Lage sortiert, die linke Hälfte gehört dem Gastgeber, die rechte dem Gast
  (bei ungerader Zahl einer mehr für den Gastgeber). Eine gestrichelte Linie trennt
  die Hälften, die Hälfte des Partners ist leicht abgedunkelt, seine LKWs tragen ein
  Abzeichen mit seinem Anfangsbuchstaben. Paletten, Rampen und Buchten sind gemeinsam.
- Der Gastgeber führt alle Züge aus: Tippt der Gast, schickt er nur den Wunsch; der
  Gastgeber prüft ihn und sendet den Zug an beide in derselben Reihenfolge. So bleiben
  beide Spiele exakt gleich (Spiellogik ist deterministisch). Kann ein LKW nicht los,
  bekommt der Gast die gewohnte Rückmeldung. Weichen die Spiele doch ab, startet der
  Gastgeber das Level für beide neu.
- Keine Boni. Gewinnen bringt beiden 25 Münzen (ab v0.7.3, vorher 40); der Gastgeber
  wählt „Weiter“ oder „Nochmal“, der Gast wartet. Neustart über das Menü ebenfalls nur gemeinsam.
- Level (ab v0.7.3): wie beim Live-Duell – Vorraum mit „Zufall | Nr.“, beide dürfen
  wählen; „Weiter“ nimmt das gewählte Level, sonst ein Zufallslevel ab 11 – beides
  ab v0.9.7 nur Level, die beide schon freigespielt haben.
  (Vorher: höchstes gemeinsam freigeschaltetes Level, dann der Reihe nach.)

## 8. Fairness-Garantien (Level-Pipeline)

1. **Generator** stanzt eine Stau-Form (Kreis, Herz, Stern, Raute, Ring, Kreuz,
   Sanduhr, Pfeil, Welle …) und füllt sie dicht mit LKWs – nur so, dass sich
   der Hof immer räumen lässt. Der Hof steht immer gerade (ab v0.5.1; früher um
   45° gedreht, das machte die LKWs nur kleiner). Ab Welt 2 stehen zusätzlich
   LKWs **kreuz und quer** in beliebigem Winkel (Anteil `chaos`: Welt 2 bis
   knapp 20 %, dann pro Welt rund +10 %, in Welt 10 bis 85 %).
   Wer wen blockiert, wird geometrisch berechnet (`js/core/geom.js`): Ein LKW
   kommt raus, wenn der Streifen vor ihm, so breit wie er selbst, frei ist.
   Für LKWs im Raster ist das genau die alte Regel (Nachbarspuren stören nie).
2. **Referenz-Partie**: Der Generator spielt das Level mit der echten
   Spiellogik und legt dabei die Paletten-Schlange fest. Die gespielte Lösung
   wird mitgespeichert (`sol`) und beim Prüfen nachgespielt. Jedes Level ist
   damit garantiert ohne Boni lösbar.
3. **Spielraum**: Nur Level 1–2 lassen Rampen frei; alle anderen Level keine
   (ab v0.5.4 auch die Welt-Einstiegslevel nicht mehr).
4. **Schwierigkeit über Fallen** (ab v0.5.0): Die alte Messung (Erfolgsquote
   simulierter Spieler) passte nicht – Spieler schafften alles beim ersten Versuch,
   und der Solver löste jedes Level ohne einen einzigen Rückschritt. Jetzt wird entlang
   der Lösung an jeder Stelle geprüft, ob einer der zwei naheliegendsten Züge (Farbe am
   Auslauf / bald auf dem Band) das Level unlösbar macht. Jede solche Stelle ist eine
   Falle. Mindestzahl: Level 1–2: 0, Level 3–5: 1, 6–8: 2, 9: 3, 10: 4; danach je
   Welt 2 + ⌊Welt/2⌋, jedes 3. Level +1, Boss-Level +3 (höchstens 7).
   Farben: Level 1: 2, Level 2: 3, Level 3–4: 4, Level 5–6: 5, ab Level 7 sechs, ab Welt 4 sieben, ab Welt 7 alle acht.
   **Zusätzlich ab v0.5.4: simulierter Spieler.** Ein Testspieler, der den
   naheliegenden LKW nimmt, aber Züge meidet, die innerhalb von 2 Zügen sicher
   verlieren, spielt jedes Level 16-mal. Seine Gewinnquote muss in einem Band
   liegen: Level 3: 25–75 %, dann sinkend bis Level 10: 0–25 %; Welt 2: höchstens
   42 %, danach pro Welt rund 3 Punkte weniger (mindestens 12 %), Boss-Level
   höchstens 10 %. Eine Untergrenze verhindert unfair schwere Level. Vorher gewann
   dieser Spieler Welt 1–2 fast immer – genau so leicht fühlten sie sich an.
   Ergebnis v0.5.4 (Gewinnquote Ø je Welt): W1 56 %, W2 32 %, W3 15 %, W4 20 %,
   W5 18 %, W6 23 %, W7 13 %, W8 9 %, W9 5 %, W10 4 %. Mindest-LKW-Zahl je Welt
   (`minTrucks`), Dreiecke ab Welt 6 werden zum Blob (zu wenig Platz). Die
   Mindest-Feldgröße sinkt in späten Welten leicht (Welt 1–3: 24 px, 4–6: 23 px,
   7–10: 22 px), damit genug LKWs hineinpassen.
5. Ausgeliefert werden nur Level, die alle Prüfungen bestehen. Ein Prüf-Tool
   kann jederzeit den gesamten Levelbestand neu verifizieren.

## 9. Optik und Präsentation

- **Ab v0.9.1**: Rote Zähler-Abzeichen an den Menü-Kacheln (z. B. Erfolge) werden nicht mehr abgeschnitten.
- **Ab v0.9.0**:
  - **Levelauswahl als Weltkarte**: je Welt ein geschwungener Straßen-Weg (4 Level pro
    Reihe, Schlangenlinie) über dem blassen Welt-Bild; geschaffte Strecke golden, ein
    kleiner LKW wippt über dem aktuellen Level. Die alte Rasteransicht ist als
    `showLevelsGrid` noch im Code (zum schnellen Zurückwechseln).
    Ab v0.9.1 bleibt der Zurück-Button unten fest sichtbar (vorher erst nach allen Welten).
  - **Sieg-Fenster**: Sterne knallen nacheinander ein, goldener Strahlenkranz hinter
    den Sternen, Konfetti, Zeit und „Neue Bestzeit!“.
  - **Erklär-Spotlight**: beim ersten Auftauchen einer Mechanik wird der Rest des Levels
    abgedunkelt, ein goldener Ring mit Pfeil zeigt auf das neue Objekt (LKW, Tor,
    Schranke, Ampel); das Erklärfenster rückt nach oben bzw. unten. Danach pulsiert der
    Ring noch 2,6 s. **Lexikon** in den Optionen: alle schon gesehenen Erklärungen.
  - **Menü lebt**: Tönung nach Tageszeit (Morgen, Abend, Nacht). Ab v0.9.2 fahren
    detaillierte Fahrzeuge **in der Perspektive des Hintergrundbilds** (js/menu-life.js,
    `.ml-scene` deckt das Bild per cover exakt ab, Positionen in Bildpixeln 1024×2220,
    Fluchtpunkt y≈1069): abwechselnd ein Koffer-LKW in Rückansicht (Pallet-Rush-Schrift,
    Farbstreifen, Rollladen-Verriegelung, Rückleuchten – abends/nachts leuchtend, Abgas-
    wölkchen), der auf der rechten Spur in die Ferne fährt und dabei kleiner wird, und ein
    Gabelstapler mit Fahrer (Helm, Warnweste), Rundumleuchte und drehenden Rädern, der die
    Straße quert – hin mit Kisten-Palette, zurück leer. Im Querformat fährt er kleiner und
    knapp über der unteren Knopfleiste, damit ihn die Menü-Knöpfe nicht verdecken. Nur wenn das Menü sichtbar ist.
  - **Spielstand sichern** (Optionen → Spielstand): Code kopieren oder als Datei
    speichern, Code/Datei laden (mit Rückfrage; der alte Stand wird vorher lokal
    gesichert). Code = „PR1Z:“ + Base64 des gzip-gepackten Spielstands.

- Orientierung an der Spielweise von Bus Traffic Fever (Aufbau, Ablauf,
  Lesbarkeit), aber mit eigener Grafik, eigenem Namen und eigenen Leveln.
- Hochformat, hohe Auflösung (bis 3× Pixeldichte), farbenfrohe 3D-Optik in
  Draufsicht. Von oben nach unten: Halle mit zwei Toren → gerade
  Zulieferbänder → rundes Förderband mit 3 gleich aussehenden, gelb markierten
  Ausläufen (je eine Reihe aus 4 Paletten; Mitte = Bandende unten, links/rechts
  direkt daneben). Jede Rutsche tritt radial genau unter ihrem Auslauf durch eine
  sichtbare Öffnung in der orangen Bandwand aus und biegt dann senkrecht zur
  Rollenbahn ab. Palettenreihen werden so dicht wie
  möglich gelegt, überschneiden sich aber auch in der Kurve nie. Die Kurve ist ein
  Halbkreis (gleicher Radius überall), daher haben die Reihen dort überall den
  gleichen Abstand → je eine Rollenrutsche hinunter zur Rollenbahn (läuft von der Mitte
  nach links und rechts) → je eine Rutsche in jede Parkbucht → Parkbuchten → Ringstraße (Einbahn im Uhrzeigersinn) → Stau im Inneren.
- Der Stau ist ein freier, dichter Haufen ohne Rasterlinien auf hellem Beton,
  in wechselnden Formen; in späteren Welten stehen viele LKWs schräg und
  durcheinander. Der Hof wird mittig und so groß wie möglich eingepasst.
- Größere LKWs zum leichteren Tippen (ab v0.9.9): Hofrand 3 statt 8, untere Ringstraße
  läuft hinter der Boni-Leiste, Rollenbahn im Hochformat 14 näher an der Fabrik,
  Obergrenze der Feldgröße 34 (hoch) / 52 (quer) statt 30 / 40. Boni-Knöpfe kleiner
  (hoch 50–64 px statt 62–82, quer 40–58 statt 46–70). Die Ringstraße bleibt 30 breit
  und mit Abstand zum Bildrand (hoch x 19 / 371, quer bis VW − 20) – in v0.9.9 war sie
  26 breit am Rand, da passten fahrende LKWs nicht mehr drauf und die Ausfahrt war kaum
  zu sehen (v0.9.10 zurückgenommen). Ergebnis z. B. Level 325 auf 375×812: Feld 24,3
  statt 22,7 (+7 %), quer 40,1. Plaketten größer: Kühl-LKW cell × 0,5 (an der Rampe
  11 statt 9) mit größerer Zahl, Eilauftrag cell × 0,46, Koop-Abzeichen cell × 0,36,
  Konvoi-Kupplung cell × 0,3.
- Torhallen (ab v0.5.1) stehen ganz außen am Stau, das Tor zeigt in den Hof.
  Die Halle ist 1,2 Spuren breit und 2,5 Felder tief (ein LKW passt hinein),
  graues Dach mit Oberlicht, orange Kante, offenes Tor mit Warnstreifen; die
  Zahl der wartenden LKWs steht auf dem Dach. Neue LKWs fahren unter dem
  Hallendach hervor.
- Schranken (ab v0.5.3) sehen aus wie echte Schranken: hohe rote Antriebssäule
  mit Signallicht (rot/grün), dicker rot-weißer Schlagbaum über die ganze Spur,
  gelber Auflagepfosten, Warnstreifen und Haltelinie am Boden; in der Höhe
  passend zu den LKWs. Die orange Zahl zeigt die noch nötigen Abfahrten.
- Verkehr: LKWs fahren vorwärts aus dem Stau, ordnen sich auf der Ringstraße
  ein, setzen rückwärts in ihre Bucht und fahren nach rechts ab. Vorfahrt hat,
  wer zuerst losgefahren ist; niemand fährt ineinander.
  Stau-Schutz (ab v0.7.6): Ein LKW reiht sich hinter einem Älteren, der auf seine
  besetzte Bucht wartet, nur ein, wenn er selbst auch noch auf eine Bucht wartet.
  Ist seine Bucht frei, schiebt er sich vorbei. Sonst konnte sich alles verklemmen:
  Der Wartende brauchte erst Paletten, die vorne in der Schlange für die LKWs hinter
  ihm lagen. Notbremse: Wer 9 s blockiert steht, obwohl seine Bucht frei ist, fährt
  vorsichtig durch. Dauertest: `tools/traffictest.js` spielt Level im Zeitraffer
  (unsichtbare Ansicht, virtuelle Uhr) und meldet Stillstand auf der Straße.
- Level-Start-Banner (Fix v0.7.6): Das Ausblenden bricht nicht mehr ab, wenn es
  zweimal kurz hintereinander angestoßen wird, und die „Sehr schwer“-Animation
  überdeckt das Ausblenden nicht mehr (das Banner blieb sonst stehen).
- Pink (ab v0.7.6 `#ff6ad6`, Symbol ✿) ist deutlich rosa-violett und damit klar
  von Rot (`#ff0a1e`) zu unterscheiden.
- Die drei Ausläufe arbeiten gleichzeitig (ab v0.4.9): Jeder schickt seine Paletten der
  Reihe nach über seine eigene Rutsche, mehrere Rutschen laufen parallel.
- Seitenregel (ab v0.6.4, Teil der Spielregeln in `js/core/model.js`): Das linke
  Zulieferband beliefert nur den linken und den mittleren Auslauf, das rechte nur den
  rechten und den mittleren. Kein Block fährt quer über die Mitte, es gibt immer genau
  eine gelbe Reihe je Auslauf. Hat ein Band keinen Block mehr, bleibt sein Auslauf leer.
  (v0.6.3 hatte stattdessen einen zweiten gelben Warteplatz – verworfen.) Die
  Darstellung übernimmt die Plätze aus der Spiellogik; ein neuer Block rückt erst
  nach, wenn die Paletten des vorigen sichtbar weg sind. 297 der 300 Level waren mit
  ihrer Lösung weiter lösbar, nur 48, 86 und 101 wurden neu erzeugt.
- Fabrik und LKWs je Welt (ab v0.7.0, `hall`/`belt`/`truck` in `js/render/themes.js`):
  Die Halle hat je Welt eigene Dach-, Attika-, Wand- und Schildfarben, eine eigene
  Wand (Ziegel in der Fabrik, Holz im Schnee und Wald, Glas in Neon und Flughafen)
  und Dach-Deko (Schnee mit Eiszapfen, Sandwehen, Neonkanten, Moos, Schilf,
  Schornsteine mit Rauch, Container, Radarkuppeln, Goldglitzer). Das Förderband hat
  die Weltfarbe. LKWs: Schnee auf dem Dach (Schneewelt), Staub bzw. Schlamm (Wüste,
  Wald, Fabrik), Zierstreifen und Felgen in Weltfarben, Rundumleuchte (Flughafen),
  Unterbodenleuchte (Neon), Scheinwerfer an bei Abend und Nacht. Die Spielfarbe des
  Aufbaus bleibt immer unverändert.
- Welt-Optik (ab v0.6.5, `js/render/themes.js`): Jede Welt sieht passend zu ihrem
  Namen aus – Boden, Muster, Betonflächen, Beete und Pflanzen: 1 Stadt (Standard),
  2 Hafen (Wasser mit Wellen), 3 Wüste (Sand, Kakteen), 4 Schnee (verschneite
  Tannen), 5 Neon (dunkles Leuchtgitter, Neonbäume), 6 Wald (Moos, Tannen),
  7 Tropen (Sand, Palmen), 8 Fabrik (Kies, olivgrün), 9 Flughafen (Asphalt mit
  Markierungen), 10 Gold (glitzernd, goldene Bäume). Welten 11–12 in warmer
  Abendstimmung (11 Hafen, 12 Herbstwald mit Herbstlaub), 13–15 bei Nacht
  (dunkelblau, leuchtende Laternen: Wüste, Neon, Gold). Eingefärbt wird nur die feste Szene;
  LKWs, Paletten und Bänder behalten ihre Farben, damit das Spiel lesbar bleibt.
- Paletten sehen aus wie echte Holzpaletten mit farbiger Ladung. Beim Laden
  rutschen sie von ihrem eigenen Auslauf über die Rutsche auf die Rollenbahn,
  von dort über die Rutsche der Bucht und hüpfen auf ihren Platz im LKW.
- Transporter, LKW, Sattelzug und Anhängerzug unterscheiden sich deutlich.
- Hauptmenü wie bei einem großen Mobile-Spiel: 3D-Logo, glänzende Knöpfe; im
  Hintergrund spielt sich ein Level von selbst.
- Spielszene, LKWs und Paletten werden per Code gezeichnet (Canvas 2D, in
  voller Geräteauflösung). Logo, Menühintergrund, Booster-Icons,
  Sieg/Niederlage-Bilder und die 10 Welt-Banner sind eigene, per KI
  (ChatGPT) erzeugte Bilder in `assets/`; Originale liegen außerhalb des
  Repos in `pallet-rush-quellbilder/`.
- Einheitlicher, cleaner Stil: ruhige, helle Flächen, sehr kräftige reine
  Farben, plastische 3D-Objekte mit Licht von oben links und weichen
  Schatten nach rechts unten; keine Rausch-Texturen.
- LKWs im Hof berühren sich nie (Maßstab 0,9 des Rasters, ab v0.5.4; vorher 0,77).
- Damit die LKWs gut antippbar bleiben, ist ein Feld im Hochformat mindestens
  24 px groß (iPhone-Maß, Hof 300 × 204 px). Der Generator verwirft Level, deren
  Stau dafür zu breit oder zu hoch ist. Ein Tipp zählt auch knapp neben einem
  LKW (bis ein gutes halbes Feld); dann gilt der nächstgelegene LKW.
- Boni als runde, glänzende Medaillen-Buttons; alle Buttons metallisch
  glänzend mit Lichtreflex.
- Spielgefühl: Bildschirmwackeln bei Ruck/Abfahrt, Konfetti bei vollem LKW,
  Combo-Lob („Super!“, „Klasse!“ …) bei schnell hintereinander vollen LKWs,
  Konfetti-Regen beim Sieg, fliegende Münzen.
- Lebendiges Hauptmenü: atmender Hintergrund, rotierende Lichtstrahlen,
  ziehende Wolken, Funkeln, einfliegende Buttons.
- Ruhig: keine hektischen Dauer-Animationen. Bewegung als Reaktion auf
  Aktionen, die Bänder laufen gleichmäßig.
- Befriedigende Abfahrt: das Rolltor schließt, ein grüner Haken erscheint,
  Hupe, der LKW fährt mit Abgaswölkchen davon.
- Hauptmenü mit Bild-Hintergrund und Logo, grüner Haupt-Knopf „Spielen“.
- Farbsymbole (● ▲ ■ ★ …) für Farbenblinde lassen sich in den Einstellungen
  einschalten (Standard: aus).

- Tutorial: In Level 1–2 zeigt eine animierte Hand auf den nächsten LKW der
  Referenzlösung, bis das Level einmal geschafft ist.
- Ladebildschirm mit Logo, Level-Start-Banner, Fortschrittsleiste im HUD,
  Ladezähler („12/24“) unter jedem angedockten LKW, Rampenampeln.

## 10. Audio und Haptik

- Soundeffekte und Musik werden per Web Audio erzeugt, ohne Audiodateien und
  damit ohne Lizenzfragen.
- Standard: Sounds an, Musik an, Vibration an. Alles einzeln schaltbar.
- Vibration funktioniert nur auf Android. iPhone-Browser unterstützen das
  technisch nicht.

## 11. Sprache

Deutsch und Englisch, standardmäßig nach Gerätesprache, in den Einstellungen
umschaltbar.

## 12. Technik

- Reines HTML5/JavaScript (ES-Module), kein Build-Schritt, keine Abhängigkeiten.
- Hosting: GitHub Pages, Repository `pallet-rush`.
- Strikte Trennung:
  - `js/core/` reine Spiellogik (keine Grafik, kein DOM), genutzt von Spiel,
    Solver und Generator
  - `js/render/` Canvas-Darstellung und Animation
  - `js/ui/` Menüs und Dialoge (HTML/CSS)
  - `js/data/` Leveldaten (generiert und geprüft)
  - `tools/` Level-Generator, Solver-Oberfläche, Dev-Server
- Spielstand in `localStorage` mit Schema-Version und Migrationskette. Vor
  jeder Migration wird eine Sicherung angelegt, ein unlesbarer Spielstand
  wird nie überschrieben, sondern gesichert.
- Versionsnummer in `js/version.js`, sichtbar im Hauptmenü.
- Credit „created by Nino Bernhardt“ im Hauptmenü.
- Offline spielbar: Service Worker `sw.js` (Code network-first, Bilder
  cache-first, Cache-Version = `VERSION`; auf localhost nur mit `?sw`).
- Homescreen-App im Modus `standalone` (ab v0.4.2). `fullscreen` ließ unter iOS 26
  unten einen Streifen in Höhe der Statusleiste (62 px): Die Webansicht war nur
  894 statt 956 px hoch, CSS kann darunter nicht zeichnen.
- Ab v0.4.3: Statusleiste `black` (nicht durchscheinend). iOS 26 gibt der App
  ohnehin nur Bildschirm minus Statusleiste; so liegt die Ansicht darunter und
  reicht bis ganz unten. Kein Auffüllen per `screen.height` mehr (rutschte ins
  Unsichtbare).
- Auto-Update (ab v0.4.1): beim Start, bei Rückkehr in die App und alle 5 Min.
  wird `js/version.js` online geprüft; ist sie neuer, lädt die App neu – nur im
  Menü (nie im Level, Duell oder Dialog), höchstens einmal pro Version und Sitzung.
- Vorbereitet für einen späteren Store-Release (PWA-Manifest; später z. B.
  mit Capacitor verpackbar).
- Sieg-Absicherung (ab v1.1.4): Meldung von Sieg/Niederlage kommt sonst erst, wenn alle
  Animationen ruhen. Hängt eine Animation (z. B. ein Gabelstapler-Einsatz), meldet die
  Ansicht das Ende nach 6 s trotzdem und schreibt die blockierenden Animationen nach
  `localStorage['palletrush.stuck']` (Diagnose). Zusätzlich prüft `main.js` jede Sekunde:
  Steht das Spiel auf „gewonnen“ ohne Siegfenster, erscheint es nach spätestens 12 s.
  Der Sieg wird nur einmal verbucht (`wonHandled`).
- Angefangenes Level fortsetzen (ab v1.1.8, `js/run.js`): Nach jedem Zug und Joker sowie beim
  Wechsel in den Hintergrund liegt der laufende Stand (auch der für „1 Zug zurück“, Zeit,
  Fehltipps, Kombos, Joker-Zählung) unter `localStorage['palletrush.run']`, das Tageslevel
  unter `palletrush.run.daily`. Der grüne Knopf heißt dann „Weiter“; auch die Levelauswahl
  setzt dasselbe Level fort. Gelöscht bei Sieg, Niederlage und Neustart. Eine Prüfsumme der
  Leveldaten verhindert, dass nach einem Level-Update ein alter Stand geladen wird. Nicht in
  Duell und Koop.
- Entscheidender Zug (ab v1.1.8): Nach einer Niederlage sucht der Solver rückwärts den letzten
  Stand, der noch zu schaffen war, und das Fenster nennt den Zug danach („Entscheidend war
  Zug 15 von 16“). „Ansehen“ zeigt den Hof davor mit dem gefahrenen LKW markiert, verrät aber
  nicht den richtigen Zug. Ohne eindeutiges Ergebnis, bei Zeitablauf und bei zu vielen
  Fehltipps erscheint nichts.
- Hofposition (ab v1.1.8): wird aus allen LKWs des Levels berechnet, auch aus abgefahrenen.
  Vorher sprang der Hof bei „1 Zug zurück“, Extra-Rampe und beim Drehen des Handys.
