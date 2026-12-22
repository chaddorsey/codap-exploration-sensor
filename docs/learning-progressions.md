# Learning progressions: what the sensor can measure

The sensor's moves follow Erickson et al. (2019), *Data Moves* (see
[moves.md](moves.md)). This document covers a second alignment: to the draft
data science **Learning Progressions** spreadsheet, "Winter 2027 V2 Release",
Strands A–E. The draft was read from a working copy of the spreadsheet on
2026-12-22.

## What is and is not in this repository

- `docs/lp-catalog.json` holds this project's classification of every statement:
  its code, band, strand, concept number, tier and notes. It does **not** hold
  the statements' text. The spreadsheet is an unreleased draft, so its wording
  stays out of a public repository.
- The statements' text, with the classification beside it, is on the
  explainer page's "Learning progressions" tab. That page is private to its owner.
- `src/sensing/lp-gauges.js` holds the gauges. `src/sensing/lp-codes.js` maps
  each gauge to its statement codes. It is generated from the catalog by
  `node scripts/lp-codes.mjs`.
- `src/codap/dataset-profile.js` reports dataset size and blank cells.

## The sheet, as parsed

There are 718 statements in five strands (A 102, B 155, C 165, D 160, E 136).
Grade bands: K-2 91, 3-5 122, 6-8 151, 9-10 157, 11-12 168, plus 29 in an
"Advanced" column.

Three quirks were found in parsing:

- **Advanced statements have no codes** in the sheet. They are labelled here
  `Adv.<concept><letter>`, taking the letter from the row's other codes
  (e.g. `Adv.D.1.1a`).
- **One code sits inside its statement cell** ("11-12.D.2.1c For
  hypothesis-based questions…"). It was split off.
- **One concept heading reads "how 6-8.C.3.4b"**. Its statement belongs to
  C.3.4.

## Tiers

Each statement was read against what the sensor can see, and given one tier:

| Tier | Meaning | Count |
| --- | --- | --- |
| S | Sensed: an existing move is evidence of the action the statement names | 49 (40 only in part) |
| G | Gauge: a gauge in `lp-gauges.js` is evidence of it | 107 (63 only in part) |
| B | Buildable: measurable from CODAP, but needs a rule or state read not yet built | 31 |
| N | Needs other evidence: no CODAP action shows it | 531 |

**"In part"** means the move or gauge shows the action, and the rest of the
statement (explain, evaluate, justify, recognize) needs other evidence. The
`rest` field names that evidence; the default is `words`.

**Kinds of other evidence** (`cat`), counting tier N only:

- `words`: the student's own explanation, claim or discussion (332).
- `knowledge`: knowing or recognizing something, which needs questions (94).
- `offline`: work outside CODAP, such as collecting data, physical case cards
  at K-2, or media and civic work (50).
- `othertool`: code, machine learning, formal inference or multiple regression (48).
- `task`: depends on the activity's question (7).

**How the catalog was made.** Each concept was given a default kind of other
evidence. Then every statement in a concept where CODAP actions could count
was read and classified one by one. A second pass reviewed every statement
that starts with an action verb but was still at its concept's default; that
pass reclassified 8 statements.

Keyword rules were considered and rejected: they mislabel statements like
"Sort case cards…" (physical, K-2) as sortable in CODAP.

These are one reader's judgments and have not been reviewed by anyone else.

## The gauges

There are 27 gauges in `lp-gauges.js`, plus the dataset profile, 28 in all.
Each gauge replays the move log, so it works the same on a live session and
on one restored from a saved document. The replay keeps the following for
each graph:

- the attribute last put on x, y and the legend, with its type;
- the measures switched on (`togglePlotted…`);
- the models switched on (least-squares lines, movable lines, plotted functions);
- whether cases were hidden.

It also keeps:

- the attributes the student made with a formula, so later grouping by them can be linked;
- the datasets made hierarchical;
- a count of "returns": a data move after a related activity that itself
  followed a data move.

Gauge groups: Graphs (8), Colour (3), Comparing groups (4), Summaries (7),
Models (2), New variables (2), Process (1), plus the dataset profile.

**Not yet checked in live CODAP** (as of 2026-12-22, CODAP v3.2.1):

- **Measure names other than Mean.** `BoxPlot`, `Median`, `StDev`, `Count` and
  `Percent` are inferred from CODAP's `togglePlotted…` naming. Gauges that
  depend on them report "inferred".
- **The graph's id.** The replay assumes measure and model notifications carry
  the same graph id (`values.id`) as attribute notifications.
- (Checked, not a limit: the dataset profile worked live on 2026-12-22.
  `collectionList` answered, and the panel showed "Roller Coasters: 157 cases,
  16 attributes (B.4.3a size for grades 6-8), 2% of cells blank".)
- **The end-to-end test** cannot reach the gauges yet. CODAP 3.2.1 changed the
  graph's attribute menu (see README).

**Known limits:**

- Removing an attribute from a graph is not sensed, so the replay keeps the old
  attribute until another replaces it.
- Switching a measure or model off is not sensed either, so it stays on in the replay.
- `derivedCategory` matches formulas containing `if(`, or a comparison next to
  a quoted label. CODAP's built-in binning of a numeric axis is not sensed.
- `subsetCompare` needs cases hidden on a graph that shows a measure. It does
  not check that the student compared the subset with the full data.
- `datasetProfile` describes the task's data, not the student. Its size bands
  are this project's reading of B.4.3a: each band's limits are taken as
  maxima, so 6-8 is up to 20 attributes and 1000 cases. The Roller Coasters
  sample (16 attributes, 157 cases) is 6-8.

## What would measure the rest

Summarized from the explainer page:

- **words**: ask one question in the plugin at the moment a gauge fires, and
  keep the answer with the move. Reading CODAP text tiles is a second route, not
  yet checked. Score answers against each statement with a rubric. Language-model
  scoring would need to agree with human raters before anyone relies on it.
- **knowledge**: short questions per concept, asked at a related moment or in an
  existing assessment.
- **offline**: teacher observation or uploaded work. Some of this moves into
  CODAP once table edits are sensed.
- **othertool**: logs from the tools or CODAP plugins that provide those methods.
- **task**: the activity declares its question and relevant attributes, and the
  sensor compares them with what the student graphed and filtered.

**Buildable next** (31 statements), largest groups first:

- datasets from simulation plugins such as Sampler (10), plus slider and
  plugin settings (1) and randomization runs (1);
- tests for missing values in formulas and filters (3), plus formulas that
  count blanks (1);
- adjusting models and showing residuals (3);
- the student's own table edits, `createCases` and `updateCases` (2);
- one statement each:
  - case cards;
  - a dataset the student creates;
  - undoing a hierarchy;
  - appending cases;
  - attribute descriptions;
  - graph titles;
  - axis rescaling;
  - bin widths;
  - outliers removed;
  - cleaning before a join.

## Changing the catalog

1. Edit `docs/lp-catalog.json`.
2. Run `node scripts/lp-codes.mjs`.
3. Run `npx vitest run`. The test checks that every code is well formed, and
   that every gauge the catalog names exists.
