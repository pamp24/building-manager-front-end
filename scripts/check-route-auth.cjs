// Run the actual guard in memory without writing compiled JavaScript.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const Router = Symbol('Router');
const AuthenticationService = Symbol('AuthenticationService');
const auth = { currentUserValue: null, isLoggedIn: () => signedIn };
const router = { createUrlTree: (commands, options) => ({ commands, options }) };
let signedIn = true;
const dependencies = {
  '@angular/core': {
    Injectable: () => (value) => value,
    inject: (token) => {
      if (token === Router) return router;
      assert.equal(token, AuthenticationService);
      return auth;
    }
  },
  '@angular/router': { Router },
  '../../service/authentication.service': { AuthenticationService }
};
const exportsObject = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('src/app/theme/shared/components/_helpers/auth.guard.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true }
  }).outputText,
  { exports: exportsObject, require: (name) => dependencies[name] }
);
const guard = new exportsObject.AuthGuardChild();
const state = { url: '/admin/finance?year=2026' };
function route(...declarations) {
  return { pathFromRoot: declarations.map((data) => ({ routeConfig: { data }, data: data || {} })) };
}
function allowed(role, ...declarations) {
  auth.currentUserValue = { role };
  return guard.canActivateChild(route(...declarations), state);
}
const roles = ['Admin', 'PropertyManager', 'BuildingManager', 'Owner', 'Resident', 'User', 'PropertyAgent', 'AdminAgent'];
for (const role of roles) {
  const result = allowed(role, { role: ['Admin'] }, {});
  if (role === 'Admin') assert.equal(result, true);
  else assert.equal(result.commands[0], '/unauthorized');
}
assert.equal(allowed('User', {}, { role: roles }, { role: ['User'] }), true);
assert.equal(allowed('BuildingManager', { role: roles }, { role: ['Admin', 'BuildingManager'] }), true);
assert.equal(allowed('Resident', { role: roles }, { role: ['Admin', 'BuildingManager'] }).commands[0], '/unauthorized');
assert.equal(allowed('User', { role: ['Admin'] }, { role: ['User'] }).commands[0], '/unauthorized');
assert.equal(allowed('Admin', { role: ['Admin', 'PropertyManager'] }, { role: ['PropertyManager'] }).commands[0], '/unauthorized');
assert.equal(allowed('Admin', { roles: ['Admin'] }), true);
assert.equal(allowed('User', { roles: ['Admin'] }).commands[0], '/unauthorized');
assert.equal(allowed('Unknown', { role: roles }).commands[0], '/unauthorized');
assert.equal(allowed('User', { role: [] }).commands[0], '/unauthorized');
assert.equal(allowed('User', { role: 'User' }).commands[0], '/unauthorized');
assert.equal(allowed('User', {}, {}), true);
signedIn = false;
let result = allowed('Admin', { role: ['Admin'] });
assert.equal(result.commands[0], '/login');
assert.equal(result.options.queryParams.returnUrl, state.url);
signedIn = true;
auth.currentUserValue = null;
result = guard.canActivateChild(route({}), state);
assert.equal(result.commands[0], '/login');
console.log('PASS: role matrix, parent restrictions, lazy child restrictions, unauthorized redirects and login return URL.');
