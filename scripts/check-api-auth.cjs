// Exercise the actual TypeScript sources in memory; no compiled files are written.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const directory = 'src/app/theme/shared/components/_helpers/';
const environment = { apiUrl: 'https://api.oikio.example' };
let localToken = null;
let sessionToken = null;
function load(file, dependencies = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(directory + file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true }
  }).outputText;
  vm.runInNewContext(source, {
    exports,
    URL,
    require: (name) => {
      assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency: ' + name);
      return dependencies[name];
    },
    localStorage: { getItem: () => localToken },
    sessionStorage: { getItem: () => sessionToken }
  });
  return exports;
}
const helper = load('api-request-url.ts');
const page = 'https://app.oikio.example/user/user-profile';
const cases = [
  ['https://api.oikio.example/api/v1/users', true],
  ['https://api.oikio.example/api/v1/users?next=https://external.example', true],
  ['https://api.oikio.example.evil.example/api/v1/users', false],
  ['https://api.oikio.example@evil.example/api/v1/users', false],
  ['https://api.oikio.example:444/api/v1/users', false],
  ['http://api.oikio.example/api/v1/users', false],
  ['https://api.oikio.example/api-other/users', false],
  ['https://api.oikio.example/assets/translations.json', false],
  ['https://api.github.com/search/users', false],
  ['https://en.wikipedia.org/w/api.php', false],
  ['/assets/i18n/gr.json', false],
  ['/api/v1/users', false],
  ['//api.oikio.example/api/v1/users', true],
  ['https://api.oikio.example/api/%2e%2e/private', false],
  ['https://name:password@api.oikio.example/api/v1/users', false],
  ['https://[invalid', false]
];
for (const [url, expected] of cases) assert.equal(helper.isOikioApiRequest(url, environment.apiUrl, page), expected, url);
assert.equal(helper.isOikioApiRequest('/api/v1/users', 'https://app.oikio.example', page), true);
assert.equal(helper.isOikioApiRequest('https://api.oikio.example/backend/api/v1/users', 'https://api.oikio.example/backend/', page), true);
const { JwtInterceptor } = load('error.interceptor.ts', {
  '@angular/core': { Injectable: () => (value) => value, Inject: () => () => {} },
  '@angular/common': { DOCUMENT: Symbol('DOCUMENT') },
  'src/environments/environment': { environment },
  './api-request-url': helper
});
const interceptor = new JwtInterceptor({ baseURI: page });
function intercept(url, authorization) {
  const original = {
    url,
    authorization,
    headers: { has: (name) => name === 'Authorization' && authorization !== undefined },
    clone: ({ setHeaders }) => ({ url, authorization: setHeaders.Authorization })
  };
  return interceptor.intercept(original, { handle: (request) => request });
}
localToken = 'local-token';
for (const [url, expected] of cases) assert.equal(intercept(url).authorization, expected ? 'Bearer local-token' : undefined, url);
localToken = null;
sessionToken = 'session-token';
assert.equal(intercept(cases[0][0]).authorization, 'Bearer session-token');
assert.equal(intercept('https://external.example/api/v1/users').authorization, undefined);
assert.equal(intercept(cases[0][0], 'Basic explicit-provider-credentials').authorization, 'Basic explicit-provider-credentials');
sessionToken = null;
assert.equal(intercept(cases[0][0]).authorization, undefined);
console.log('PASS: API URL boundaries, external requests, local/session tokens and explicit authorization.');
