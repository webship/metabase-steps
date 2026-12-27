// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/app.feature`. cucumber-js 12 adds the paths of the
// command line to the `paths` of this file instead of using them alone, so
// `paths` is left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The demo of this repository's own suite, made by .github/scripts/build-demo.sh <line>: the business-intelligence app's
// open-source image by digest, with PostgreSQL beside it, its admin made through its setup API and a made-up sample
// database at the build. LINE picks the line:
//   0.65.8    http://127.0.0.1:8794
//   0.64.10   http://127.0.0.1:8795
// LAUNCH_URL points the suite at another app (the one the Webship Workspace's plugin builds); METABASE_PASSWORD_FILE
// names the file that holds its admin's password.
const line = process.env.LINE || '0.65.8';
const PORTS = { '0.65.8': 8794, '0.64.10': 8795 };
const launchUrl = process.env.LAUNCH_URL || `http://127.0.0.1:${PORTS[line] || 8794}`;

// The default lane: no work in progress, no assertion that must fail (tests/check-must-fail.js runs them).
const lane = ['not @wip', 'not @must-fail'].join(' and ');

// No browser error is let through for the whole suite.
const IGNORED = [];

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // The step definitions of this pack.
    ],
    // FEATURES=tests/features/a.feature,tests/features/b.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@critical runs another lane.
    tags: process.env.CUCUMBER_TAGS || lane,
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // The settings of this pack (the README lists them): the admin's e-mail, the file that holds its password (never the
      // password itself: METABASE_PASSWORD_FILE in the environment wins), and the abort of every request to another
      // address than the app's (this suite never reaches anywhere else).
      businessIntelligence: {
        email: process.env.METABASE_ADMIN || 'admin@example.com',
        passwordFile: process.env.METABASE_PASSWORD_FILE || '',
        blockOutsideRequests: true,
      },
      // No Playwright trace and no HAR file: they would keep the session cookie and every form sent, the sign-in's
      // password among them. The pack never turns either on.
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario. This pack's own suite fails on any browser error.
      javascript: {
        mode: process.env.WEBSHIP_JS_ERROR_MODE || 'fail',
        levels: ['error'],
        ignore: IGNORED.length ? IGNORED.join('|') : null,
        beforeScenario: false,
        afterScenario: true,
      },
      // The waits webship-js adds around each page, scenario and step (milliseconds). The steps of this pack wait on
      // the pages themselves.
      // The wait lengths of webship-js's waitBudget(), in milliseconds, which every wait of the pack's steps takes:
      // lookup (something that shows only sometimes), step (something the page shows) and page (an answer of the app,
      // a query). WEBSHIP_WAIT_LOOKUP, WEBSHIP_WAIT_STEP and WEBSHIP_WAIT_PAGE change them.
      timeouts: {
        lookup: 5000,
        step: 15000,
        page: 30000,
      },
      minWaitTime: {
        page: 0,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
