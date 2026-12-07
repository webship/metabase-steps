'use strict';

// Signing in and out of the BI app, its cookies kept safe for the scheme, the people a scenario makes (through the
// admin's own "Create user" dialog; their passwords set through the API, never typed), and no request anywhere but
// the app.

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./metabase-support');

/**
 * Sign in as the BI app's admin (worldParameters.businessIntelligence.email, "admin@example.com" by default), the
 * password read from its file (METABASE_PASSWORD_FILE, or worldParameters.businessIntelligence.passwordFile), set on its
 * field from inside the page. The step waits until the app has drawn its signed-in frame.
 *
 * Example #1: Given I am signed in to the BI app as its admin
 * Example #2: And I am signed in to the BI app as its admin
 * Example #3: Given we are signed in to the BI app as its admin
 * Example #4: And we are signed in to the BI app as its admin
 * Example #5: * I am signed in to the BI app as its admin
 *
 */
Given(/^(?:I am|we are) signed in to the BI app as its admin$/, async function () {
  this.biNonAdmin = false;
  await h.signIn(this, h.settings(this).email, h.adminPassword(this));
});

/**
 * Sign in as a user the scenario made ("the BI app has a user …"), by its e-mail, its random password from the
 * scenario's memory.
 *
 * Example #1: Given I am signed in to the BI app as "cleo.park@example.com"
 * Example #2: And I am signed in to the BI app as "ben.moss@example.com"
 * Example #3: Given we are signed in to the BI app as "esme.lake@example.com"
 * Example #4: And we are signed in to the BI app as "cleo.park@example.com"
 * Example #5: * I am signed in to the BI app as "finn.hart@example.com"
 *
 * Fails with: The scenario has made no user "nobody@example.com", so its password is not known.
 * Hint: Make it first: Given the BI app has a user "Nobody Here" with the e-mail "nobody@example.com".
 */
Given(/^(?:I am|we are) signed in to the BI app as "([^"]+@[^"]+)"$/, async function (email) {
  const password = this.biUsers[email.toLowerCase()];
  if (!password) throw h.failure(this.page, `The scenario has made no user "${email}", so its password is not known.`, { hint: `Make it first: Given the BI app has a user "Nobody Here" with the e-mail "${email}".` });
  this.biNonAdmin = true;
  await h.signIn(this, email, password);
});

/**
 * Sign out of the BI app: its settings menu's "Sign out"; the step waits until the sign-in page answers.
 *
 * Example #1: When I sign out of the BI app
 * Example #2: And I sign out of the BI app
 * Example #3: When we sign out of the BI app
 * Example #4: Then I sign out of the BI app
 * Example #5: * we sign out of the BI app
 *
 */
When(/^(?:I|we) sign out of the BI app$/, async function () {
  if (!(await h.signOut(this))) throw h.failure(this.page, 'Nobody is signed in to the BI app: there is no settings menu to sign out from.', { hint: 'Sign in first.' });
});

/**
 * The BI app refuses a sign-in of this e-mail with a wrong password (a random one, set on its field from inside the
 * page): it stays on its sign-in page and says so. The browser is left signed out.
 *
 * Example #1: Then the BI app should refuse "admin@example.com" with a wrong password
 * Example #2: And the BI app should refuse "admin@example.com" with a wrong password
 * Example #3: Then the BI app should refuse "cleo.park@example.com" with a wrong password
 * Example #4: And the BI app should refuse "ben.moss@example.com" with a wrong password
 * Example #5: * the BI app should refuse "esme.lake@example.com" with a wrong password
 *
 * Fails with: The BI app signed "admin@example.com" in with a wrong password
 * Hint: Check that the e-mail is the user's and that the app checks passwords (not a single sign-on that lets anyone in).
 */
Then(/^the BI app should refuse "([^"]+@[^"]+)" with a wrong password$/, async function (email) {
  let refused = false;
  this.biRefusing = true;
  try { await h.signIn(this, email, h.newPassword(this)); } catch (e) {
    if (!/did not sign/.test(String(e.message))) throw e;
    refused = true;
  } finally {
    this.biRefusing = false;
  }
  if (!refused) {
    throw h.failure(this.page, `The BI app signed "${email}" in with a wrong password`, { hint: 'Check that the e-mail is the user\'s and that the app checks passwords (not a single sign-on that lets anyone in).' });
  }
});

/**
 * The browser is signed out: it holds no session cookie of the app, and the app's home page sends it to its sign-in
 * page.
 *
 * Example #1: Then I should be signed out of the BI app
 * Example #2: And I should be signed out of the BI app
 * Example #3: Then we should be signed out of the BI app
 * Example #4: And we should be signed out of the BI app
 * Example #5: * I should be signed out of the BI app
 *
 * Fails with: The BI app still has a signed-in browser
 * Hint: Sign out first: "When I sign out of the BI app" (the app ends its session then).
 */
Then(/^(?:I|we) should be signed out of the BI app$/, async function () {
  const page = this.page;
  const session = (await page.context().cookies(h.base(this))).find((c) => c.name === 'metabase.SESSION');
  await h.go(page, `${h.base(this)}/`);
  const out = !session && await h.until(() => new URL(page.url()).pathname.startsWith('/auth/login'));
  if (!out) throw h.failure(page, `The BI app still has a signed-in browser${session ? ' (its session cookie is still set)' : ''}`, { hint: 'Sign out first: "When I sign out of the BI app" (the app ends its session then).' });
});

/**
 * The BI app's cookies are safe for the page's scheme: its session cookie and its device cookie HttpOnly, its cookies
 * SameSite=Lax or Strict, and Secure exactly when the app is served over https (a Secure cookie never comes back over
 * plain http). Two by design: its timeout cookie is not HttpOnly (the app's page reads it), and on https its device
 * cookie, which only marks a browser it has seen and is no session, is SameSite=None with Secure. Checked after a sign-in.
 *
 * Example #1: Then the BI app's cookies should be safe for its scheme
 * Example #2: And the BI app's cookies should be safe for its scheme
 * Example #3: Then the BI app's cookies should be safe for its scheme
 * Example #4: And the BI app's cookies should be safe for its scheme
 * Example #5: * the BI app's cookies should be safe for its scheme
 *
 * Fails with: The BI app has set no session cookie.
 * Hint: Sign in first: the session cookie comes with a session.
 */
Then(/^the BI app's cookies should be safe for its scheme$/, async function () {
  const page = this.page;
  const https = new URL(h.base(this)).protocol === 'https:';
  const cookies = (await page.context().cookies(h.base(this))).filter((c) => /^metabase\./.test(c.name));
  const session = cookies.find((c) => c.name === 'metabase.SESSION');
  if (!session) throw h.failure(page, 'The BI app has set no session cookie.', { hint: 'Sign in first: the session cookie comes with a session.' });
  const wrong = [];
  for (const c of cookies) {
    // The device cookie only marks a browser the app has seen (for its notice of a sign-in from a new device), never a
    // session: on https the app sets it SameSite=None with Secure, so an embed of the app keeps it. Every other cookie
    // of the app is Lax or Strict.
    const deviceOnHttps = c.name === 'metabase.DEVICE' && https && c.sameSite === 'None' && c.secure;
    if (c.sameSite !== 'Lax' && c.sameSite !== 'Strict' && !deviceOnHttps) wrong.push(`${c.name} is SameSite=${c.sameSite}`);
    if (https && !c.secure) wrong.push(`${c.name} is not Secure on https`);
    if (!https && c.secure) wrong.push(`${c.name} is Secure on plain http (it never comes back)`);
    if (['metabase.SESSION', 'metabase.DEVICE'].includes(c.name) && !c.httpOnly) wrong.push(`${c.name} is not HttpOnly`);
  }
  if (wrong.length) {
    throw h.failure(page, `The BI app's cookies are not safe for ${https ? 'https' : 'http'}: ${wrong.join('; ')}.`, {
      hint: 'Behind a TLS proxy the app flags its cookies Secure when it knows its address is https: its site URL (MB_SITE_URL) https, and the proxy\'s X-Forwarded-Proto.',
    });
  }
});

/**
 * The BI app has a user of this name and e-mail: made through the admin's own "Create user" dialog (Admin, People,
 * "Invite someone"), its password then set through the API with a random one kept in memory for the scenario (never
 * typed); deactivated at the scenario's end (the app keeps a user's history). A user of this e-mail already active is
 * refused: a scenario never takes one over. One deactivated by an earlier run is made active again.
 *
 * Example #1: Given the BI app has a user "Cleo Park" with the e-mail "cleo.park@example.com"
 * Example #2: And the BI app has a user "Ben Moss" with the e-mail "ben.moss@example.com"
 * Example #3: Given the BI app has a user "Esme Lake" with the e-mail "esme.lake@example.com"
 * Example #4: And the BI app has a user "Finn Hart" with the e-mail "finn.hart@example.com"
 * Example #5: * the BI app has a user "Dev Rowan" with the e-mail "dev.rowan@example.com"
 *
 */
Given(/^the BI app has a user "([^"]+) ([^" ]+)" with the e-mail "([^"]+@[^"]+)"$/, async function (first, last, email) {
  const key = email.toLowerCase();
  const before = await h.usersByEmail(this, email);
  if (before.some((u) => u.is_active)) {
    throw h.failure(this.page, `The BI app already has an active user "${email}": a scenario makes its own users, never takes one over.`, { hint: 'Name another e-mail, or deactivate that user.' });
  }
  const page = this.page;
  const password = h.newPassword(this);
  this.biUsers[key] = password;
  let id;
  if (before.length) {
    // Made by an earlier run and deactivated at its end: active again, with this scenario's password.
    id = before[0].id;
    await h.apiSend(this, 'PUT', `/api/user/${id}/reactivate`);
  } else {
    await h.go(page, `${h.base(this)}/admin/people`);
    const invite = page.getByRole('button').filter({ hasText: /^Invite someone$/ }).first();
    await invite.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
      throw h.failure(page, 'The BI app offers no "Invite someone" here.', { hint: 'Only its admin makes users: sign in as its admin first.' });
    });
    await invite.click();
    const dialog = h.dialogWith(page, 'first_name');
    await h.fillField(dialog.locator('input[name="first_name"]'), first);
    await h.fillField(dialog.locator('input[name="last_name"]'), last);
    await h.fillField(dialog.locator('input[name="email"]'), email);
    await dialog.getByRole('button').filter({ hasText: /^Create$/ }).click();
    const made = await h.until(async () => (await h.usersByEmail(this, email)).length === 1, h.WAIT.request);
    if (!made) throw h.failure(page, `The BI app did not make the user "${email}".`, { hint: 'Check the dialog\'s message (an e-mail taken).' });
    await page.getByRole('dialog').getByRole('button').filter({ hasText: /^Done$/ }).first().click().catch(() => {});
    id = (await h.usersByEmail(this, email))[0].id;
  }
  const [status] = await h.apiSend(this, 'PUT', `/api/user/${id}/password`, { password });
  if (status !== 200 && status !== 204) throw h.failure(page, `The BI app did not take the password of "${email}" (it answered ${status}).`, { hint: 'Its password rules: check the app\'s password complexity setting.' });
});

/**
 * The admin's People list shows this user (by its full name) among the active users.
 *
 * Example #1: Then the BI app should list the user "Cleo Park"
 * Example #2: And the BI app should list the user "Demo Admin"
 * Example #3: Then the BI app should list the user "Ben Moss"
 * Example #4: And the BI app should list the user "Esme Lake"
 * Example #5: * the BI app should list the user "Finn Hart"
 *
 * Fails with: The BI app does not list the user "Nobody Here"
 * Hint: Check the user's full name, and that it is active (the People list shows the active ones).
 */
Then(/^the BI app should list the user "([^"]+)"$/, async function (name) {
  const page = this.page;
  await h.go(page, `${h.base(this)}/admin/people`);
  const row = page.locator('[data-testid="admin-people-list-table"] tr, table tr').filter({ hasText: name });
  if (!(await h.until(async () => (await row.count()) > 0))) {
    throw h.failure(page, `The BI app does not list the user "${name}"`, { hint: 'Check the user\'s full name, and that it is active (the People list shows the active ones).' });
  }
});

/**
 * No request of the browser went anywhere but the BI app's own address during the scenario (no tracking, no update
 * check, no map tiles, no fonts or scripts elsewhere).
 *
 * Example #1: Then the BI app should make no outside requests
 * Example #2: And the BI app should make no outside requests
 * Example #3: Then the BI app should make no outside requests
 * Example #4: And the BI app should make no outside requests
 * Example #5: * the BI app should make no outside requests
 *
 * Fails with: The browser asked for an address outside the BI app
 * Hint: Turn the app's anonymous tracking and update check off (MB_ANON_TRACKING_ENABLED, MB_CHECK_FOR_UPDATES), and keep maps off the dashboards.
 */
Then(/^the BI app should make no outside requests$/, async function () {
  const own = new URL(h.base(this)).origin;
  const outside = [...new Set(this.biRequests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== own))];
  if (outside.length) {
    throw h.failure(this.page, `The browser asked for an address outside the BI app: ${outside.slice(0, 5).map((u) => h.hide(this, u)).join(', ')}`, { hint: 'Turn the app\'s anonymous tracking and update check off (MB_ANON_TRACKING_ENABLED, MB_CHECK_FOR_UPDATES), and keep maps off the dashboards.' });
  }
});
