import { request } from './api.js';
import { $ } from './dom.js';

const dialog = $('#account-dialog');
const form = $('form', dialog);
const fields = [...form.querySelectorAll('[data-field]')];

const TEXT = {
  up: { title: 'Create an account', submit: 'Create account', question: 'Already have one?', other: 'Sign in' },
  in: { title: 'Sign in', submit: 'Sign in', question: 'New here?', other: 'Create an account' },
};

let user = null;
let mode = 'in';
let onChange = () => {};

export const currentUser = () => user;

function setUser(next) {
  const changed = next?.id !== user?.id;
  user = next;
  $('#account-button').textContent = user ? 'Sign out' : 'Sign in';
  if (changed) onChange();
}

/** Loads who is signed in and calls `listener` each time that changes. */
export async function startAccount(listener) {
  try {
    setUser((await request('GET', '/session')).user);
  } finally {
    onChange = listener;
  }
}

/** Call this when the server answers 401: the session ended on its side. */
export const forgetUser = () => setUser(null);

export async function signOut() {
  setUser((await request('DELETE', '/session')).user);
}

function setMode(next) {
  mode = next;
  const text = TEXT[mode];
  $('#account-title').textContent = text.title;
  $('#account-submit').textContent = text.submit;
  $('#switch-text').textContent = text.question;
  $('#switch-mode').textContent = text.other;
  $('[data-field=name]', form).hidden = mode === 'in';
  $('#password-hint').hidden = mode === 'in';
  form.elements.password.autocomplete = mode === 'in' ? 'current-password' : 'new-password';
  showErrors();
}

function showErrors(message = '', byField = {}) {
  $('#account-error').textContent = message;
  for (const field of fields) {
    const error = byField[field.dataset.field] ?? '';
    $('.field-error', field).textContent = error;
    $('input', field).setAttribute('aria-invalid', String(Boolean(error)));
  }
}

async function submit() {
  const { name, email, password } = Object.fromEntries(new FormData(form));
  $('#account-submit').disabled = true;
  try {
    const session = mode === 'in'
      ? await request('POST', '/session', { email, password })
      : await request('POST', '/users', { name, email, password });
    setUser(session.user);
    dialog.close();
  } catch (error) {
    const hasFields = Object.keys(error.fields).length > 0;
    showErrors(hasFields ? '' : error.message, error.fields);
    (form.querySelector('[aria-invalid=true]') ?? form.elements.email).focus();
  } finally {
    $('#account-submit').disabled = false;
  }
}

/**
 * Opens the dialog. Resolves with the user, or with null if it was closed, so
 * the caller can carry on with whatever needed the account.
 */
export function askToSignIn(reason, startMode = 'in') {
  $('#account-reason').textContent = reason;
  form.reset();
  setMode(startMode);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(user), { once: true });
  });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  submit();
});
$('#switch-mode').addEventListener('click', () => {
  setMode(mode === 'in' ? 'up' : 'in');
  (mode === 'up' ? form.elements.name : form.elements.email).focus();
});
$('[data-close]', dialog).addEventListener('click', () => dialog.close());
