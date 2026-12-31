# Design

The interface is a tool used many times a day for a few seconds. It should be quick to read and quiet.

## Rules

- **Green means earned.** It appears on score, points and kept habits, and nowhere else.
- **Yellow means one of your top three.** Nothing else is highlighted.
- Everything else is ink on a plain ground. Charts are ink. Only the score is green.
- Category colours are small dots next to a name, never the only sign of anything.
- Lists and lines before boxes. A box holds something you act on, and boxes are not nested.
- No gradients, glass, emoji or decorative icons.
- Words are plain. A bad day is an "Off day", not a failure of the person.

## Logo

A K whose arm is a tick, in highlighter yellow on green. The source is `src/app/icon.svg`. The PNG files and `public/kept.ico` are made from it.

## Tokens

Defined in `src/app/globals.css`, each with a light and a dark value.

| Token | Use |
|---|---|
| `ground`, `raised`, `sunk` | Page, sheet, pressed or empty |
| `ink`, `soft` | Text, secondary text |
| `line`, `line-strong` | Dividers, control borders |
| `mark`, `mark-fill` | Green text, green fill |
| `hl` | Highlighter yellow |
| `clay` | Overdue and destructive |
| `shell-*` | Dark green navigation |
| `--c0` to `--c7` | Category dots |

All text pairs measure at least 4.6 to 1 in both themes.

## Type

Schibsted Grotesk, one family. Weight and size carry the hierarchy. Even-width digits (`nums`) only in columns of whole numbers and in clocks, because this font also widens commas, full stops and colons with them.

## Behaviour

- Ticks respond at once and are undone if saving fails.
- Motion is under 300 ms, never on keyboard actions, and off when the system asks for less.
- Targets are at least 24 px, larger on touch screens.
- Every chart has a table behind "Show as a table".
- On a phone, navigation moves to the bottom and side columns drop below the main one.
