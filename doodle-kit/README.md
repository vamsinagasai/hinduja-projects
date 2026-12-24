# Doodle Kit

Nine small, accessible web components in plain JavaScript, drawn in a doodle style.

![The Doodle Kit home page: a switch, a combobox filtering options, a date picker, a dialog button and tabs, next to Lappy the laptop and a list of keyboard tasks](../docs/images/doodle-kit-parts.png)

The parts are a button, dialog, tabs, combobox, date picker, switch, tooltip, toast and Lappy, the mascot. The docs site is built with them. It has a live demo, code, options and key table for each part, a theme page that measures contrast as you change colours, and a booking form that uses all nine.

## Run it

From the root of this repository:

```
python3 -m http.server 8806 --bind 127.0.0.1 -d doodle-kit
```

Open http://127.0.0.1:8806 and try the list called "Now put the mouse down".

To use the kit in a page, copy `doodle-kit.js`, `doodle-kit.css` and `src/`:

```html
<link rel="stylesheet" href="doodle-kit.css">
<script type="module" src="doodle-kit.js"></script>

<label for="start">Start date</label>
<doodle-date-picker id="start" name="start" required></doodle-date-picker>
```

![The booking form, with a dialog that asks to check the details](../docs/images/doodle-kit-example.png)

## How it works

- Keyboard behaviour follows the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/). Left and right swap in right-to-left text.
- The switch, combobox and date picker are form-associated custom elements. They send values, validate, reset and follow a disabled fieldset, with no hidden inputs.
- Dates are read, written and laid out in the order of the nearest `lang`.
- Seven colours, a radius and a font are custom properties, so a theme is a few lines of CSS. High contrast (forced colours) and reduced motion are handled.
- The words the kit says itself are in one file, `src/lib/strings.js`, ready to translate.

## Decisions worth a look

**Light or shadow DOM, chosen per part.** An id cannot be reached across a shadow root, and most ARIA relations are ids.

| Part | DOM | Why |
| --- | --- | --- |
| Button, dialog, tabs, tooltip | Light | They wrap your content. A real button submits your form, `method="dialog"` needs its dialog as an ancestor, and `aria-describedby` can reach the tooltip. |
| Combobox, date picker | Shadow | The box, its list and its error point at each other by id, so they live together. The cost: the outer label has to be copied in as `aria-label`. |
| Switch, Lappy, toast | Shadow | Small drawings and styles that a page should not break. The switch itself holds the role and state, through `ElementInternals`. |

**Native first.** The dialog and the calendar are native `<dialog>` elements, so the browser makes the page inert and handles Escape. The trade-off is that Tab can also reach the browser's own toolbar, where the written pattern wraps inside the dialog. The kit keeps the native behaviour.

**No build step.** The browser loads 18 files, 70.7 KB in total or 26.7 KB with each file gzipped (`npm run size`, comments included, not minified). A bundler would make that smaller and save requests. For a kit this size, being able to read exactly what runs seemed worth more.

## Tests

You need Node 20.11 or newer and Chrome. Set `CHROME_PATH` if Chrome is somewhere unusual.

```
cd doodle-kit
npm ci
npm test
```

The tests press real keys in Chrome and check focus, submitted form data and the accessibility tree. They fill the booking form without a mouse, check for sideways scrolling from 320 to 1920 pixels and at 200% text, and run axe on every page, every docs tab and the open popups in all five themes. The only dependencies, puppeteer-core and axe-core, are for these tests.

## Honest limits

- Tested in desktop Chrome only. The code has fallbacks for browsers without `commandfor` and `closedby`, but it has not been run in Firefox or Safari.
- Not tested with a real screen reader. The tests read what Chrome reports to one, which is not the same.
- The combobox takes one value from its list, not free text or several values. The date picker has no time or range.
- There are no TypeScript types.

## Folders

```
doodle-kit.js, doodle-kit.css   what a page loads
src/                            one file per part, shared code in src/lib/
*.html, docs-assets/            the docs site
tests/                          unit, component and docs tests, and size.mjs
```
