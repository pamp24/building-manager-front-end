const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const vm = require('node:vm');
const ts = require('typescript');
const { createProxyMiddleware } = require('http-proxy-middleware');

const origin = 'https://example-4200.euw.devtunnels.ms';
const workspace = JSON.parse(fs.readFileSync('angular.json', 'utf8'));
const build = workspace.projects.mantis.architect.build.configurations.devtunnel;
assert.equal(build.fileReplacements[0].with, 'src/environments/environment.devtunnel.ts');
assert.equal(workspace.projects.mantis.architect.serve.configurations.devtunnel.proxyConfig, 'src/proxy.devtunnel.conf.json');
const exportsObject = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('src/environments/environment.devtunnel.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText,
  { exports: exportsObject, require: () => ({ version: 'test' }), globalThis: { location: { origin } } }
);
assert.equal(exportsObject.environment.apiUrl, origin);
const settings = JSON.parse(fs.readFileSync('src/proxy.devtunnel.conf.json', 'utf8'));
for (const prefix of ['/api', '/uploads']) {
  assert.equal(settings[prefix].target, 'http://127.0.0.1:8080');
  assert.equal(settings[prefix].pathRewrite, undefined, 'The Spring API prefix must be preserved');
}
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const close = (server) => new Promise((resolve) => server.close(resolve));
(async () => {
  const seen = [];
  const backend = http.createServer((request, response) => {
    seen.push({ path: request.url, authorization: request.headers.authorization, origin: request.headers.origin });
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ ok: true }));
  });
  let frontend;
  try {
    await listen(backend);
    const target = 'http://127.0.0.1:' + backend.address().port;
    const api = createProxyMiddleware({ ...settings['/api'], target });
    const uploads = createProxyMiddleware({ ...settings['/uploads'], target });
    frontend = http.createServer((request, response) => {
      (request.url.startsWith('/api/') ? api : uploads)(request, response, () => response.end());
    });
    await listen(frontend);
    const base = 'http://127.0.0.1:' + frontend.address().port;
    const result = await fetch(base + '/api/v1/pricing?test=1', {
      headers: { Authorization: 'Bearer test-token', Origin: origin }
    });
    assert.equal(result.status, 200);
    await result.json();
    await (await fetch(base + '/uploads/buildings/test.png')).json();
    assert.deepEqual(seen, [
      { path: '/api/v1/pricing?test=1', authorization: 'Bearer test-token', origin },
      { path: '/uploads/buildings/test.png', authorization: undefined, origin: undefined }
    ]);
    console.log('PASS: tunnel environment, API prefix, JWT forwarding and uploaded-file proxy.');
  } finally {
    if (frontend) await close(frontend);
    await close(backend);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
