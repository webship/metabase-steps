'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions (only hooks: one that notes every request a page sends, one that
// keeps secrets out of webship-js's list of the browser's errors and lets through the one error the app is known to
// log while signed out, and one that removes what a scenario made). It holds what the steps share, and what a project
// can require for steps of its own: the settings (worldParameters.businessIntelligence), signing in and out, the
// admin's own request context (the app's REST API, with a session of its own), and the masking of every secret.
//
// A secret is never shown: not a password (the admin's read from a file only its owner can read; a scenario user's
// random, in memory for that scenario), not the session cookie's or the device cookie's value, not an API session id.
// What a scenario makes (questions, dashboards, collections, users) is removed at its end, each by its exact name, and
// only that: the admin is never touched.

const crypto = require('crypto');
const fs = require('fs');
const { Before, After, AfterStep } = require('@cucumber/cucumber');
// Playwright as webship-js has it (the pack adds no copy of its own).
const { request: playwrightRequest } = require(require.resolve('playwright', { paths: [require.resolve('webship-js/package.json')] }));
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text (with the page's address webship-js adds, "Page: …") is masked.
let current = null;

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

/** webship-js's friendly error, its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

// The budgets of the waits (milliseconds): each is a ceiling, not a pause. A query of the app may take a few seconds.
// Each is webship-js's configured length for the scenario that runs now (waitBudget: WEBSHIP_WAIT_<KIND>, then
// worldParameters.timeouts.<kind> of cucumber.js), which webship-js keeps under its step timeout (45 s), so a wait's
// own message is what fails. `lookup`: something that shows only sometimes (a prompt, a menu); `element`: something
// the page shows (the step length); `request`, `form` and `query`: an answer of the app (the page length).
const WAIT = {
  get lookup() { return webship.waitBudget(current, 'lookup'); },
  get element() { return webship.waitBudget(current, 'step'); },
  get request() { return webship.waitBudget(current, 'page'); },
  get form() { return webship.waitBudget(current, 'page'); },
  get query() { return webship.waitBudget(current, 'page'); },
};

/**
 * The settings of the pack, `worldParameters.businessIntelligence` in cucumber.js: `email` (the admin's sign-in,
 * "admin@example.com" by default), `passwordFile` (a file holding the admin's password; METABASE_PASSWORD_FILE in the
 * environment wins) and `blockOutsideRequests` (false by default).
 */
function settings(world) {
  const own = (world.parameters && world.parameters.businessIntelligence) || {};
  return {
    email: process.env.METABASE_ADMIN || own.email || 'admin@example.com',
    passwordFile: process.env.METABASE_PASSWORD_FILE || own.passwordFile || '',
    // Abort every request of the browser to another address than the app's (each is still noted for the step that
    // checks there were none): the pack's own suite sets it, so a run never reaches anywhere else.
    blockOutsideRequests: own.blockOutsideRequests === true,
  };
}

/** The app's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || world.launchUrl || '';
  if (!url) throw friendly({ message: 'No launch URL is set, so the BI app has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(url).replace(/\/+$/, '');
}

/** The admin's password, read from its file (never from a feature or a command line). */
function adminPassword(world) {
  const file = settings(world).passwordFile;
  if (!file) throw friendly({ message: 'No password file is set for the BI app\'s admin.', hint: 'Set METABASE_PASSWORD_FILE in the environment, or worldParameters.businessIntelligence.passwordFile in cucumber.js: a file only you can read, holding the admin\'s password.' });
  let text;
  try { text = fs.readFileSync(file, 'utf8').trim(); } catch (e) {
    throw friendly({ message: `The BI app's admin password could not be read from its file: ${e.code || e.message}.`, hint: 'Check METABASE_PASSWORD_FILE (or worldParameters.businessIntelligence.passwordFile).' });
  }
  if (!text) throw friendly({ message: 'The BI app\'s admin password file is empty.', hint: 'Write the admin\'s password into it.' });
  if (!world.biSecrets.includes(text)) world.biSecrets.push(text);
  return text;
}

/** A password made for a user of a scenario: random, in memory only. */
function newPassword(world) {
  const p = `Ws-${crypto.randomBytes(15).toString('base64url')}1a`;
  world.biSecrets.push(p);
  return p;
}

/** Every secret taken out of a text: passwords, cookie values and session ids. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  const secrets = [...(world.biSecrets || [])].filter((s) => s && s.length >= 6);
  for (const s of secrets) out = out.split(s).join('…');
  return out
    .replace(/\b(metabase\.(?:SESSION|DEVICE))=[^;\s"']+/gi, '$1=…')
    .replace(/(X-Metabase-Session["']?\s*[:=]\s*["']?)[^\s"',]+/gi, '$1…');
}

/** Escape a text for a regular expression. */
function escape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A list of names of a step: "A", "B" and "C" -> ['A', 'B', 'C']. */
function names(text) {
  return [...String(text).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

/**
 * Wait until fn() gives a truthy value within the budget; returns that value, else the last value read. The reading
 * is webship-js's readUntil (its eventually, bounded by the step's time limit); a read that throws counts as "not yet".
 */
async function until(fn, budget = WAIT.element) {
  return webship.readUntil(current, fn, Boolean, budget);
}

/** A page's or an element's text, its whitespace folded. */
async function text(locator) {
  return (await locator.innerText({ timeout: WAIT.lookup }).catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** The values of the app's cookies now (to keep them out of any text the scenario prints). */
async function noteCookies(world) {
  if (!world.page) return;
  try {
    for (const c of await world.page.context().cookies(base(world))) if (c.value && c.value.length >= 8 && !world.biSecrets.includes(c.value)) world.biSecrets.push(c.value);
  } catch (e) { /* the page is gone */ }
}

/** Open an address of the app; a navigation the app's own redirect cut short (net::ERR_ABORTED) is tried again. */
async function go(page, url) {
  for (let i = 0; i < 3; i += 1) {
    try { return await page.goto(url, { waitUntil: 'domcontentloaded' }); } catch (e) {
      if (!/ERR_ABORTED|interrupted by another navigation/.test(String(e.message)) || i === 2) throw e;
      await page.waitForLoadState('domcontentloaded').catch(() => {});
    }
  }
  return null;
}

/** The app has drawn its signed-in frame: its top bar and its "New" button. */
async function appReady(page) {
  await page.locator('[data-testid="app-bar"]').first().waitFor({ state: 'visible', timeout: WAIT.form });
}

/**
 * Sign in on the page as a user: the sign-in form (its e-mail and password), sent, and waited for until the app has
 * left its sign-in page and drawn its frame. A browser signed in already is signed out first.
 */
async function signIn(world, email, secret) {
  const page = world.page;
  try { await go(page, `${base(world)}/auth/login`); } catch (e) {
    throw failure(page, `The BI app did not answer at ${base(world)}: ${hide(world, e.message).split('\n')[0]}`, { hint: 'Check that it is up at the launch URL.' });
  }
  const user = page.locator('input[name="username"]');
  if (!(await user.waitFor({ state: 'visible', timeout: WAIT.form }).then(() => true, () => false))) {
    await signOut(world);
    await go(page, `${base(world)}/auth/login`);
    await user.waitFor({ state: 'visible', timeout: WAIT.form });
  }
  await user.fill(email);
  // The password set on the field itself, not typed by an action: an action's arguments are what a trace (when a
  // project turns tracing on) keeps.
  await page.locator('input[name="password"]').evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, secret);
  world.biSignedIn = true;
  await page.locator('button[type="submit"]').first().click();
  // Signed in (the sign-in page left), or refused (the form says why): whichever comes first.
  const REFUSED = /Did not match stored password|(?:password|e-?mail)[^.\n]{0,40}(?:incorrect|invalid)|Too many attempts[^.\n]*/i;
  await until(async () => !new URL(page.url()).pathname.startsWith('/auth/') || REFUSED.test(await page.locator('form').first().innerText({ timeout: WAIT.lookup }).catch(() => '')), WAIT.form);
  const left = !new URL(page.url()).pathname.startsWith('/auth/');
  await noteCookies(world);
  if (!left) {
    world.biSignedIn = false;
    const said = (await page.locator('form').first().innerText({ timeout: WAIT.lookup }).catch(() => '')).match(REFUSED);
    throw failure(page, `The BI app did not sign "${email}" in: ${said ? said[0] : 'the sign-in page came back'}.`, {
      hint: 'Check the user\'s e-mail and password (the admin\'s in its password file), and that the user is active.',
    });
  }
  await appReady(page).catch(() => {});
}

/**
 * The open dialog that holds this field (a form's dialog: "Save new question", "New dashboard", "New collection",
 * "Create user"), never an empty one the app keeps in the page (0.64 keeps one).
 */
function dialogWith(page, field) {
  return page.getByRole('dialog').filter({ has: page.locator(`input[name="${field}"]`) }).first();
}

/**
 * Fill a field of a form that may still be setting itself up (a dialog's form sets its first values just after it
 * shows, and on a slow host that can clear what was typed): webship-js's typeLocator clicks it, lets the page settle
 * (the form has set itself up by then), types the value as a person does, and waits web-first until the field holds
 * it; a miss says what the field holds. No retry loop around the fill.
 */
async function fillField(field, value) {
  await field.waitFor({ state: 'visible', timeout: WAIT.element });
  const name = (await field.getAttribute('name').catch(() => '')) || 'the field';
  await webship.typeLocator(field.page(), field, value, { world: current, name: `"${name}"`, timeout: WAIT.element });
}

/** Sign out on the page: the settings menu's "Sign out", waited for until the sign-in page answers. */
async function signOut(world) {
  const page = world.page;
  const menu = page.locator('[data-testid="app-switcher-target"]').first();
  if (!(await menu.isVisible().catch(() => false))) {
    await go(page, `${base(world)}/`);
    if (!(await menu.waitFor({ state: 'visible', timeout: WAIT.lookup }).then(() => true, () => false))) return false;
  }
  await menu.click();
  await page.getByRole('menuitem').filter({ hasText: /^Sign out$/ }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/auth/login'), { timeout: WAIT.form }).catch(() => {});
  world.biSignedIn = false;
  return true;
}

/**
 * The admin's own request context: the app's REST API with a session of its own (the admin signed in through the API,
 * its id sent as X-Metabase-Session), never the page's. Made once a scenario, its session ended at its end.
 */
async function api(world) {
  if (world.biApi) return world.biApi;
  const anon = await playwrightRequest.newContext({ baseURL: base(world), ignoreHTTPSErrors: true });
  let res;
  try {
    res = await anon.post('/api/session', { data: { username: settings(world).email, password: adminPassword(world) }, timeout: WAIT.request, failOnStatusCode: false });
  } catch (e) {
    await anon.dispose();
    throw failure(world.page, `The BI app did not answer at ${base(world)}: ${hide(world, e.message).split('\n')[0]}`, { hint: 'Check that it is up at the launch URL.' });
  }
  if (res.status() !== 200) {
    await anon.dispose();
    throw failure(world.page, `The BI app's API did not take its admin "${settings(world).email}" (it answered ${res.status()}).`, { hint: 'Check worldParameters.businessIntelligence.email and the admin\'s password file.' });
  }
  const body = await res.json();
  await anon.dispose();
  world.biSecrets.push(body.id);
  world.biApi = await playwrightRequest.newContext({ baseURL: base(world), ignoreHTTPSErrors: true, extraHTTPHeaders: { 'X-Metabase-Session': body.id, Accept: 'application/json' } });
  const me = await world.biApi.get('/api/user/current', { failOnStatusCode: false });
  world.biAdminId = me.status() === 200 ? (await me.json()).id : 0;
  return world.biApi;
}

/** A JSON answer of the API (GET), or a failure naming what was asked. */
async function apiGet(world, url) {
  const ctx = await api(world);
  const res = await ctx.get(url, { timeout: WAIT.request, failOnStatusCode: false });
  if (res.status() !== 200) throw failure(world.page, `The BI app's API answered ${res.status()} to ${url.split('?')[0]}.`, { hint: 'Check that its admin can sign in and sees this.' });
  return res.json();
}

/** A request of the API with a JSON body: [status, body]. */
async function apiSend(world, method, url, data) {
  const ctx = await api(world);
  const res = await ctx.fetch(url, { method, data, timeout: WAIT.request, failOnStatusCode: false, headers: { 'Content-Type': 'application/json' } });
  let body = {};
  try { body = await res.json(); } catch (e) { body = {}; }
  return [res.status(), body];
}

// Each kind's own list of the API: it answers at once (the app's search index is filled later, and keeps an item a
// while after it is deleted).
const LISTS = { question: '/api/card?f=all', dashboard: '/api/dashboard?f=all', collection: '/api/collection?archived=false' };

/** The items of a kind (question, dashboard, collection) of this exact name, not archived: [{ id, name }]. */
async function itemsNamed(world, kind, name) {
  const data = await apiGet(world, LISTS[kind]);
  const list = Array.isArray(data) ? data : (data.data || []);
  return list.filter((x) => typeof x.id === 'number' && !x.archived && String(x.name).toLowerCase() === String(name).toLowerCase());
}

/** The one item of a kind of this exact name: refused when there is none, or more than one. */
async function oneItem(world, kind, name) {
  const found = await itemsNamed(world, kind, name);
  if (!found.length) throw failure(world.page, `The BI app has no ${kind} "${name}".`, { hint: `Name a ${kind} by its exact name.` });
  if (found.length > 1) throw failure(world.page, `The BI app has ${found.length} ${kind}s named "${name}": a step acts on one only, never on a guess.`, { hint: `Give the ${kind}s different names, or name another one.` });
  return found[0];
}

/** The database of this exact name: { id, name }. */
async function databaseNamed(world, name) {
  const data = await apiGet(world, '/api/database');
  const list = (Array.isArray(data) ? data : (data.data || [])).filter((d) => String(d.name).toLowerCase() === String(name).toLowerCase());
  if (list.length !== 1) throw failure(world.page, `The BI app has ${list.length ? list.length : 'no'} database${list.length > 1 ? 's' : ''} named "${name}".`, { hint: 'Name a database as its Databases page lists it.' });
  return list[0];
}

/** The users of this exact e-mail (active or not): [{ id, email, is_active }]. */
async function usersByEmail(world, email) {
  const data = await apiGet(world, `/api/user?status=all&query=${encodeURIComponent(email)}`);
  const list = Array.isArray(data) ? data : (data.data || []);
  return list.filter((u) => String(u.email).toLowerCase() === String(email).toLowerCase());
}

/**
 * Every secret out of webship-js's list of the browser's errors, in place, and the errors the app is known to log taken
 * out of it, each only as many times as it was seen happen (noted when the response came, or the page loaded) and no
 * more; any other error, or one of these at another time, stays an error like any other:
 *
 * - while the browser is signed out, its frame asks /api/user/current who is signed in, and is answered 401;
 * - in the step that means a sign-in to be refused, /api/session answered 401, and the page's own log of that answer
 *   ("{status: 401, …}", from the app's own script);
 * - signed in as a user who is not an admin, its frame still asks /api/setting/version-info, and is answered 403;
 * - the app's page carries an onerror attribute on each of its own script tags (onerror="Metabase.AssetErrorLoad(this)"),
 *   which the app's own Content-Security-Policy forbids, so the browser logs "Executing inline event handler violates
 *   the following Content Security Policy directive 'script-src …'" once for each tag counted in the pages it loaded.
 */
const CSP_HANDLER = /^Executing inline event handler violates the following Content Security Policy directive 'script-src /;
function redactErrors(world) {
  const allow = world.biAllow || {};
  const own = (() => { try { return base(world); } catch (e) { return '\u0000'; } })();
  const take = (key) => { if ((allow[key] || 0) > 0) { allow[key] -= 1; world.biKnownErrors += 1; return true; } return false; };
  const kept = [];
  for (const e of world._jsErrors || []) {
    if (e.message) e.message = hide(world, e.message);
    if (e.url) e.url = hide(world, e.url);
    const message = String(e.message || '');
    const url = String(e.url || '');
    if (e.type === 'console.error') {
      if (/status of 401\b/.test(message) && url === `${own}/api/user/current` && take('current401')) continue;
      if (/status of 401\b/.test(message) && url === `${own}/api/session` && take('refused401')) continue;
      if (/^\{status: 401, data: Object\}$/.test(message.trim()) && url.startsWith(`${own}/app/dist/`) && take('refusedLog')) continue;
      if (/status of 403\b/.test(message) && url === `${own}/api/setting/version-info` && take('version403')) continue;
      if (CSP_HANDLER.test(message) && take('csp')) continue;
    }
    kept.push(e);
  }
  if (world._jsErrors) world._jsErrors.splice(0, world._jsErrors.length, ...kept);
}

Before(async function () {
  current = this;
  this.biSecrets = [];
  this.biApi = null;
  this.biAdminId = 0;
  this.biMade = { question: [], dashboard: [], collection: [] };   // names of what the scenario made
  this.biUsers = {};          // { email: password } of the users the scenario made
  this.biRequests = [];
  this.biSignedIn = false;
  this.biAllow = { current401: 0, refused401: 0, refusedLog: 0, version403: 0, csp: 0 };
  this.biRefusing = false;   // in the step that means a sign-in to be refused
  this.biNonAdmin = false;   // signed in as a user who is not the admin
  this.biKnownErrors = 0;
  const page = this.page;
  if (page) {
    page.on('request', (r) => { this.biRequests.push(r.url()); });
    page.on('response', (r) => {
      try {
        if (!this.parameters || !this.parameters.launchUrl) return;
        const own = base(this);
        if (r.status() === 401 && !this.biSignedIn && r.url() === `${own}/api/user/current`) this.biAllow.current401 += 1;
        if (r.status() === 401 && this.biRefusing && r.url() === `${own}/api/session`) { this.biAllow.refused401 += 1; this.biAllow.refusedLog += 1; }
        if (r.status() === 403 && this.biSignedIn && this.biNonAdmin && r.url() === `${own}/api/setting/version-info`) this.biAllow.version403 += 1;
      } catch (e) { /* the page is gone */ }
    });
    // Each page of the app as it was served: its script tags with the app's own onerror attribute, counted.
    page.on('domcontentloaded', async () => {
      try {
        if (!this.parameters || !this.parameters.launchUrl || new URL(page.url()).origin !== new URL(base(this)).origin) return;
        this.biAllow.csp += await page.locator('script[onerror="Metabase.AssetErrorLoad(this)"]').count();
      } catch (e) { /* the page is gone */ }
    });
  }
  if (page && settings(this).blockOutsideRequests && (this.parameters || {}).launchUrl) {
    const own = new URL(base(this)).origin;
    await page.context().route('**/*', (route) => {
      const u = route.request().url();
      return (!/^https?:/.test(u) || new URL(u).origin === own) ? route.continue() : route.abort();
    });
  }
});

AfterStep(async function () {
  await noteCookies(this);
  redactErrors(this);
});

// What a scenario made, removed through the admin's API, each by its exact name and only when exactly one has it: its
// dashboards and questions deleted, its collections archived, its users deactivated (the app keeps a user's history:
// it has no removal). The admin is never touched. Then the browser's errors once more without secrets, and the known
// errors counted.
After(async function () {
  await noteCookies(this);
  const made = Object.values(this.biMade).some((l) => l.length) || Object.keys(this.biUsers).length;
  if (made && settings(this).passwordFile) {
    try {
      for (const [kind, path] of [['dashboard', 'dashboard'], ['question', 'card']]) {
        for (const name of this.biMade[kind]) {
          const found = await itemsNamed(this, kind, name);
          if (found.length === 1) await apiSend(this, 'DELETE', `/api/${path}/${found[0].id}`);
          else if (found.length > 1) console.log(`Not removed: ${found.length} ${kind}s are named "${name}", and the pack removes one it can name, never a guess.`);
        }
      }
      for (const name of this.biMade.collection) {
        const found = await itemsNamed(this, 'collection', name);
        if (found.length === 1) await apiSend(this, 'PUT', `/api/collection/${found[0].id}`, { archived: true });
      }
      for (const email of Object.keys(this.biUsers)) {
        if (email.toLowerCase() === settings(this).email.toLowerCase()) continue;
        const found = (await usersByEmail(this, email)).filter((u) => u.id !== this.biAdminId && u.is_active);
        if (found.length === 1) await apiSend(this, 'DELETE', `/api/user/${found[0].id}`);
      }
    } catch (e) { /* the app is gone: nothing to remove */ }
  }
  if (this.biApi) {
    await this.biApi.delete('/api/session', { failOnStatusCode: false }).catch(() => {});
    await this.biApi.dispose().catch(() => {});
  }
  this.biApi = null;
  redactErrors(this);
  if (this.biKnownErrors && this.attach) this.attach(`The app's known browser errors let through (see the README: The browser's errors): ${this.biKnownErrors}.`, 'text/plain');
});

module.exports = {
  WAIT, settings, base, adminPassword, newPassword, hide, escape, names, until, text, noteCookies, go, appReady, signIn,
  signOut, dialogWith, fillField, api, apiGet, apiSend, itemsNamed, oneItem, databaseNamed, usersByEmail, redactErrors, failure, friendly,
};
