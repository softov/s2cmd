import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";

it("runs an OpenAPI CLI with forms, cookie login, Basic auth, config changes, and logout", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-openapi-'));
  const seen: { path: string; body: string; cookie: string; authorization: string }[] = [];
  const server = createServer((request, response) => {
    let body = ''; request.on('data', (chunk) => { body += String(chunk); });
    request.on('end', () => {
      seen.push({ path: request.url!, body, cookie: request.headers.cookie ?? '', authorization: request.headers.authorization ?? '' });
      response.setHeader('content-type', 'application/json');
      if (request.url === '/login') response.setHeader('set-cookie', 'session=opaque; Path=/; HttpOnly');
      response.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/public': { get: { operationId: 'readPublic', tags: ['public'], security: [] } },
      '/clients': { post: { operationId: 'listClients', tags: ['clients'], requestBody: { content: {
        'application/x-www-form-urlencoded': { schema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1 } } } },
      } } } },
    } }));
    writeFileSync(join(cwd, 'commands.json'), JSON.stringify({ name: 'fixture', sources: { api: {
      type: 'openapi', path: 'api.json', endpoint: '{$config.api}', auth: { type: '{$config.auth}', username: '{$env.TEST_USER}', password: '{$env.TEST_PASSWORD}',
        login: { path: '/login', body: { username: '{$env.TEST_USER}', password: '{$env.TEST_PASSWORD}' } } },
    } }, configSchema: { api: { type: 'string', format: 'uri', default: endpoint }, auth: { type: 'string', enum: ['cookie', 'basic', 'none'], default: 'cookie' } } }));
    const run = async (...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', createRequire(import.meta.url).resolve('tsx'), fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd, TEST_USER: 'tester', TEST_PASSWORD: 'a & b' } });
    expect((await run()).stdout).toContain('clients');
    expect(seen).toHaveLength(0);
    await run('auth', 'login');
    expect(new URLSearchParams(seen[0]!.body).get('password')).toBe('a & b');
    await run('clients', '--limit', '3', '--json');
    expect(seen.at(-1)!.cookie).toBe('session=opaque');
    expect(seen.at(-1)!.body).toBe('limit=3');
    const status = await run('auth', 'status', '--json');
    expect(JSON.parse(status.stdout).session).toBe(true); expect(status.stdout).not.toContain('opaque');
    await run('auth', 'logout');
    await run('clients'); expect(seen.at(-1)!.cookie).toBe('');
    await run('auth', 'login');
    await run('config', 'set', 'api', endpoint + '/other');
    await run('clients'); expect(seen.at(-1)!.path).toBe('/other/clients'); expect(seen.at(-1)!.cookie).toBe('');
    await run('config', 'set', 'auth', 'basic');
    await run('clients');
    expect(seen.at(-1)!.authorization).toBe('Basic ' + Buffer.from('tester:a & b').toString('base64'));
    await run('public');
    expect(seen.at(-1)!.authorization).toBe(''); expect(seen.at(-1)!.cookie).toBe('');
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30_000);

it("uploads a file from a multipart operation, and serves it as a tool only with allowFiles", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-upload-'));
  const received: { name: string; type: string; text: string; title: unknown }[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []; request.on('data', (chunk: Buffer) => { chunks.push(chunk); });
    request.on('end', () => {
      void new Request('http://test' + request.url, { method: 'POST', headers: request.headers as Record<string, string>, body: Buffer.concat(chunks) }).formData().then(async (form) => {
        const file = form.get('file') as File;
        received.push({ name: file.name, type: file.type, text: await file.text(), title: form.get('title') });
        response.setHeader('content-type', 'application/json');
        response.end('{"saved":true}');
      });
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    writeFileSync(join(cwd, 'logo.png'), 'PNG bytes');
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/logo/upload': { post: { operationId: 'uploadLogo', requestBody: { content: { 'multipart/form-data': {
        schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' }, title: { type: 'string' } }, required: ['file'] },
        encoding: { file: { contentType: 'image/png' } },
      } } } } },
      '/logo/name': { post: { operationId: 'nameLogo', requestBody: { content: { 'application/json': {
        schema: { type: 'object', properties: { title: { type: 'string' } } },
      } } } } },
    } }));
    const document = (source: Record<string, unknown>) => JSON.stringify({ name: 'fixture', sources: { api: { type: 'openapi', path: 'api.json', endpoint, ...source } } });
    const run = async (...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', createRequire(import.meta.url).resolve('tsx'), fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd } });
    const tools = async () => (JSON.parse((await run('mcp', 'tools', '--json')).stdout) as { tools: { name: string }[] }).tools.map((tool) => tool.name);

    writeFileSync(join(cwd, 'commands.json'), document({}));
    expect(JSON.parse((await run('logo', 'upload', '--file', './logo.png', '--title', 'Logo', '--json')).stdout)).toEqual({ saved: true });
    expect(received).toEqual([{ name: 'logo.png', type: 'image/png', text: 'PNG bytes', title: 'Logo' }]);
    await expect(run('logo', 'upload', '--file', './missing.png')).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('no file at ./missing.png') });
    expect((await run('logo', 'upload', '--help')).stdout).toContain('--file PATH');

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: true }));
    expect(await tools()).toEqual(['api_nameLogo']);
    writeFileSync(join(cwd, 'commands.json'), document({ mcp: true, allowFiles: true }));
    expect(await tools()).toEqual(['api_uploadLogo', 'api_nameLogo']);

    writeFileSync(join(cwd, 'commands.json'), document({ allowFiles: true }));
    await expect(run('mcp', 'tools')).rejects.toMatchObject({ stderr: expect.stringContaining('api.allowFiles needs mcp: true') });
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(cwd, { recursive: true, force: true });
  }
});
