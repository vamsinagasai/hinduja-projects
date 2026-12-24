// "Résumé" and "resume" should find each other, in any case.
export function fold(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

// Options with a word that starts with the query come first, then any other match.
export function filterOptions(options, query) {
  const wanted = fold(query);
  if (!wanted) return options;
  const starts = [];
  const contains = [];
  for (const option of options) {
    const label = fold(option.label);
    if (label.startsWith(wanted) || label.includes(` ${wanted}`)) starts.push(option);
    else if (label.includes(wanted)) contains.push(option);
  }
  return [...starts, ...contains];
}
