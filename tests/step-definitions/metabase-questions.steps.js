'use strict';

// Questions (a SQL question typed and run, a table's rows counted in the notebook, a question saved, in a collection or
// not, and opened again), their results, dashboards (made, a saved question added, its cards read) and collections.
// What a scenario makes is removed at its end, each by its exact name.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./metabase-support');

/** The "New" menu's item of this name (Question, SQL query, Dashboard). */
async function newMenu(world, item) {
  const page = world.page;
  if (!(await page.locator('[data-testid="app-bar"]').isVisible().catch(() => false))) await h.go(page, `${h.base(world)}/`);
  await h.appReady(page);
  await page.getByRole('button', { name: /^New$/ }).first().click();
  await page.getByRole('menuitem').filter({ hasText: new RegExp(`^${h.escape(item)}$`) }).first().click();
}

/** Wait until the query's results show (its visualization drawn, no "Doing science" spinner). */
async function results(world) {
  const page = world.page;
  const root = page.locator('[data-testid="query-visualization-root"]').first();
  const ok = await h.until(async () => {
    if (!(await root.isVisible().catch(() => false))) return false;
    const t = await h.text(root);
    return t && !/Doing science|Loading|Here's where your results will appear/i.test(t);
  }, h.WAIT.query);
  if (!ok) throw h.failure(page, 'The BI app showed no results for the question.', { hint: 'Check the question (its SQL, or its table), and that the database answers.' });
  const error = await h.text(page.locator('[data-testid="query-visualization-root"] .text-error, [data-testid="query-error"]').first()).catch(() => '');
  if (error) throw h.failure(page, `The BI app could not run the question: ${error.slice(0, 200)}`, { hint: 'Check its SQL against the database\'s tables and columns.' });
  return root;
}

/** Pick a database in the SQL editor's database picker when the app does not pick it by itself. */
async function pickDatabase(world, name) {
  const page = world.page;
  const selected = page.locator('[data-testid="selected-database"]').first();
  if (await h.until(async () => (await h.text(selected)) === name, h.WAIT.lookup)) return;
  if (await selected.isVisible().catch(() => false)) await selected.click();
  await page.getByText(name, { exact: true }).last().click();
  await h.until(async () => (await h.text(selected)) === name, h.WAIT.element);
}

/**
 * Ask a SQL question of a database (its name as the app lists it): "New", "SQL query", the database picked, the SQL
 * typed into the editor and run. The step waits for the results.
 *
 * Example #1: When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop" of the database "Allotment Society"
 * Example #2: And I ask the SQL question "select count(*) from members" of the database "Allotment Society"
 * Example #3: When we ask the SQL question "select number, rent from plots order by number" of the database "Allotment Society"
 * Example #4: And I ask the SQL question "select name from members where role = 'Chair'" of the database "Allotment Society"
 * Example #5: * I ask the SQL question "select avg(rent) from plots" of the database "Allotment Society"
 *
 */
When(/^(?:I|we) ask the SQL question "([^"]+)" of the database "([^"]+)"$/, async function (sql, db) {
  await h.databaseNamed(this, db);
  const page = this.page;
  await newMenu(this, 'SQL query');
  const editor = page.locator('[data-testid="native-query-editor"] .cm-content').first();
  await editor.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await pickDatabase(this, db);
  await editor.click();
  await page.keyboard.type(sql, { delay: 5 });
  // The editor closes brackets and quotes as they are typed: what it holds must be the SQL as written.
  const held = await h.text(editor);
  if (held.replace(/\s+/g, ' ') !== sql.replace(/\s+/g, ' ')) {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(sql);
  }
  await page.locator('[data-testid="run-button"]').first().click();
  await results(this);
});

/**
 * Count the rows of a table of a database in the notebook (a new question: its data picked, "Count of rows", grouped
 * by a column or not) and show the result. The step waits for the results.
 *
 * Example #1: When I count the rows of the table "Harvests" of the database "Allotment Society"
 * Example #2: And I count the rows of the table "Harvests" of the database "Allotment Society" by "Crop"
 * Example #3: When we count the rows of the table "Members" of the database "Allotment Society"
 * Example #4: And I count the rows of the table "Plots" of the database "Allotment Society"
 * Example #5: * I count the rows of the table "Members" of the database "Allotment Society" by "Role"
 *
 */
When(/^(?:I|we) count the rows of the table "([^"]+)" of the database "([^"]+)"(?: by "([^"]+)")?$/, async function (table, db, by) {
  await h.databaseNamed(this, db);
  const page = this.page;
  await newMenu(this, 'Question');
  const picker = page.locator('[data-testid="mini-picker"]').first();
  await picker.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const dbItem = picker.getByText(db, { exact: true }).first();
  if (await dbItem.isVisible().catch(() => false)) await dbItem.click();
  const tableItem = picker.getByText(table, { exact: true }).first();
  await tableItem.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, `The database "${db}" offers no table "${table}".`, { hint: 'Name the table as the app shows it (its display name).' });
  });
  await tableItem.click();
  await page.getByText('Pick a function or metric', { exact: true }).first().click();
  await page.getByText('Count of rows', { exact: true }).first().click();
  if (by) {
    await page.getByText('Pick a column to group by', { exact: true }).first().click();
    const column = page.getByRole('option', { name: by, exact: true }).or(page.locator('[role="dialog"], [data-element-id="mantine-popover"]').last().getByText(by, { exact: true })).first();
    await column.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
      throw h.failure(page, `The table "${table}" offers no column "${by}" to group by.`, { hint: 'Name the column as the app shows it (its display name).' });
    });
    await column.click();
  }
  await page.getByRole('button', { name: 'Visualize', exact: true }).click();
  await results(this);
});

/**
 * The question's results show this many rows (the app's own row count under them).
 *
 * Example #1: Then the result should show 5 rows
 * Example #2: And the result should show 1 row
 * Example #3: Then the result should show 10 rows
 * Example #4: And the result should show 6 rows
 * Example #5: * the result should show 7 rows
 *
 * Fails with: The result shows 5 rows, not 500
 * Hint: Check the question (its SQL, or its filters and grouping) and the database's data.
 */
Then(/^the result should show (\d+) rows?$/, async function (n) {
  const page = this.page;
  await results(this);
  const count = page.locator('[data-testid="question-row-count"]').first();
  const read = async () => { const m = (await h.text(count)).match(/Showing (?:first )?([\d,]+) rows?/i); return m ? Number(m[1].replace(/,/g, '')) : null; };
  if (!(await h.until(async () => (await read()) === Number(n)))) {
    throw h.failure(page, `The result shows ${await read()} rows, not ${n}`, { hint: 'Check the question (its SQL, or its filters and grouping) and the database\'s data.' });
  }
});

/**
 * The question's results include this text (a cell, or the single number of a count).
 *
 * Example #1: Then the result should include "133.5"
 * Example #2: And the result should include "Potatoes"
 * Example #3: Then the result should include "10"
 * Example #4: And the result should include "Ada Hale"
 * Example #5: * the result should include "Treasurer"
 *
 * Fails with: The result does not include "A crop nobody grew"
 * Hint: Check the question and the database's data (the app shows numbers formatted: 1,234.5).
 */
Then(/^the result should include "([^"]+)"$/, async function (value) {
  const page = this.page;
  const root = await results(this);
  if (!(await h.until(async () => (await h.text(root)).split(/\s+\|\s+|\s+/).join(' ').includes(value)))) {
    throw h.failure(page, `The result does not include "${value}"`, { hint: 'Check the question and the database\'s data (the app shows numbers formatted: 1,234.5).' });
  }
});

/**
 * Save the question shown as this name (its "Save" dialog), in a collection or in the app's root one; the step waits
 * until the app shows the saved question. The scenario removes it at its end.
 *
 * Example #1: When I save the question as "Harvest by crop"
 * Example #2: And I save the question as "Members by role" in the collection "Committee"
 * Example #3: When we save the question as "Rent per plot"
 * Example #4: And I save the question as "Plots without a holder" in the collection "Committee"
 * Example #5: * I save the question as "Harvest count"
 *
 */
When(/^(?:I|we) save the question as "([^"]+)"(?: in the collection "([^"]+)")?$/, async function (name, collection) {
  const page = this.page;
  if ((await h.itemsNamed(this, 'question', name)).length) {
    throw h.failure(page, `The BI app has a question "${name}" already: a scenario saves its own, never over another.`, { hint: 'Name the question otherwise.' });
  }
  await page.locator('[data-testid="qb-save-button"]').first().click();
  const dialog = h.dialogWith(page, 'name');
  await h.fillField(dialog.locator('input[name="name"]'), name);
  if (collection) {
    const target = await h.oneItem(this, 'collection', collection);
    await dialog.locator('[data-testid="dashboard-and-collection-picker-button"], [data-testid="collection-picker-button"]').first().click();
    const picker = page.locator('[data-testid="entity-picker-modal"]').first();
    await picker.waitFor({ state: 'visible', timeout: h.WAIT.element });
    await picker.locator('[data-testid="picker-item"]').filter({ hasText: new RegExp(`^\\s*${h.escape(target.name)}\\s*$`) }).first().click();
    await picker.locator('[data-testid="entity-picker-select-button"]').click();
    await h.until(async () => (await h.text(dialog)).includes(target.name), h.WAIT.element);
  }
  this.biMade.question.push(name);
  await dialog.locator('[data-testid="save-question-button"]').click();
  // The app may offer to add the question to a dashboard: not now.
  const notNow = page.getByRole('button').filter({ hasText: /^Not now$/ });
  if (await h.until(() => notNow.isVisible(), h.WAIT.lookup)) await notNow.click();
  if (!(await h.until(() => /^\/question\/\d+/.test(new URL(page.url()).pathname), h.WAIT.element))) {
    throw h.failure(page, `The BI app did not save the question "${name}".`, { hint: 'Check the dialog\'s message.' });
  }
});

/**
 * Open a saved question by its exact name (a name two questions share is refused); the step waits for its results.
 *
 * Example #1: When I open the question "Harvest by crop"
 * Example #2: And I open the question "Members by role"
 * Example #3: When we open the question "Rent per plot"
 * Example #4: And I open the question "Harvest count"
 * Example #5: * I open the question "Plots without a holder"
 *
 */
When(/^(?:I|we) open the question "([^"]+)"$/, async function (name) {
  const q = await h.oneItem(this, 'question', name);
  await h.go(this.page, `${h.base(this)}/question/${q.id}`);
  await results(this);
});

/**
 * Create a dashboard of this name (its "New dashboard" dialog, in the app's root collection) and save it as it is.
 * The scenario removes it at its end.
 *
 * Example #1: When I create the dashboard "Season overview"
 * Example #2: And I create the dashboard "Committee report"
 * Example #3: When we create the dashboard "Plots at a glance"
 * Example #4: And I create the dashboard "Harvest board"
 * Example #5: * I create the dashboard "Members board"
 *
 */
When(/^(?:I|we) create the dashboard "([^"]+)"$/, async function (name) {
  const page = this.page;
  if ((await h.itemsNamed(this, 'dashboard', name)).length) {
    throw h.failure(page, `The BI app has a dashboard "${name}" already: a scenario makes its own, never takes one over.`, { hint: 'Name the dashboard otherwise.' });
  }
  await newMenu(this, 'Dashboard');
  const dialog = h.dialogWith(page, 'name');
  await h.fillField(dialog.locator('input[name="name"]'), name);
  this.biMade.dashboard.push(name);
  await dialog.getByRole('button').filter({ hasText: /^Create$/ }).click();
  await page.waitForURL((u) => /^\/dashboard\/\d+/.test(u.pathname), { timeout: h.WAIT.element });
  const save = page.locator('[data-testid="save-edit-button"]').first();
  if (await h.until(() => save.isVisible(), h.WAIT.lookup)) await save.click();
  await h.until(async () => !(await save.isVisible().catch(() => false)), h.WAIT.element);
});

/**
 * Add a saved question to a dashboard (both by their exact names): the dashboard opened, edited, "Add a chart" (or the
 * add-question button), the question picked, and the dashboard saved. The step waits until its card shows.
 *
 * Example #1: When I add the question "Harvest by crop" to the dashboard "Season overview"
 * Example #2: And I add the question "Members by role" to the dashboard "Committee report"
 * Example #3: When we add the question "Rent per plot" to the dashboard "Plots at a glance"
 * Example #4: And I add the question "Harvest count" to the dashboard "Season overview"
 * Example #5: * I add the question "Plots without a holder" to the dashboard "Plots at a glance"
 *
 */
When(/^(?:I|we) add the question "([^"]+)" to the dashboard "([^"]+)"$/, async function (question, dashboard) {
  const page = this.page;
  await h.oneItem(this, 'question', question);
  const d = await h.oneItem(this, 'dashboard', dashboard);
  await h.go(page, `${h.base(this)}/dashboard/${d.id}`);
  await page.locator('[data-testid="dashboard-header"]').first().waitFor({ state: 'visible', timeout: h.WAIT.element });
  const save = page.locator('[data-testid="save-edit-button"]').first();
  if (!(await save.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /^Edit dashboard$/ }).or(page.locator('[aria-label="Edit dashboard"]')).first().click();
  }
  const addChart = page.getByText('Add a chart', { exact: true }).or(page.getByRole('button', { name: /^Add (a chart|questions?)$/ })).first();
  await addChart.click();
  const sidebar = page.locator('[data-testid="add-card-sidebar"]').first();
  await sidebar.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await sidebar.getByText(question, { exact: true }).first().click();
  await h.until(async () => (await page.locator('[data-testid="dashcard"]').filter({ hasText: question }).count()) > 0, h.WAIT.query);
  await save.click();
  await h.until(async () => !(await save.isVisible().catch(() => false)), h.WAIT.element);
});

/**
 * A dashboard (by its exact name) shows a card of this question, and the card includes this text when it is given.
 *
 * Example #1: Then the dashboard "Season overview" should show the card "Harvest by crop"
 * Example #2: And the dashboard "Season overview" should show the card "Harvest by crop" with "Potatoes"
 * Example #3: Then the dashboard "Committee report" should show the card "Members by role"
 * Example #4: And the dashboard "Committee report" should show the card "Members by role" with "Treasurer"
 * Example #5: * the dashboard "Plots at a glance" should show the card "Rent per plot" with "70.00"
 *
 * Fails with: The dashboard "Season overview" shows no card "A question nobody asked"
 * Hint: Add the question to the dashboard first, and check its name.
 */
Then(/^the dashboard "([^"]+)" should show the card "([^"]+)"(?: with "([^"]+)")?$/, async function (dashboard, card, value) {
  const page = this.page;
  const d = await h.oneItem(this, 'dashboard', dashboard);
  if (new URL(page.url()).pathname.split('/')[2] !== String(d.id) && !new URL(page.url()).pathname.startsWith(`/dashboard/${d.id}`)) {
    await h.go(page, `${h.base(this)}/dashboard/${d.id}`);
  }
  await page.locator('[data-testid="dashboard-header"]').first().waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  const dashcard = page.locator('[data-testid="dashcard"]').filter({ hasText: card }).first();
  if (!(await h.until(async () => (await dashcard.count()) > 0, h.WAIT.element))) {
    throw h.failure(page, `The dashboard "${dashboard}" shows no card "${card}"`, { hint: 'Add the question to the dashboard first, and check its name.' });
  }
  if (value && !(await h.until(async () => (await h.text(dashcard)).includes(value), h.WAIT.element))) {
    throw h.failure(page, `The card "${card}" of the dashboard "${dashboard}" does not include "${value}"`, { hint: 'Check the question\'s results (the app shows numbers formatted: 1,234.5).' });
  }
});

/**
 * Create a collection of this name in the app's root collection (the sidebar's "Create a new collection"). The scenario
 * archives it at its end.
 *
 * Example #1: When I create the collection "Committee"
 * Example #2: And I create the collection "Plot reports"
 * Example #3: When we create the collection "Harvest records"
 * Example #4: And I create the collection "Treasurer"
 * Example #5: * I create the collection "Season 2026"
 *
 */
When(/^(?:I|we) create the collection "([^"]+)"$/, async function (name) {
  const page = this.page;
  if ((await h.itemsNamed(this, 'collection', name)).length) {
    throw h.failure(page, `The BI app has a collection "${name}" already: a scenario makes its own, never takes one over.`, { hint: 'Name the collection otherwise.' });
  }
  await h.go(page, `${h.base(this)}/`);
  await h.appReady(page);
  await page.locator('button[aria-label="Create a new collection"]').first().click();
  const dialog = h.dialogWith(page, 'name');
  await h.fillField(dialog.locator('input[name="name"]'), name);
  this.biMade.collection.push(name);
  await dialog.getByRole('button').filter({ hasText: /^Create$/ }).click();
  if (!(await h.until(async () => (await h.itemsNamed(this, 'collection', name)).length === 1, h.WAIT.request))) {
    throw h.failure(page, `The BI app did not create the collection "${name}".`, { hint: 'Check the dialog\'s message.' });
  }
});

/**
 * A collection (by its exact name) holds an item of this name: a question, a dashboard or a collection in it.
 *
 * Example #1: Then the collection "Committee" should hold "Members by role"
 * Example #2: And the collection "Committee" should hold "Plots without a holder"
 * Example #3: Then the collection "Plot reports" should hold "Rent per plot"
 * Example #4: And the collection "Season 2026" should hold "Season overview"
 * Example #5: * the collection "Harvest records" should hold "Harvest by crop"
 *
 * Fails with: The collection "Committee" does not hold "A question nobody saved"
 * Hint: Save the item in the collection first, and check its name.
 */
Then(/^the collection "([^"]+)" should hold "([^"]+)"$/, async function (collection, item) {
  const page = this.page;
  const c = await h.oneItem(this, 'collection', collection);
  await h.go(page, `${h.base(this)}/collection/${c.id}`);
  const row = page.locator('[data-testid="collection-entry-name"], table tr, [data-testid="pinned-items"] a').filter({ hasText: item }).first();
  if (!(await h.until(async () => (await row.count()) > 0))) {
    throw h.failure(page, `The collection "${collection}" does not hold "${item}"`, { hint: 'Save the item in the collection first, and check its name.' });
  }
});
