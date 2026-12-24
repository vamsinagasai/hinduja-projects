// Rows take much more room on a phone, so fewer are shown at first.
const FOLD_AFTER = matchMedia('(max-width: 640px)').matches ? 4 : 12;
const search = document.querySelector('#search');
const status = document.querySelector('#search-status');
const sections = [...document.querySelectorAll('.sec')].map((box) => ({
  box,
  title: box.querySelector('h3').textContent.toLowerCase(),
  rows: [...box.querySelectorAll('tbody tr')].map((row) => ({
    row,
    text: [...row.querySelectorAll('.cell')].map((cell) => cell.textContent).join(' ').toLowerCase(),
  })),
  wasOpen: box.open,
  unfolded: false,
}));

document.documentElement.classList.remove('no-js');

function showFolded(section) {
  const folded = !section.unfolded && section.rows.length > FOLD_AFTER + 3;
  section.rows.forEach(({ row }, index) => {
    row.hidden = folded && index >= FOLD_AFTER;
    row.toggleAttribute('data-folded', row.hidden);
  });
  if (section.more) section.more.hidden = !folded;
}

function addShowAll(section) {
  if (section.rows.length <= FOLD_AFTER + 3) return;
  section.more = document.createElement('div');
  section.more.className = 'more';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  button.textContent = `Show all ${section.rows.length}`;
  button.addEventListener('click', () => {
    section.unfolded = true;
    showFolded(section);
    const next = section.rows[FOLD_AFTER].row;
    next.tabIndex = -1;
    next.focus();
  });
  section.more.append(button);
  section.box.append(section.more);
}

function highlight(words) {
  if (!window.Highlight || !CSS.highlights) return;
  CSS.highlights.delete('found');
  if (!words.length) return;
  const marks = new Highlight();
  for (const cell of document.querySelectorAll('.sec:not([hidden]) tr:not([hidden]) .cell')) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.data.toLowerCase();
      if (text.length !== node.length) continue;
      for (const word of words) {
        for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
          const range = new Range();
          range.setStart(node, at);
          range.setEnd(node, at + word.length);
          marks.add(range);
        }
      }
    }
  }
  CSS.highlights.set('found', marks);
}

function runSearch() {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    for (const section of sections) {
      section.box.hidden = false;
      section.box.open = section.wasOpen;
      showFolded(section);
    }
    status.textContent = '';
    highlight(words);
    return;
  }
  let found = 0;
  let places = 0;
  for (const section of sections) {
    let here = 0;
    for (const { row, text } of section.rows) {
      const matches = words.every((word) => text.includes(word) || section.title.includes(word));
      row.hidden = !matches;
      row.removeAttribute('data-folded');
      here += matches;
    }
    if (section.more) section.more.hidden = true;
    section.box.hidden = !here;
    section.box.open = here > 0;
    found += here;
    places += here > 0;
  }
  status.textContent = found
    ? `${found} ${found === 1 ? 'row' : 'rows'} in ${places} ${places === 1 ? 'section' : 'sections'}`
    : 'Nothing found. Try a shorter word.';
  highlight(words);
}

function openLinked() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('.sec')) return;
  if (search.value) {
    search.value = '';
    runSearch();
  }
  target.open = true;
  target.scrollIntoView();
}

for (const section of sections) {
  addShowAll(section);
  showFolded(section);
  section.box.querySelector('summary').addEventListener('click', () => {
    // The click runs before the box toggles, and searching must not overwrite the reader's choice.
    if (!search.value) section.wasOpen = !section.box.open;
  });
}
search.addEventListener('input', runSearch);
search.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !search.value) return;
  event.preventDefault();
  search.value = '';
  runSearch();
});
addEventListener('hashchange', openLinked);
document.querySelector('.contents').addEventListener('click', (event) => {
  // Following the same link twice does not change the address, so hashchange stays silent.
  if (event.target.closest('a')?.hash === location.hash) openLinked();
});
openLinked();

document.querySelector('#print').addEventListener('click', () => print());

let closedForScreen = [];
addEventListener('beforeprint', () => {
  closedForScreen = sections.filter(({ box }) => !box.open).map(({ box }) => box);
  closedForScreen.forEach((box) => { box.open = true; });
});
addEventListener('afterprint', () => closedForScreen.forEach((box) => { box.open = false; }));

document.querySelectorAll('[data-copy]').forEach((button) => {
  const message = button.nextElementSibling;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      message.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(button.previousElementSibling);
      message.textContent = 'Selected. Copy it with your keyboard.';
    }
  });
});
