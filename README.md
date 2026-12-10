# Pub Quiz

A small web app for running a "What? Where? When?"-style pub quiz in English:
it shows each question on the big screen, runs the one-minute discussion timer
with sound signals, then shows the answer.

No installation and no build step. Open `index.html` in a browser (Chrome,
Firefox, Safari or Edge), press `F` for full screen and `Space` to begin.

## Running the quiz

Everything is done with the **Space** bar:

1. Title screen → round screen → question.
2. On a question, the first Space **starts the minute**.
3. The next Space shows the **answer** (at any moment, also before the time is up).
4. Space again goes to the **next question**.

Timer and signals (all generated in the browser, no sound files):

| Time  | Signal | Screen |
|-------|--------|--------|
| 0:50  | two short beeps | "10 seconds left", orange |
| 1:00  | gong | "Time! Write down your answers", red, 10-second countdown |
| 1:10  | buzzer twice | "Hand in your answers" |

Other keys:

| Key | Action |
|-----|--------|
| `←` / `Backspace` | back one screen |
| `→` | forward one screen (skipping the timer) |
| `P` | pause / resume the timer |
| `R` | reset the timer |
| `M` | sound on / off |
| `L` | light / dark theme (light is the default; also the button in the bottom-right corner) |
| `T` | play the three signals (sound check before the game) |
| `F` | full screen |
| `Q` / `Esc` | list of all questions and spares; click to jump, or click a spare to put it in place of the current question |

The current position is remembered in the browser, so a page reload continues
where you were. `Home` or the "Start over" button in the status bar (click twice) goes back to the title screen.
Sources are not shown on screen (hidden in `css/style.css`, rule `.meta`).

Tip: browsers only allow sound after the first key press, so press `T` once
before the game starts to check the speakers.

## Questions file

Questions live in [`questions.js`](questions.js): plain JSON assigned to
`window.QUIZ_DATA`, so the app works when opened straight from disk. You can
also drag a `.json` file onto the page to load it instead.

To turn a JSON file into `questions.js`:

```sh
(printf 'window.QUIZ_DATA = '; cat candidates.json; printf ';\n') > questions.js
```

Two formats are accepted.

### 1. Question pool (from the question selection)

This is the format of `candidates.json`. Questions are a flat list, and rounds
refer to them by `id`:

```js
{
  "title": "…",
  "settings": { "discussionSeconds": 60, "warningBeforeEndSeconds": 10, "graceAfterEndSeconds": 10 },
  "rounds": [
    { "title": "Round 1", "questions": ["q01", "q05", …8 ids], "spares": ["q09", "q12"] }
  ],
  "questions": [
    {
      "id": "q01",
      "en": { "question": "…", "answer": "…", "accept": ["…"], "comment": "…", "hostNote": "…" },
      "ru": { … },                                   // ignored by the app
      "source": { "questionUrl": "https://gotquestions.online/question/…" },
      "media": null                                  // or "images/q01.jpg", or {"image": "…"} / {"handout": "text"}
    }
  ]
}
```

While `rounds` is empty, the app shows all questions as one
"All candidates" round, which is handy for previewing them. `hostNote` is not
shown on screen; it appears as a tooltip in the question list (`Q`).

### 2. Rounds with full questions

The original format, see [`examples/sample-questions.js`](examples/sample-questions.js):

```js
window.QUIZ_DATA = {
  "title": "Pub Quiz",                 // title screen
  "subtitle": "…",                     // optional
  "settings": {                        // optional, these are the defaults
    "discussionSeconds": 60,
    "warningBeforeEndSeconds": 10,
    "answerWritingSeconds": 10
  },
  "rounds": [
    {
      "title": "Round 1",              // optional, defaults to "Round N"
      "subtitle": "…",                 // optional, defaults to "8 questions"
      "questions": [ /* questions, in order */ ],
      "spares":    [ /* spare questions, not shown unless swapped in */ ]
    }
  ]
};
```

A question:

| Field | Required | Meaning |
|-------|----------|---------|
| `id` | no | any identifier, e.g. the gotquestions.online question id |
| `text` | yes* | the question; line breaks (`\n`) are kept |
| `image` | no | picture shown next to the question (handout), path like `images/q5.jpg` or a URL |
| `handout` | no | text handout shown in a card next to the question |
| `answer` | yes | the answer, shown big |
| `accept` | no | list of other accepted answers (“Also accepted: …”) |
| `answerImage` | no | picture shown on the answer screen |
| `comment` | no | explanation shown under the answer |
| `author` | no | question author |
| `source` | no | URL or text, or a list of them |

\* A question needs at least one of `text`, `image` or `handout`.

Put pictures in the `images/` folder.

## Scoreboard (`results/`)

`results/index.html` is a separate score sheet for the host: questions grouped by round run down the page and teams
are the columns, so it works on a phone. Tap a cell to count an answer. Teams are edited as a list (one per line) under
"Teams & rounds". Round totals, grand totals and standings update automatically. Rounds and questions
per round are configurable. Everything is kept in the browser's `localStorage`, so it survives a page reload
(but stays on that one device; a private/incognito window forgets it when closed). On GitHub Pages it is at
`/pubquiz/results/`. The interface language (English, German, Russian) is picked from the browser and can be
switched in the header; the choice is remembered per browser.

## Tiebreaker

A round with `"tiebreaker": true` in `candidates.json` is played only if teams are tied. It comes after the last
round, has no "End of round" screen, and its questions have numeric answers: exact answer wins, otherwise the closest.

## Answer pictures

A pool question can carry `media: {answerImage, answerImageCredit}`. The answer screen then shows the picture on the
left with its credit underneath. The pictures are stored in `images/` (resized to at most 1600 px), so
the quiz works offline; `answerImageSource` keeps the original URL. Most are from Wikimedia Commons under free licences,
credited on screen. A picture that fails to load is simply left out.
