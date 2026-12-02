# KI-Rennlabor

Kleine neuronale Netze lernen per Evolution Autofahren, live im Browser.
Sie sehen nur neun Abstände zur Wand, ihr Tempo, ihr seitliches Rutschen, ihren Lenkwinkel und die Zeit bis zur Wand voraus,
und sie müssen das Gelernte auf Strecken übertragen, die im Training nie vorkommen. Im Verkehr enden die Strahlen auch an
anderen Autos.

Drei Modi sind fertig:

- **Fahren lernen:** Zufallsnetze lernen, eine Strecke zu fahren. Wandkontakt beendet die Fahrt.
- **Ausdauer:** Reifen verschleißen, Sprit wird verbraucht und wiegt, Wandkontakt macht Schaden.
  Ein zweites kleines Netz entscheidet einmal pro Runde über Box, Tankmenge, Reifen und Tempo.
  Diese Strategie wird gelernt, es gibt keine programmierte Boxenregel.

- **Teams:** Vier Teams mit verschiedenen Autos (und eines mit größerem Netz) trainieren im
  Gleichschritt auf denselben Strecken, in gemischten Gruppen zu acht im echten Verkehr: Die Autos
  sehen einander, überholen, berühren sich und nehmen dabei Schaden; die Boxenausfahrt hat eine Ampel.
  Im Tab „Rennen“ fahren sie mit Verkehr oder als Geisterrennen gegeneinander, mit Live-Rangliste,
  Überholmanövern, Kontakten und Strategie-Diagramm. Kein Team hat eigene Regeln, und niemand hat den
  Autos Ausweichen oder Überholen beigebracht.

## Ausprobieren

```bash
npm run serve
```

Danach http://localhost:4173 öffnen. Es gibt keine Abhängigkeiten zu installieren.

## Prüfen

```bash
npm test
```

```bash
npm run smoke
```

```bash
npm run proof
```

```bash
npm run proof:ausdauer
```

```bash
npm run proof:teams
```

```bash
npm run proof:fahrer
```

```bash
npm run proof:verkehr
```

- `npm test`: Tests des Simulationskerns (Node, ohne Browser).
- `npm run smoke`: bedient die Seite in einem echten Browser (Playwright muss vorhanden sein).
- `npm run proof`: Lernnachweis „Fahren lernen“ über 10 Startwerte, dauert einige Minuten.
- `npm run proof:ausdauer`: Nachweis „Ausdauer“ über 6 Startwerte samt Vergleich mit festen Strategien, dauert etwa 10 Minuten.
- `npm run proof:teams`: Liga aus vier Teams über 3 Startwerte, danach je 6 Rennen; dauert etwa 20 Minuten.
- `npm run proof:fahrer`: Fahrerqualität nach 150 Generationen über 8 Startwerte auf 40 Kontrollstrecken, im Vergleich zu einem perfekten Fahrer; dauert etwa 5 Minuten.
- `npm run proof:verkehr`: Liga im Verkehr über 3 neue Startwerte, danach je 6 Rennen mit Verkehr und dieselben Autos als Geisterrennen; dauert etwa 30 Minuten.
- `npm run bench`: misst die Rechenzeit pro Generation.

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/core/` | Simulation ohne Browser: Zufall, Netz, Strecke, Generator, Physik, Sensoren, Welt, Verkehr, Evolution, Trainer, Verschleiß und Box, Strategie-Netz, Teams, Liga, Rennen |
| `src/ui/` | Oberfläche: Streckenansicht, Netzansicht, Lernkurve, Probefahrt, Zeichenmodus, Renn-Ansicht, Strategie-Diagramm |
| `index.html` | die Seite |
| `test/` | Tests je Kernmodul |
| `scripts/` | lokaler Server, Messung, Lernnachweis, Browser-Rauchtest |

## Dokumente

- [Design](docs/superpowers/specs/2026-11-27-ki-endurance-rennen-design.md)
- [Plan Stufe 1](docs/superpowers/plans/2026-11-27-stufe-1-fahren-lernen.md)
- [Lernnachweis Stufe 1](docs/stufe-1-nachweis.md)
- [Plan Stufe 2](docs/superpowers/plans/2026-11-27-stufe-2-ausdauer.md)
- [Nachweis Stufe 2](docs/stufe-2-nachweis.md)
- [Plan Stufe 3](docs/superpowers/plans/2026-11-28-stufe-3-teams.md)
- [Nachweis Stufe 3](docs/stufe-3-nachweis.md)
- [Fahrer verbessern](docs/fahrer-nachweis.md)
- [Design Stufe 4](docs/superpowers/specs/2026-11-29-stufe-4-verkehr-design.md)
- [Plan Stufe 4](docs/superpowers/plans/2026-11-30-stufe-4-verkehr.md)
- [Nachweis Stufe 4](docs/stufe-4-nachweis.md)
- [Boxenfunk verbessern (Untersuchung, nicht gelöst)](docs/boxenfunk-nachweis.md)
