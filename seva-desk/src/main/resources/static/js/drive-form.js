const rows = document.getElementById('rows');
const news = document.getElementById('row-news');
const addButton = document.getElementById('add-shift');
const MOST_SHIFTS = 12;

/** Spring reads the rows by number, so they are numbered again after every change. */
function renumber() {
  const all = [...rows.children];
  all.forEach((row, i) => {
    row.querySelector('legend').textContent = `Shift ${i + 1}`;
    row.querySelectorAll('[data-name]').forEach((input) => {
      const { name } = input.dataset;
      input.name = `shifts[${i}].${name}`;
      if (input.type === 'hidden') return;
      input.id = `shifts${i}.${name}`;
      const field = input.closest('.field');
      field.querySelector('label').htmlFor = input.id;
      const problem = field.querySelector('.problem');
      if (problem) {
        problem.id = `${input.id}-problem`;
        input.setAttribute('aria-describedby', problem.id);
      }
    });
    row.querySelector('[data-remove]').hidden = all.length === 1;
  });
  addButton.disabled = all.length >= MOST_SHIFTS;
}

addButton.addEventListener('click', () => {
  const row = rows.lastElementChild.cloneNode(true);
  // Keep the date and the number of places, which are usually the same, and clear the rest.
  row.querySelectorAll('[data-name=id], [data-name=task], [data-name=from], [data-name=to]')
    .forEach((input) => { input.value = ''; });
  row.querySelectorAll('.problem').forEach((problem) => problem.remove());
  row.querySelectorAll('.field input').forEach((input) => {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
  rows.append(row);
  renumber();
  row.querySelector('[data-name=task]').focus();
  news.textContent = `Shift ${rows.children.length} added.`;
});

rows.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  button.closest('fieldset').remove();
  renumber();
  rows.lastElementChild.querySelector('[data-name=task]').focus();
  news.textContent = 'Shift removed. Save the drive to keep this change.';
});

renumber();
