# Thymer Flashcards Plugin

> [!NOTE]
> This is a fork of [talal/thymer-flashcards](https://github.com/talal/thymer-flashcards) by Muhammad Talal Anwar. The original project is archived and no longer maintained. See [Changes in this fork](#changes-in-this-fork) for what is different.

A spaced repetition flashcards plugin for [Thymer](https://thymer.com) powered by [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) (Free Spaced Repetition Scheduler).

Create flashcards directly inside your notes using a simple `Question :: Answer` syntax, then practice them with Anki-style spaced repetition.

## Changes in this fork

- **Journal pages are scanned.** Flashcards written in journal pages are found by **Generate**, the **Dashboard** and **Practice**. The original plugin only scanned regular pages.
- **Categories.** Give cards one or more categories from the dashboard, shown as coloured pills.
- **More ways to practice.** Practice the cards of a note, a collection or a category, and choose between the cards that are due and all cards. Practicing all cards does not change your schedule.

## Installation

### From GitHub Release (recommended)

1. Go to the [latest release](https://github.com/brianpdrsn/thymer-flashcards/releases/latest)
2. Download `plugin.js` and `plugin.json`
3. In Thymer, open Command Palette (`Cmd+P` / `Ctrl+P`) → **Plugins** → **Create Plugin**
4. Paste the contents of `plugin.js` into **Custom Code**
5. Paste the contents of `plugin.json` into **Configuration**
6. Save

### From Source

See [CONTRIBUTING.md](CONTRIBUTING.md) for build instructions.

## Flashcard Syntax

Write flashcards anywhere in your notes using the `::` separator:

### Single-line

```
Capital of France? :: Paris
Who created this plugin? :: Claude
```

Each line containing `::` with a non-empty question and answer is treated as a flashcard.

### Multiline (children as answer)

Indented lines (children) below a `::` line are gathered as additional answer content, preserving nesting:

```
Phases of mitosis ::
  Prophase
  Metaphase
  Anaphase
  Telophase
```

You can also combine an inline answer with children for elaboration:

```
Capital of Japan :: Tokyo
  Population ~14 million (metro area)
  Located on Honshu island
```

When both an inline answer and children are present, the inline answer is displayed as the primary answer (centered, full size) and children are shown below as supporting detail (slightly smaller, with indentation preserved).

FSRS metadata is always stored on the `::` line item itself — children are only used for display content.

## Commands

Open the Command Palette (`Cmd+P` / `Ctrl+P`) and search for:

### Flashcards: Generate

Scans **all notes** in your workspace, including journal pages, for lines matching the `Question :: Answer` pattern. New flashcards are initialized with FSRS metadata so they'll appear in your next practice session. Already-tracked flashcards are left untouched.

Run this after adding new flashcards to your notes.

Journal collections are found automatically. If your journal pages are not picked up, add the journal collection's GUID to the plugin configuration:

```json
"custom": {
	"journal_collections": ["<journal collection guid>"]
}
```

### Flashcards: Dashboard

Opens a dashboard panel with a table view of all your generated flashcards. The table includes:

| Column | Description |
|--------|-------------|
| **Parent Note** | The note containing the flashcard — click to open it in a new split panel |
| **Front** | The question (text before `::`) |
| **Back** | The answer (text after `::`, truncated to first line for multiline cards) |
| **Categories** | The card's categories as pills — click **+** to add one, **×** on a pill to remove it, or the pill itself to show only that category |
| **Due** | Next review date (e.g. `Feb 10, 2026`) or `New` if never reviewed |
| **Reviews** | Total number of reviews completed |
| **Last Practiced** | Day, date, and time in 24hr format (e.g. `Tue Feb 10, 2026 16:00`) or `Never` |

Only flashcards that have been initialized via **Flashcards: Generate** appear in the dashboard.

Above the table you can filter the cards by **category**, **collection** and **note**. Pick **Due** or **All cards** and press **Practice** to practice exactly the cards you filtered.

#### Categories

Click the **+** in a card's Categories cell to add a category. Start typing to pick a category you already use, or press `Enter` to create a new one. A card can have several categories. Each category always gets the same colour.

Categories are stored as a meta property (`fc_categories`) on the card's line, so they don't appear as text in your notes.

### Flashcards: Practice All Cards

Opens a practice panel showing all flashcards that are currently due for review.

### Flashcards: Practice This Note / Practice Collection / Practice Category

Practice the cards of the open note, of a collection (the one you have open, or picked from a list), or of a category (picked from a list). You are asked which cards to practice:

- **Due cards** — the cards in that scope that are due now. Ratings update the schedule as usual.
- **All cards** — every card in that scope, due or not. This is extra practice: ratings do **not** change when cards are next due, and a card you rate **Again** comes back at the end of the session.

You can start the same sessions from the dashboard's filters.

### Practicing

For each card:

1. The **question** is shown first
2. Click the card or press `Space` to **reveal the answer**
3. Rate your recall:
   - **Again** (`1`) — Forgot completely, review again soon
   - **Hard** (`2`) — Recalled with significant difficulty
   - **Good** (`3`) — Recalled correctly with some effort
   - **Easy** (`4`) — Recalled instantly, no effort needed

Each button shows the predicted next review interval. After rating, the FSRS algorithm updates the card's schedule and the next card is shown. (In an **All cards** session the schedule is left unchanged.)

A summary screen is displayed when all cards in the session have been reviewed.

## How It Works

- Flashcard metadata (due date, stability, difficulty, repetition count, etc.) is stored as **meta properties directly on each line item** in your notes
- The [FSRS algorithm](https://github.com/open-spaced-repetition/ts-fsrs) schedules reviews based on your ratings, optimizing for ~90% retention
- Cards start in the **New** state and progress through **Learning → Review** as you practice
- Forgotten cards enter a **Relearning** phase with shorter intervals

## Keyboard Shortcuts (Practice Panel)

| Key | Action |
|-----|--------|
| `Space` | Reveal answer |
| `1` | Rate: Again |
| `2` | Rate: Hard |
| `3` | Rate: Good |
| `4` | Rate: Easy |

## FSRS Defaults

| Parameter | Value |
|-----------|-------|
| Target retention | 90% |
| Maximum interval | 365 days |
| Fuzzing | Enabled |
| Short-term learning | Enabled |
| Learning steps | 1m, 10m |
| Relearning steps | 10m |

## Roadmap

- Creation
  - [x] Single-line basic (one direction) cards
  - [ ] Bidirectional cards — front and reverse directions
  - [x] Multi-line cards — children (indented lines) as answer content
  - [x] Dashboard
  - [ ] Cloze (fill-in-the-blank) cards
  - [ ] Image occlusion — select areas of image which become flashcards
  - [x] AI support (Use [Thymer MCP](https://thymer.com/mcp))
- Reviewing
  - [x] Global practice — review all cards
  - [x] Note practice — review cards belonging to a specific note
  - [x] Collection practice — review cards belonging to a specific collection
  - [x] Category practice — review cards with a specific category
  - [x] Practice all cards in a scope without changing the schedule
- Maintenance
  - [ ] Recompute card schedules
  - [ ] Optimize FSRS weights — parameters which control how long FSRS waits before showing you cards again

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, project structure, and release instructions.

## Credits and license

The plugin was created by [Muhammad Talal Anwar](https://github.com/talal) in [talal/thymer-flashcards](https://github.com/talal/thymer-flashcards). Like the original, this fork is released into the public domain under the [Unlicense](UNLICENSE).
