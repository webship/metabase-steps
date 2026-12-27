# metabase-steps

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/metabase-steps) · [GitHub](https://github.com/webship/metabase-steps) · [Issues](https://github.com/webship/metabase-steps/issues) · [Releases](https://github.com/webship/metabase-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/metabase-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

<p align="center"><img src="https://raw.githubusercontent.com/webship/metabase-steps/2.0.x/assets/logo.svg" alt="Metabase logo: this pack supports Metabase" width="96"></p>

Cucumber step definitions for Metabase, for [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser
automation harness built on Playwright and Cucumber-js.

Metabase is a business-intelligence app: it connects to a database, and people ask it questions (in SQL, or by picking a
table and how to count it), save them, gather them in collections and put them on dashboards. The steps drive its own
pages the way a person does, and keep every password and session out of their words, their messages, their failures and
the reports:

- **signing in and out:** as the admin (its password read from a file only you can read) or as a user the scenario
  made; the check that the browser is signed out; a wrong password refused; the app's cookies safe for the scheme
  (HttpOnly, SameSite, and Secure on https);
- **people:** made through the admin's own "Create user" dialog, a random password set through the API and kept in
  memory, and listed in the admin's People;
- **questions:** a SQL question typed into its editor and run against a database, a table's rows counted in the
  notebook (grouped by a column or not), the result's row count and its values, a question saved (in a collection or
  not) and opened again;
- **dashboards:** made, a saved question added as a card, and the card's values read;
- **collections:** made, and what they hold;
- **the app as a whole:** no request of the browser anywhere but the app.

Every question, dashboard, collection and user a scenario makes is removed at its end, through the admin's API, each by
its exact name and only when exactly one has it: the admin is never touched.

No step phrase names the platform: a scenario reads `When I ask the SQL question "select count(*) from members" of the
database "Allotment Society"` and `Then the dashboard "Season overview" should show the card "Season harvest"`.

## Requirements

- Node.js 24 or newer.
- webship-js 2.0.20 or newer.
- A Metabase app, a database connected to it, and its admin's password in a file only you can read. The pack is proven
  on Metabase **0.65.8** (the latest) and **0.64.10** (the minor before), from the open-source image `metabase/metabase`
  by digest, with PostgreSQL 17 as its application database.

## Install

```bash
npm install --save-dev webship-js @webship-js/metabase-steps
```

List its step definitions in `cucumber.js`, after webship-js's own, and tell it the admin and where its password is:

```js
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/metabase-steps/tests/step-definitions/**/*.js',
  'tests/step-definitions/**/*.js',
],
worldParameters: {
  launchUrl: 'https://reports.ddev.site',
  businessIntelligence: {
    email: 'admin@example.com',
    passwordFile: '.webship-metabase/admin-password',   // or METABASE_PASSWORD_FILE in the environment
  },
},
```

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-metabase`](https://webship.co/docs/webship-workspace/1.0.x/plugins/metabase) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-metabase#install).

## Quick start

```gherkin
Feature: The season's harvest on a dashboard

  Scenario: A saved question on a new dashboard
    Given I am signed in to the BI app as its admin
    When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop" of the database "Allotment Society"
    Then the result should show 5 rows
    When I save the question as "Season harvest"
    And I create the dashboard "Season overview"
    And I add the question "Season harvest" to the dashboard "Season overview"
    Then the dashboard "Season overview" should show the card "Season harvest" with "Potatoes"
```

## From nothing to a green run

```bash
git clone https://github.com/webship/metabase-steps.git && cd metabase-steps
npm ci && npx playwright install chromium
( umask 077 ; openssl rand -hex 16 > ~/.metabase-demo-password ; openssl rand -hex 32 > ~/.metabase-demo-secret )
METABASE_DEMO_PASSWORD_FILE=~/.metabase-demo-password METABASE_DEMO_SECRET_FILE=~/.metabase-demo-secret \
  bash .github/scripts/build-demo.sh 0.65.8         # the demo at http://127.0.0.1:8794 (0.64.10: 8795, LINE=0.64.10)
METABASE_PASSWORD_FILE=~/.metabase-demo-password npx cucumber-js
METABASE_PASSWORD_FILE=~/.metabase-demo-password npm run test:must-fail
bash .github/scripts/remove-demo.sh 0.65.8
```

### The demo

`.github/scripts/build-demo.sh` runs the open-source image by digest with PostgreSQL 17 by digest beside it, on a
network of their own:

- **PostgreSQL, not H2.** The app keeps its own data (users, questions, dashboards) in PostgreSQL (`MB_DB_TYPE=postgres`),
  never in its built-in H2 file, which its makers advise against for any real use. Its stored database passwords are
  encrypted with a key of your own (`MB_ENCRYPTION_SECRET_KEY`, from your secret file).
- **Memory held.** The app is a Java server: its heap is set (`-Xmx768m`), and so are its metaspace, code cache, thread
  stacks and threads, so it stays under its container's cap of 1536 MB (about 1.3 GB in use at rest); PostgreSQL is
  capped at 384 MB.
- **No setup wizard, no default password.** `demo/metabase-demo.py` (Python's standard library, run on this machine
  against the demo's API) takes the app's one-time setup token and makes its admin, admin@example.com, with the password
  in your file, read on its input, never on a command line.
- **Made-up data.** A sample database of our own, "Allotment Society" (`demo/allotment.sql`: 6 members, 7 plots, 10
  harvests, nothing real), in the same PostgreSQL, read by a user that may only read. The app's own sample database and
  sample content are not loaded (`MB_LOAD_SAMPLE_CONTENT=false`).
- **No outside request.** Its anonymous tracking and update check are off (`MB_ANON_TRACKING_ENABLED=false`,
  `MB_CHECK_FOR_UPDATES=false`), and so are its embedding and its event collector.

### What the suite tests

7 scenarios in `tests/features/`: the admin's session and its cookies, a wrong password refused, a member given an
account who signs in, a SQL question saved and opened again, rows counted in the notebook (all, and by crop), a
collection holding the committee's question, and a dashboard showing the season's harvest. Run twice, it passes twice:
what a scenario makes is removed at its end.

## Users and roles

The accounts this suite signs in as, each with a real role of Metabase (the build makes them with its own tools).

| User | Role in Metabase | What they can do |
| --- | --- | --- |
| `admin` | group Administrators | Settings, people, data permissions |
| `analyst` | group All Users (data access granted to the group) | Asks questions, builds dashboards |

Roles as Metabase documents them: https://www.metabase.com/docs/latest/people-and-groups/managing

## Settings

All in `worldParameters.businessIntelligence` of `cucumber.js`:

| Setting | Default | What it is |
| --- | --- | --- |
| `email` | `admin@example.com` | The admin's e-mail (its sign-in); `METABASE_ADMIN` in the environment wins. |
| `passwordFile` | (none) | A file holding the admin's password; `METABASE_PASSWORD_FILE` in the environment wins. |
| `blockOutsideRequests` | `false` | Abort every request of the browser to another address than the app's (each still noted). The pack's own suite sets it. |

How long the steps wait comes from webship-js's lengths, `worldParameters.timeouts` in milliseconds (`WEBSHIP_WAIT_<KIND>`
wins): `lookup` for something that shows only sometimes (5 s), `step` for something the page shows (15 s in this
repository), `page` for an answer of the app or a query (30 s). The pack needs webship-js 2.0.23 or later.

## Steps

### `metabase-session.steps.js` (9)

- `Given I am signed in to the BI app as its admin`
- `Given I am signed in to the BI app as "<e-mail>"` (a user the scenario made)
- `When I sign out of the BI app`
- `Then I should be signed out of the BI app`
- `Then the BI app should refuse "<e-mail>" with a wrong password`
- `Then the BI app's cookies should be safe for its scheme`
- `Given the BI app has a user "<first> <last>" with the e-mail "<e-mail>"`
- `Then the BI app should list the user "<full name>"`
- `Then the BI app should make no outside requests`

### `metabase-questions.steps.js` (11)

- `When I ask the SQL question "<sql>" of the database "<database>"`
- `When I count the rows of the table "<table>" of the database "<database>"` (optionally `by "<column>"`)
- `Then the result should show <n> rows`
- `Then the result should include "<text>"`
- `When I save the question as "<name>"` (optionally `in the collection "<collection>"`)
- `When I open the question "<name>"`
- `When I create the dashboard "<name>"`
- `When I add the question "<question>" to the dashboard "<dashboard>"`
- `Then the dashboard "<dashboard>" should show the card "<question>"` (optionally `with "<text>"`)
- `When I create the collection "<name>"`
- `Then the collection "<collection>" should hold "<item>"`

Each step's JSDoc in `tests/step-definitions/` gives five examples of its phrasing.

The SQL of a question is content: it is typed into the app's editor as a person types it (and checked, since the editor
closes brackets and quotes by itself). A database, a question, a dashboard and a collection are named by their exact
names; a name two items share is refused, never guessed.

## Secrets

- The app keeps its session in cookies: `metabase.SESSION` (HttpOnly), `metabase.DEVICE` (HttpOnly) and
  `metabase.TIMEOUT` (read by the page, so not HttpOnly), SameSite=Lax on plain http. Their values are noted as secrets the moment
  they are set, masked in every failure (with webship-js's own `Page:` line), in webship-js's list of the browser's errors
  and in the reports, and never printed.
- "Safe for its scheme": the session and device cookies HttpOnly, the app's cookies SameSite Lax or Strict, and Secure
  exactly when the app is served over https. On https the app sets its device cookie SameSite=None with Secure (it only
  marks a browser it has seen, for its notice of a sign-in from a new device, and is no session): the step allows that,
  and only that. Seen on the Webship Workspace's plugin behind DDEV's TLS: `metabase.SESSION` Secure, HttpOnly, Lax;
  `metabase.TIMEOUT` Secure, Lax; `metabase.DEVICE` Secure, HttpOnly, None. Behind a TLS proxy the app flags them Secure when its site URL
  (`MB_SITE_URL`) is https and the proxy sends `X-Forwarded-Proto`; the Webship Workspace's plugin is proven so on DDEV.
- Passwords: the admin's read from its file at the run; a scenario user's random, in memory for the scenario, and set
  through the API. A password is set on its field from inside the page, never through an action that types it:
  `npm run test:secrets` fails on a `fill`, `type` or `pressSequentially` of a password.
- The admin's API requests (to find an item by its exact name, to set a user's password and to remove what a scenario
  made) use a session of their own (`X-Metabase-Session`), in Playwright's own request context, never the page's; it is
  ended at the scenario's end.
- No Playwright trace and no HAR file, and the pack writes no storage-state file.
- `npm run test:must-fail` scans the runs' output, the reports, any page capture and any storage-state file for the
  admin's password and the shapes of a session (a session or device cookie's value, an API session id).

## The browser's errors

The pack's own suite fails on any error of the browser, with four exceptions the app is known to make, each let through
only as many times as it was seen happen, and counted in the report:

- while the browser is signed out, the app's frame asks `/api/user/current` who is signed in, and is answered 401 (that
  exact address and status);
- in the step that means a sign-in to be refused, `/api/session` answered 401, and the app's own log of that answer
  (`{status: 401, data: Object}`, from its own script);
- signed in as a user who is not an admin, the app's frame still asks `/api/setting/version-info`, and is answered 403;
- the app's page puts an `onerror` attribute on each of its own script tags (`onerror="Metabase.AssetErrorLoad(this)"`),
  which its own Content-Security-Policy forbids (no `'unsafe-hashes'`), so the browser logs "Executing inline event
  handler violates the following Content Security Policy directive 'script-src …'" once for each. Let through as many
  times as such tags were in the pages loaded, and only with that text.

Any other 401, any other inline handler the policy blocks, or one of these at another time, fails the scenario.

## What a run leaves behind

The reports in `tests/reports/`, and a screenshot of a failed step in `screenshots/`. On the app: questions and
dashboards a scenario made are deleted; its collections are archived (the app has no removal of a collection, only its
trash); its users are deactivated (the app keeps a user's history and has no removal of a user). A user deactivated by
an earlier run is made active again when a scenario asks for that e-mail once more.

## Licence of the platform

Metabase's own code is AGPL-3.0 outside its `enterprise/` folder; the code in `enterprise/` is under a commercial
licence. The image `metabase/metabase` on Docker Hub is the open-source edition (AGPL-3.0); `metabase/metabase-enterprise`
is the commercial one. This pack and its demo use the open-source image only, and run it unchanged as a separate
program: the pack talks to it over HTTP, carries none of its code, and is MIT.

The flows of its own Cypress e2e suite (`e2e/test/scenarios`: a native question typed and run, a question saved, a
dashboard made and a card added, collections, people made by the admin, databases) were read and turned into steps
written here.

## Phrases shared with other packs

None: every step names "the BI app", a question, its result, a dashboard or a collection.

## Testing this package

```bash
npm run test:examples     # each step's five examples match its own definition only
npm run test:paths        # a feature named on the command line runs alone
npm run test:secrets      # no step types a password through an action (a trace would keep it)
npx cucumber-js --dry-run # no undefined or ambiguous step
npx cucumber-js           # the suite (the demo up, METABASE_PASSWORD_FILE set)
npm run test:must-fail    # the assertions that must fail, each with its message and a hint, and the leak scan
```

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.
