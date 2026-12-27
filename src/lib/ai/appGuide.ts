/**
 * The app, described for the assistant — so "where do I mark a warm-up?" gets a
 * path of taps rather than "I can only see your data".
 *
 * ── WHY A HAND-CHECKED MAP AND NOT THE SCREENS THEMSELVES ──────────────────
 *
 * The model never sees the UI; everything it knows about the app is what this
 * file says. So it is written the way the user would describe it — the on-screen
 * English labels in quotes, icons named by what they look like, every hold and
 * hidden tap spelled out — and built from the JSX, not from the header comments,
 * because a header says what a screen was meant to do and the JSX what it does.
 *
 * ── AND WHY IT CANNOT QUIETLY GO STALE ─────────────────────────────────────
 *
 * A guide that names a button the app no longer has is worse than no guide.
 * `appGuide.test.ts` checks that every quoted label below still exists in the
 * source; rename a button and that test names the line to fix here.
 *
 * REJECTED: generating it from the i18n catalogue. The catalogue has the words
 * but not where they are, and "where" is the whole question.
 *
 * Sent with the chat (`aiPrompts.ts`): "where is X" is asked from the chat. The
 * map is about 14 KB — the price of the answer being right, paid once per
 * request against a context often larger.
 */

/** How to use the guide — the rules, kept apart from the map they apply to. */
export const APP_GUIDE_RULES = `APP GUIDE. Below is a map of this app's screens and controls. Use it whenever the user asks where something is, how to do something in the app, what a button does, what the app can do, or asks for a guide or documentation.
- Answer "where/how" with the exact path of taps as a short numbered list in one "text" block (e.g. "1. "Settings" in the Workout screen's header. 2. "AI coach settings" row. 3. ..."), naming the labels on the buttons. Mention a hold or hidden tap explicitly — those are what users miss.
- The app is in English only; quote the labels exactly as the map gives them.
- For "what can this app do" or a full guide: one "summary" block per part of the map with notes (at most 4 notes each, short), then offer to explain any part.
- If the user could do it through you (the "AI coach" part of the map lists what you can change), say so and offer it — but still say where it is in the app.
- Never describe a screen, button or feature the map does not contain. If it is not there, say the app does not have it. This app is one log; it has no screens for anything else.`;

const CONVENTIONS = `APP MAP
Conventions: "tap" = short press, "hold" = long-press. Labels in quotes are the exact on-screen English text; every button carries a word (the only leading icon is the chevron on "Back"). Rows that open something end with ›. A switch shows "On" or "Off" beside it. Reordering is done with "Move up" / "Move down" buttons; a hold-and-slide, where it exists, is only a shortcut. Most destructive actions show an "Undo" toast for a few seconds; the rest ask first.`;

const NAVIGATION = `## 1. Navigation

### Bottom nav bar
- Three items: "Workout" (where the app opens), "Quick start" (the round button in the middle: starts a workout straight away) and "History". The active one is marked.
- Hidden on pushed screens, during a workout and while a sheet is open. Android Back (or the "Back" button top-left) on a pushed screen goes back one screen; Back on "History" goes to "Workout"; Back on "Workout" asks for a second press, then leaves the app.

### Workout screen header
- Labelled buttons: the "AI" pill (opens the AI chat; lit once a key is connected), "Routines" (the routine list and the exercise library) and "Settings" (every setting, the backup and the AI coach). Each opens as a pushed screen with "Back".
- The AI coach is also in Settings: "Ask the AI coach", "Weekly review" and "AI coach settings".`;

const WORKOUT_MAP = `## 2. Workout

### Workout screen (nav: "Workout")
- Header: the "AI" pill, "Routines" and "Settings".
- While a workout runs: an "In progress" card at the top — tap it to go back to the workout.
- Otherwise "Next up": the routine the routine order (or the last workout) points to, its exercises with your last top set, and one big "Start" button. "Or pick another": each other routine with its own "Start"; tap a routine's name to open it without starting.
- "This week" (the days of this week, trained ones marked) — tap it to open the "Calendar" of every month, scrolling back through the months with each trained day marked. "Recent" workouts (tap one → History with it open), and "Progress" ("Graphs", "Muscle map", "Body").
- Empty state (no routines): "Create a routine", "Set up a routine order", "Start an empty workout".

### Starting a workout
- "Start" (on Workout or on a routine in "Routines") opens the routine and starts the clock; "Quick start" in the nav starts one straight away.
- A routine opened without starting shows "Start workout" at the bottom; logging the first set also starts the clock.

### Live session screen
- Header: "Back" (leaves the screen; the workout KEEPS RUNNING), the title, the time, and "Session options": "Add an exercise", "Auto-start rest" ("Rest timer starts when you log a set"), "Stop and exit…" (asks "Stop and exit without saving?").
- Rest bar while resting: buttons that take off or add 15 s, "Pause" / "Resume", "Skip"; it says what is next.
- Timed sets: "Start now" skips the get-ready count; "Stop" logs what the clock read; "Done" logs the target; "Cancel" / "Cancel set" throws the set away. Rounds: "End round" and "Stop rounds".
- Exercise cards: tap one to open it ("Open ›"). Each set row shows the set number, last time's numbers, weight and reps, and a "Log" button — pre-filled from last session, so an unchanged set is one tap; tap again to undo. Tap a weight or reps to change it first.
- Tap a set number for "Move up", "Move down" and "Remove" on that set. Each card also has "Move up" / "Move down" / "Remove exercise", "Add warm-up" / "Remove warm-up", and "Rest, targets and cue" (the exercise's settings).
- "Focus mode" ("one set, big buttons") floats at the bottom above "Finish workout", so it stays in reach however far the list is scrolled.

### Focus mode ("Focus mode")
- One set at a time, with the weight and reps in huge numbers readable from across the room. Under each number, big buttons step it (minus / plus one weight step, minus / plus one rep); "Done" logs the set and starts the rest. While resting: "Pause" / "Resume", "Skip rest", and "Change" to adjust the next set's weight and reps. "Exit focus" (or swipe down, or Back) returns to the list.

### Finish ("Finish workout")
- "Time", "Sets", "Volume"; "How did that go": "Easy" / "Right" / "Brutal".
- If the session changed the plan: "Changed from the plan", with a button that also updates the routine. "Save workout" saves without touching the routine; "Keep training" goes back to logging.

### Routines ("Routines" in the Workout screen's header)
- "Routine order" (On or Off, and how many steps), the "Exercise library", and "Your routines" — each with "Start" and "Edit".
- "New routine" opens a blank routine in the editor; "Build one for me" makes a random one (pick muscles and length in "Random routine options", the app fills it in).

### Routine editor ("Edit" on a routine)
- "Routine name"; each exercise with its "Sets", "Reps" and "Rest" ("Use default rest", "No rest"), "Move up" / "Move down" and "Remove"; "Add exercise"; "Duplicate routine"; "Delete routine" (asks); "Save routine". Leaving with unsaved edits asks "Discard your changes?".
- A random routine has "Roll" in the header to roll it again.

### Routine order ("Routine order")
- "Use this order" switch (the Workout screen then shows the next routine from this list). Under "The order", each step: its number, the routine, "Move up" / "Move down", "Make next" (or the "Next up" mark), "Remove". "Add a step"; "Start again from step 1"; "Save order".

### Exercise library
- "Search exercises" (by name, muscle or equipment), "Filter by muscle group", "Recently used", exercises by muscle group, "Create exercise". "Edit list" → "Delete" on each row (asks); "Done editing".
- Tap an exercise → its history: "Best set", "Estimated max (e1RM)", "Records", "Top weight", "Past sessions"; "Edit exercise" in the header.

### New / edit exercise
- "Exercise name", "Muscle group", how it is counted (reps, time, rounds…), "Sets", "Target reps", "Starting weight", "Weight step", "Default rest", the form cue ("Shown on the exercise card during your workout."), the rep ladder ("Find my max in the next workout"); "Delete exercise" (asks); "Save exercise".

### History (nav: "History")
- "Log", "Calendar" and "Progress". The log groups workouts by week ("This week", "Last week"); tap one to open it; it shows "Sets per muscle group".
- An open workout: "Tap a set to correct it"; "+ Add a set", "Remove exercise", "+ Add an exercise", "Edit name, start and length", "Move to another day" (pick a day, "Move here"), "Set the workout number", "Delete this workout" (asks).
- "Calendar": trained days are marked; pick one, then "Open in the log".
- "Progress": "Best set", "Records", "Body weight", volume and workouts per week; "Muscle map".

### Body weight (Settings → "Bodyweight log", or "Body" on the Workout screen)
- "Today’s weight": tap the big value to type it, or change it with the buttons; "Log weight" records it. "Weigh-in reminder" shows whether the reminder is on.

### Muscle map
- "This week" or "4 weeks" (on average); "Earlier week" / "Later week"; "Front" and "Back view"; "Pick a muscle group below, or tap the map, to see its sets."`;

const SETTINGS = `## 3. Settings ("Settings" in the Workout screen's header) — one scrolling page, in sections; changes save as you go
- Numbers are rows that open a small sheet with worded buttons (e.g. "15 s less" / "15 s more") and "Done".
- "Training": "Weight units" ("Kilograms (kg)" | "Pounds (lb)"); "Rest between sets"; "Rest between exercises"; "Weekly sets goal per muscle" (a goal per muscle group, "Set a goal" / "Clear goal"); "Start rest timer automatically"; "Make every exercise a rep ladder".
- "Timers and sound": "Timer buttons add or remove"; "Get-ready countdown"; "Beep for the last"; "Sound"; "Vibration"; "Keep the screen on"; "Notify me when a timer ends"; "Test the beep (3 · 2 · 1 · go)".
- "Bodyweight and reminders": "Bodyweight" (the number volume uses; its sheet also has "Clear my bodyweight"); "Bodyweight log" (→ the Bodyweight screen); "Remind me to weigh in" with "On which days" and "At what time".
- "Data and backup": "Last backup" status; "Back up automatically"; "Save a backup file"; "Restore from a backup file" (asks); "Workouts on disk" (only shown when something is off).
- "AI coach": "AI coach settings", "Ask the AI coach", "Weekly review" (asks the AI coach to look over your last week).
- "About": "Momentum Workout" and the version.
- "Start over": "Delete all workout history" (asks) and "Reset settings" (asks; nothing logged is touched).`;

const ASSISTANT = `## 4. AI coach
### Opening
- The "AI" pill in the Workout screen's header, or Settings → "Ask the AI coach" (or "Weekly review"). Without a working key it opens AI coach settings first; after "Test & connect" succeeds, "Try it on your workouts" opens the chat.
### AI coach settings (Settings → "AI coach settings")
- "AI provider": "Gemini", "OpenAI" or "Claude", each with its own key (the row marks which are "Connected"; switching keeps every chat). The chosen provider's key field — "Google AI API key", "OpenAI API key" or "Claude API key" (masked; "Show" / "Hide"), "Paste", "Clear key"; once connected the key in use shows masked with "Copy"; "Model" list (the chosen one is marked "Selected"); "What the AI coach can see"; the pinned "Test & connect" (or "Test again"); "Disconnect" (asks).
### AI chat ("Ask the AI coach")
- Header: "Back", "Past chats", "New chat".
- "Try asking" chips, including "App guide". Type in "Message the AI coach" and tap "Send"; to talk instead of type, tap the mic on your phone's keyboard. In "Past chats", each chat has "Delete" (with "Undo").
- It can do almost anything you can do by hand, through a card you must Apply: create, rename, duplicate or delete routines and exercises; add, remove, move, reorder and re-plan a routine's exercises; edit or reorder the training loop; change any exercise or workout setting (a timed exercise's timer and set length too), including the weigh-in reminder's switch, days and time; set an exercise's rep ladder to find (or retest) its max in the next workout; log today's body weight; correct a past workout (its sets' weight and reps, warm-up marks, add or remove sets and exercises, name, day, start time, length, number, or delete it); and, during a workout, add or remove exercises and sets, add or take off an exercise's warm-up set, reorder the exercises, change weights and reps, and log or un-log a set. Removals are shown in red. A new order is shown as a list on the card with "Move up" / "Move down" on each row to fix it before Apply. It cannot start, finish or discard a workout, run timers, or export, import, back up or reset.
- Answer cards: "Suggested routine" or "Suggested edit" → "Not now", "Edit numbers", and "Add to routines" / "Apply changes"; "Suggested changes" → "Not now" / "Apply changes"; "Suggested training loop" → "Not now" / "Apply loop". Nothing changes until Apply; applying shows an Undo toast.
- Every card can be corrected before Apply. "Suggested changes" and "Suggested training loop" have "Edit" in their corner: on the changes card each row gets a cross to take that change out, minus / plus on a number, and a tap on a name (retyped in a sheet, then "Save") or a choice to switch it; on the loop card, tap a step to train it next, or its cross to take it out. "Done" closes editing; Apply writes exactly what the card shows.
### AI review (from "Edit numbers")
- "Routine name", "Why", "What stood out"; each exercise shows "Was" and "New" with "Skip" (then "Keep" to bring it back) and "Edit numbers" (worded steppers for "Sets", "Reps", "Weight"; tap a number to type it); "Add an exercise"; "Discard suggestion"; the pinned "Apply all suggestions" (or "Add to routines" for a new routine).`;

/** The whole map the assistant is given. */
export function appGuide(): string {
  return [CONVENTIONS, NAVIGATION, WORKOUT_MAP, SETTINGS, ASSISTANT].join('\n\n');
}
