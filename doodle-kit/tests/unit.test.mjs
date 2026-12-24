import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTheme, contrast } from '../docs-assets/contrast.js';
import { THEMES } from '../docs-assets/themes.js';
import { addDays, addMonths, dateLocale, isIso, monthGrid, startOfWeek } from '../src/lib/dates.js';
import { filterOptions } from '../src/lib/filter.js';

test('only real days count as dates', () => {
  assert.ok(isIso('2028-02-29'));
  for (const wrong of ['2026-02-29', '2026-13-01', '2026-00-10', '26-01-01', '2026-1-1', '', 'soon']) {
    assert.equal(isIso(wrong), false, wrong);
  }
});

test('adding days crosses months, years and clock changes', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addDays('2026-03-28', 2), '2026-03-30');
});

test('adding months keeps the day, or uses the last one', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
  assert.equal(addMonths('2026-01-15', -1), '2025-12-15');
});

test('the week starts on the day the language uses', () => {
  assert.equal(startOfWeek('2026-12-24', 0), '2026-12-20');
  assert.equal(startOfWeek('2026-12-24', 1), '2026-12-21');
  assert.equal(startOfWeek('2026-12-20', 1), '2026-12-14');
  assert.equal(dateLocale('en-GB').firstDay, 1);
  assert.equal(dateLocale('en-US').firstDay, 0);
});

test('a month grid holds each day once, in full weeks', () => {
  for (const [month, days] of [['2026-02-10', 28], ['2026-08-10', 31], ['2028-02-10', 29]]) {
    const weeks = monthGrid(month, 0);
    assert.ok(weeks.every((week) => week.length === 7));
    assert.equal(weeks.flat().filter(Boolean).length, days);
  }
});

test('typed dates follow the order of the language', () => {
  assert.equal(dateLocale('en-IN').read('5/1/2027'), '2027-01-05');
  assert.equal(dateLocale('en-US').read('5/1/2027'), '2027-05-01');
  assert.equal(dateLocale('en-IN').read(' 5-1-2027 '), '2027-01-05');
  assert.equal(dateLocale('en-IN').read('2027-01-05'), '2027-01-05');
  for (const wrong of ['31/2/2027', '5/1', '5/1/27', 'tomorrow', '']) {
    assert.equal(dateLocale('en-IN').read(wrong), null, wrong);
  }
});

test('writing a date and reading it back gives the same day in many languages', () => {
  for (const language of ['en-IN', 'en-US', 'de', 'hu', 'ja', 'ar', 'fa', 'th', 'not a language']) {
    const locale = dateLocale(language);
    assert.equal(locale.read(locale.write('2026-12-04')), '2026-12-04', language);
  }
});

test('the filter ignores case and accents, and puts word starts first', () => {
  const options = ['Manuscript', 'TypeScript', 'Script writer', 'Résumé script'].map((label) => ({ label }));
  const labels = (query) => filterOptions(options, query).map((option) => option.label);
  assert.deepEqual(labels('SCRIPT'), ['Script writer', 'Résumé script', 'Manuscript', 'TypeScript']);
  assert.deepEqual(labels('resume'), ['Résumé script']);
  assert.deepEqual(labels('zzz'), []);
  assert.equal(labels('  ').length, 4);
});

test('contrast matches known values', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#ffffff', '#ffffff'), 1);
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48');
});

test('every theme that ships passes every contrast check', () => {
  for (const [name, tokens] of Object.entries(THEMES)) {
    const failed = checkTheme(tokens).filter((pair) => !pair.passes).map((pair) => pair.label);
    assert.deepEqual(failed, [], name);
  }
});

test('a pale text colour is caught', () => {
  const failed = checkTheme({ ...THEMES.Lavender, '--dk-soft': '#aaaaaa' }).filter((pair) => !pair.passes);
  assert.deepEqual(failed.map((pair) => pair.label), ['Quiet text on the page']);
});
