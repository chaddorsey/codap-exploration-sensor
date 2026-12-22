# Sensed moves: rules and evidence

The categories follow **Erickson, T., Wilkerson, M., Finzer, W., & Reichsman,
F. (2019). Data moves. *Technology Innovations in Statistics Education,
12*(1).** https://doi.org/10.5070/T5121038001. Section numbers (§) are the
paper's; it has no page numbers. Quotes are verbatim from the eScholarship
PDF, read 2026-12-22.

The paper's definition governs every row: *"We define a data move as an
action that alters a dataset’s contents, structure, or values."* (§2). It
names six core moves (§3) and deliberately sets graphs, models and other data
products apart: *"We made a point about how, in this paper, we do not
consider making a graph to be a data move."* (§3.7.1).

So the plugin sorts what it senses into three families:

| Family | Meaning |
|---|---|
| `data` | One of the six core data moves (§3). |
| `beyond` | Alters the dataset, so it meets the §2 definition, but is not one of the six. Sorting is the paper's own candidate (§3.7.1, §4.1). |
| `related` | Changes no data. The paper's "related activities such as visualization" (§3.7), plus selecting cases, adding a dataset and closing a tile. |

Each rule matches one CODAP Data Interactive notification
(`src/sensing/moves.js`).

- **verified**: that exact notification was seen in a live CODAP v3.
- **inferred**: the rule matches an operation name that has not been seen
  live yet. It may never fire, or may fire for something else.

Sources of verification: **SA**, codap-spirit-animal `docs/DATA-MOVES.md`,
live on codap3.concord.org v3.0.3, 2026-07-07; **ES**, this plugin, live on
v3.1.1, 2026-10-13, by driving CODAP's own interface (payloads in
`test/moves.test.js`).

## The six core data moves

| Move | The paper's definition | Student action in CODAP | Notification | Status |
|---|---|---|---|---|
| Filtering | *"filtering produces a subset of data"* (§3.1) | Graph eye menu → Hide Unselected / Hide Selected / Display Only Selected; Show All Cases | `component` · `hideUnselected`, `hideSelected`, `displayOnlySelected`, `showAllCases` | verified (SA; `hideUnselected` also ES) |
| Filtering | *"filtering removes the irrelevant ones"* (§3.1) | Delete cases | `dataContextChangeNotice[…]` · `deleteCases` | inferred |
| Grouping | *"grouping divides a dataset into multiple subsets"* (§3.2) | Put a **categorical** attribute on a graph axis or legend | `component` · `attributeChange` or `legendAttributeChange`, **and** the attribute's type is `categorical` | inferred (see note) |
| Summarizing | *"Summarizing is the process of producing and recording a summary or aggregate value, i.e., a statistic."* (§3.3) | A formula using `mean(`, `count(`, `median(` … | `dataContextChangeNotice[…]` · `createAttributes` / `updateAttributes` with an aggregate in `result.attrs[].formula` | verified (SA) |
| Calculating | *"Another data move is to create a new attribute, often represented by a new column in a data table."* (§3.4) | Table **+** → new attribute; any formula without an aggregate | `dataContextChangeNotice[…]` · `createAttributes`; `updateAttributes` with a formula | verified (SA) |
| Merging / joining | *"Merging lets analysts combine multiple datasets into one."* Joining *"adds more information—new attributes—about existing cases from a separate dataset"* (§3.5) | A formula using `lookupByKey(` or `lookupByIndex(` | `dataContextChangeNotice[…]` · a formula containing a lookup function | inferred |
| Making hierarchy | *"An analyst may, however, choose to move Age and Gender to a higher level in the hierarchy"* (§3.6) | Drag an attribute left to make a collection | `dataContextChangeNotice[…]` · `createCollection` | verified (SA) |

**Grouping note.** Grouping needs a categorical attribute, because the paper
defines groups as subsets whose cases share the grouping attribute's value
(§3.2). A numeric attribute on a legend colours points by value and makes no
groups. CODAP's notification does not carry the type, so `main.js` looks it
up (`src/codap/attribute-type.js`); if the type cannot be found, the move is
recorded as "Putting an attribute on a graph", never as grouping.

What is verified, and what is not (codap3.concord.org v3.2.1, 2026-12-22):
`get dataContext[X].attribute[name]` returns the attribute's id and declared
type (`Type` → `categorical`); an attribute made with a formula and no type
returns `type: null`, so the lookup then reads the values with
`get dataContext[X].itemSearch[*]` (confirmed: 157 `{ id, values }` items)
and infers the type (numeric only if every non-empty value is a number).
Looking an attribute up by id (`attribute[<id>]`) answered "Attribute not
found", so the lookup goes by name and uses the id only to choose between
datasets that share a name. The `attributeChange`
notification itself was seen live on v3.1.1 for a numeric attribute only, and
`legendAttributeChange` by Spirit Animal on v3.0.3; neither has been seen with
a categorical attribute on v3.2.1, because CODAP 3.2.1 changed the graph's
attribute menu and the end-to-end test could not drive it. So both grouping
rules stay inferred until `npm run test:e2e` is updated for 3.2.1 and passes
its new step, "Grouped a graph by Type (the x axis)". The paper
also says *"One can group without using the conceptual or technical
machinery of hierarchy"* (§3.6), which is why grouping on a graph counts.

**Merging note.** Concatenating rows from another source into an existing
dataset is merging too, but CODAP's notification for added cases
(`createCases`) is the same for typing one new case or undoing a deletion,
so it is not sensed.

## Beyond the core six

| Move | Why it is here | Notification | Status |
|---|---|---|---|
| Sorting | *"If you want those bars ordered by height, you need sorting, which could easily be a data move with many uses."* (§3.7.1) | `dataContextChangeNotice[…]` · any op containing "sort", or `moveCases` | inferred |
| Hiding or deleting an attribute | Removing columns alters a dataset's contents (§2), but the paper's filtering is about cases. | `dataContextChangeNotice[…]` · `hideAttributes`, `deleteAttributes` | inferred |

## Related activities (not data moves)

| Activity | Why it is not a data move | Notification | Status |
|---|---|---|---|
| Making a graph or map | §3.7.1, quoted above | `component` · `create` with `type: graph` or `map` | verified for graph (ES) |
| Putting an attribute on a graph | A numeric attribute on an axis or legend changes the display, not the data | `component` · `attributeChange` / `legendAttributeChange`, type not categorical | verified for axes (ES) |
| Adding a measure to a graph | It produces a statistic but does not record it in the data (§3.3) | `component` · `togglePlotted…` with `isChecked: true` | verified for Mean (SA) |
| Adding a model | *"we might use data moves to prepare for models"* (§2.1): models are a data product | `component` · `toggle LSRL` with `isChecked: true`; other model ops | verified for LSRL (ES); others inferred |
| Selecting cases | Changes no data | `dataContextChangeNotice[…]` · `selectCases` with at least one case | verified (ES) |
| Adding a dataset | A new dataset alone is not a merge (§3.5) | `documentChangeNotice` · `dataContextCountChanged`, **and** the dataset count rose | inferred |
| Closing a tile | Changes no data | `component` · `delete` | inferred |

**Not sensed:** moving or resizing tiles, renaming, editing single values,
clearing a selection, and turning a measure or model *off*. Moving and
resizing still count as *layout* for the model.

**Adding a dataset.** CODAP v3.1.1 sends `dataContextCountChanged` when a
graph is created, with no new dataset (seen 2026-10-13). The plugin therefore
re-counts datasets (leaving out its own *Exploration Log*) and records a new
dataset only when the count went up.

**Selections.** Dragging a selection rectangle sends one notification per
frame. Consecutive selections in the same dataset less than 1.5 s apart are
merged into one entry with the final count (`src/sensing/move-log.js`).

**The plugin's own actions** (loading the sample, writing the log table) are
not sensed: notifications during and up to 3 s after the sample load are
dropped, and notifications about the *Exploration Log* dataset are always
ignored.

## Correction history

Until 2026-12-22 the plugin used codap-spirit-animal's data-move rules, which
counted any legend attribute as grouping, a plotted measure as summarizing,
and any new dataset as merging. Checked against the paper's definitions, those
three did not fit, and they were changed as above. Records saved before then
keep their original labels.
