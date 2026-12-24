// Every word the kit says by itself. Change any of these to translate it.
export const strings = {
  close: 'Close',
  cancel: 'Cancel',
  working: 'Working',
  notifications: 'Notifications',
  dismiss: 'Dismiss',

  showOptions: 'Show options',
  noMatch: 'No match. Try fewer letters.',
  optionCount: (count) => (count === 1 ? '1 option' : `${count} options`),
  optionMissing: 'Choose an option.',
  optionUnknown: 'Choose an option from the list.',

  chooseDate: 'Choose date',
  changeDate: (date) => `Change date, ${date}`,
  previousYear: 'Previous year',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  nextYear: 'Next year',
  dateMissing: 'Choose a date.',
  dateUnknown: (pattern) => `Type the date as ${pattern}.`,
  dateTooEarly: (date) => `Choose ${date} or later.`,
  dateTooLate: (date) => `Choose ${date} or earlier.`,
  dateUnavailable: 'That date is not available.',

  switchMissing: 'Turn this on to continue.',
};
