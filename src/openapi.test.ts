import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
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
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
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
    expect((await run('config', 'set', 'auth', 'basic')).stdout).toMatch(/^Saved auth to .+\n$/u);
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
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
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
}, 30_000);

it("sends a Bearer token, replacing a document Authorization header, and never prints it", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-bearer-'));
  const seen: { path: string; authorization: string }[] = [];
  const server = createServer((request, response) => {
    request.resume();
    request.on('end', () => {
      seen.push({ path: request.url!, authorization: request.headers.authorization ?? '' });
      response.setHeader('content-type', 'application/json');
      response.end('{"ok":true}');
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const token = 'brb_0123456789ab_' + 'f'.repeat(64);
  try {
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/public': { get: { operationId: 'readPublic', security: [] } },
      '/clients': { post: { operationId: 'listClients' } },
    } }));
    const document = (auth: Record<string, unknown>) => JSON.stringify({ name: 'fixture',
      sources: { api: { type: 'openapi', path: 'api.json', endpoint, auth } },
      defaults: { http: { headers: { Authorization: 'Basic stale' } } } });
    const run = async (env: Record<string, string>, ...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd, ...env } });

    writeFileSync(join(cwd, 'commands.json'), document({ type: 'bearer', token: '{$env.TEST_KEY}' }));
    await run({ TEST_KEY: token }, 'clients');
    expect(seen.at(-1)).toEqual({ path: '/clients', authorization: `Bearer ${token}` });
    await run({ TEST_KEY: token }, 'public');
    expect(seen.at(-1)).toEqual({ path: '/public', authorization: '' });

    const status = await run({ TEST_KEY: token }, 'auth', 'status', '--json');
    expect(JSON.parse(status.stdout)).toMatchObject({ type: 'bearer', credentials: true, session: false });
    expect(status.stdout + status.stderr).not.toContain(token);
    expect(JSON.parse((await run({ TEST_KEY: '' }, 'auth', 'status', '--json')).stdout)).toMatchObject({ credentials: false });
    writeFileSync(join(cwd, 'commands.json'), document({ type: 'bearer', token: '{$env.S2CMD_TEST_NEVER_SET}' }));
    expect(JSON.parse((await run({}, 'auth', 'status', '--json')).stdout)).toMatchObject({ type: 'bearer', credentials: false });
    writeFileSync(join(cwd, 'commands.json'), document({ type: 'bearer', token: '{$env.TEST_KEY}' }));

    const requests = seen.length;
    await expect(run({ TEST_KEY: '' }, 'clients')).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('Authentication requires token') });
    const broken = 'secret value\r\nX-Injected: 1';
    const refused = run({ TEST_KEY: broken }, 'clients');
    await expect(refused).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('The Bearer token has characters a token cannot have') });
    await expect(refused).rejects.not.toMatchObject({ stderr: expect.stringContaining('secret value') });
    expect(seen).toHaveLength(requests);
    await expect(run({ TEST_KEY: token }, 'auth', 'login')).rejects.toMatchObject({ stderr: expect.stringContaining('Basic and Bearer credentials are sent with each request') });

    writeFileSync(join(cwd, 'commands.json'), document({ type: 'bearer', tokne: '{$env.TEST_KEY}' }));
    await expect(run({ TEST_KEY: token }, 'clients')).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('api.auth: unknown tokne') });
    writeFileSync(join(cwd, 'commands.json'), document({ type: 'barer', token: '{$env.TEST_KEY}' }));
    await expect(run({ TEST_KEY: token }, 'clients')).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('api.auth.type: unknown barer') });
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(cwd, { recursive: true, force: true });
  }
}, 60_000);

it("serves only the operations mcp includes and does not exclude, and counts them in sources", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-select-'));
  try {
    const body = { requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'integer' } } } } } } };
    const upload = { requestBody: { content: { 'multipart/form-data': { schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } } } } };
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/client/list': { post: { operationId: 'clientList', ...body } },
      '/client/delete': { post: { operationId: 'clientDelete', ...body } },
      '/client/import_csv': { post: { operationId: 'clientImport', ...upload } },
      '/support/ticket/list': { post: { operationId: 'ticketList', ...body } },
      '/support/ticket/delete': { post: { operationId: 'ticketDelete', ...body } },
      '/invoice/list': { get: { operationId: 'invoiceList' } },
    } }));
    const document = (source: Record<string, unknown>) => JSON.stringify({ name: 'fixture', sources: { api: { type: 'openapi', path: 'api.json', endpoint: 'http://127.0.0.1:9', ...source } } });
    const run = async (...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd } });
    const tools = async () => (JSON.parse((await run('mcp', 'tools', '--json')).stdout) as { tools: { name: string }[] }).tools.map((tool) => tool.name).sort();
    const counted = async () => (JSON.parse((await run('sources', '--json')).stdout) as { operations: number; tools: number }[])[0];

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: true }));
    expect(await tools()).toEqual(['api_clientDelete', 'api_clientList', 'api_invoiceList', 'api_ticketDelete', 'api_ticketList']);
    expect(await counted()).toMatchObject({ operations: 6, tools: 5 });

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: { include: ['/support/**', 'get /invoice/*'], exclude: ['/**/delete'] } }));
    expect(await tools()).toEqual(['api_invoiceList', 'api_ticketList']);
    expect(await counted()).toMatchObject({ operations: 6, tools: 2 });

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: { include: ['/client/**'] }, allowFiles: true }));
    expect(await tools()).toEqual(['api_clientDelete', 'api_clientImport', 'api_clientList']);

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: { exclude: ['/**/delete', '/client/import_csv'] }, allowFiles: true }));
    expect(await tools()).toEqual(['api_clientList', 'api_invoiceList', 'api_ticketList']);
    // The command line keeps every operation; mcp only chooses the tools.
    expect((await run()).stdout).toContain('delete');

    writeFileSync(join(cwd, 'commands.json'), document({ mcp: { include: ['/suport/**'], exclude: ['/**/remove'] } }));
    await expect(run('mcp', 'tools')).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('api.mcp: "/suport/**", "/**/remove" match no operation') });
    writeFileSync(join(cwd, 'commands.json'), document({ mcp: { include: ['support/**'] } }));
    await expect(run('mcp', 'tools')).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('api.mcp.include: "support/**" is not an operation pattern') });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 60_000);

it("explains a 401 by authentication mode, after the server's own words", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-refused-'));
  const server = createServer((request, response) => {
    request.resume();
    request.on('end', () => {
      response.statusCode = request.url === '/forbidden' ? 403 : 401;
      response.setHeader('content-type', 'application/json');
      // What libbrb_webengine answers a request without a login.
      response.end(request.url === '/forbidden' ? '{"message":"Access Denied"}' : '{"success": false,"code": 0,"message": "Server busy"}');
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/clients': { post: { operationId: 'listClients' } },
      '/forbidden': { post: { operationId: 'forbidden' } },
      '/public': { get: { operationId: 'readPublic', security: [] } },
    } }));
    const document = (sources: Record<string, unknown>) => JSON.stringify({ name: 'fixture', sources });
    const source = (type: string) => ({ type: 'openapi', path: 'api.json', endpoint,
      auth: { type, username: 'u', password: 'p', token: 't0ken', login: { path: '/login', body: { username: 'u' } } } });
    const run = async (...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd } });
    const refusal = async (...args: string[]) => {
      const failed = await run(...args).then(() => undefined, (error: { code: number; stderr: string }) => error);
      expect(failed?.code).toBe(3);
      return failed!.stderr.trim();
    };

    writeFileSync(join(cwd, 'commands.json'), document({ api: source('cookie') }));
    // Every login field has a value, so the refusal is answered with a login, which this server refuses too.
    expect(await refusal('clients')).toBe('fixture: Server busy (HTTP 401): the server refused the login with the saved credentials');
    const unattended = source('cookie');
    unattended.auth.login.body = { username: '{$env.FIXTURE_NOBODY}' };
    writeFileSync(join(cwd, 'commands.json'), document({ api: unattended }));
    expect(await refusal('clients')).toBe('fixture: Server busy (HTTP 401): not logged in, or the session expired; run auth login');
    writeFileSync(join(cwd, 'commands.json'), document({ api: source('cookie') }));
    // A 403 is the server's to explain, and a public operation never had credentials to blame.
    expect(await refusal('forbidden')).toBe('fixture: Access Denied');
    expect(await refusal('public')).toBe('fixture: Server busy');

    writeFileSync(join(cwd, 'commands.json'), document({ api: source('basic') }));
    expect(await refusal('clients')).toContain('(HTTP 401): the server refused the username and password');
    writeFileSync(join(cwd, 'commands.json'), document({ api: source('bearer') }));
    expect(await refusal('clients')).toContain('(HTTP 401): the server refused the token');
    writeFileSync(join(cwd, 'commands.json'), document({ api: { type: 'openapi', path: 'api.json', endpoint } }));
    expect(await refusal('clients')).toContain('(HTTP 401): the source has no auth mapping, so no credentials were sent');
    writeFileSync(join(cwd, 'commands.json'), document({ api: source('none') }));
    expect(await refusal('clients')).toContain('(HTTP 401): the authentication type is none, so no credentials were sent');

    // With several sources, the command to log in carries the source's prefix.
    writeFileSync(join(cwd, 'commands.json'), document({ one: unattended, two: unattended }));
    expect(await refusal('one', 'clients')).toContain('run one auth login');
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(cwd, { recursive: true, force: true });
  }
}, 60_000);

it("takes credentials from the environment, else the saved config, and never shows a saved password", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-openapi-'));
  const seen: string[] = [];
  const server = createServer((request, response) => {
    seen.push(request.headers.authorization ?? '');
    response.setHeader('content-type', 'application/json');
    response.end('{"ok":true}');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const basic = (user: string, password: string): string => 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');
  try {
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: { '/clients': { get: { operationId: 'listClients' } } } }));
    writeFileSync(join(cwd, 'commands.json'), JSON.stringify({ name: 'fixture', sources: { api: {
      type: 'openapi', path: 'api.json', endpoint,
      auth: { type: 'basic', username: { first: ['{$env.TEST_USER}', '{$config.username}'] }, password: { first: ['{$env.TEST_PASSWORD}', '{$config.password}'] } },
    } }, configSchema: { username: { type: 'string' }, password: { type: 'string', writeOnly: true } } }));
    const run = async (env: Record<string, string>, ...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: join(cwd, 'home'), XDG_STATE_HOME: cwd, TEST_USER: '', TEST_PASSWORD: '', ...env } });

    await expect(run({}, 'clients')).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('needs one of {$env.TEST_USER}, {$config.username}') });

    // Outside a terminal nothing can ask, so a left-out value is an error, not a hang.
    await expect(run({}, 'config', 'set', 'password')).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('config set password needs a value') });

    const saved = await run({}, 'config', 'set', 'password', 's3cret', '--json');
    expect(saved.stdout).not.toContain('s3cret');
    expect(JSON.parse(saved.stdout)).toMatchObject({ key: 'password', value: '********', path: join(cwd, 'home', 'fixture', 'config.json') });
    await run({}, 'config', 'set', 'username', 'saved');

    const shown = await run({}, 'config', '--json');
    expect(JSON.parse(shown.stdout).values).toEqual({ username: 'saved', password: '********' });
    const table = await run({}, 'config');
    expect(table.stdout).toContain('********'); expect(table.stdout).not.toContain('s3cret');
    expect((await run({}, 'auth', 'status', '--json')).stdout).not.toContain('s3cret');

    await run({}, 'clients');
    expect(seen.at(-1)).toBe(basic('saved', 's3cret'));
    await run({ TEST_USER: 'env', TEST_PASSWORD: 'from env' }, 'clients');
    expect(seen.at(-1)).toBe(basic('env', 'from env'));
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30_000);

it("loads help and configuration before the endpoint is set, and asks for it only when a request needs it", async () => {
  const cwd = mkdtempSync(join(tmpdir(), 's2cmd-openapi-'));
  const seen: string[] = [];
  const server = createServer((request, response) => {
    seen.push(request.url!);
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    writeFileSync(join(cwd, 'api.json'), JSON.stringify({ openapi: '3.1.0', paths: {
      '/clients': { get: { operationId: 'listClients', tags: ['clients'] } },
    } }));
    writeFileSync(join(cwd, 'commands.json'), JSON.stringify({ name: 'fixture', sources: { api: {
      type: 'openapi', path: 'api.json', endpoint: '{$config.api}', auth: { type: 'cookie', login: { path: '/login', body: {} } },
    } }, configSchema: { api: { type: 'string', format: 'uri' } } }));
    const run = async (...args: string[]) => promisify(execFile)(process.execPath,
      ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href, fileURLToPath(new URL('./s2cmd.ts', import.meta.url)), '--document', 'commands.json', ...args],
      { cwd, env: { ...process.env, FIXTURE_CONFIG: '', XDG_CONFIG_HOME: cwd, XDG_STATE_HOME: cwd } });
    expect((await run()).stdout).toContain('clients');
    expect((await run('config', 'keys')).stdout).toContain('api');
    expect((await run('sources', '--json')).stdout).toContain('"operations": 1');
    await expect(run('clients')).rejects.toMatchObject({ stderr: expect.stringContaining('{$config.api}') });
    await run('config', 'set', 'api', endpoint);
    await run('clients');
    expect(seen).toEqual(['/clients']);
  } finally {
    server.close();
    rmSync(cwd, { recursive: true, force: true });
  }
}, 30_000);
