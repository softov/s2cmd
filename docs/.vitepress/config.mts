import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type DefaultTheme } from 'vitepress';

/** The `docs/` folder, which is the site's source. */
const DOCS = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The repository root, which a link that leaves `docs/` is resolved against. */
const ROOT = resolve(DOCS, '..');

/** Where a file outside `docs/` is shown, at the branch the site is built from. */
const GITHUB = 'https://github.com/softov/s2cmd';

const { description } = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { description: string };

const page = (text: string, link: string): DefaultTheme.SidebarItem => ({ text, link });

/** The docs sidebar: one group per folder, in the order `docs/README.md` lists them. */
const sidebar: DefaultTheme.SidebarItem[] = [
  {
    text: 'Start',
    items: [
      page('Get started', '/start/GET-STARTED'),
      page('Install', '/start/INSTALL'),
    ],
  },
  {
    text: 'Write a document',
    items: [
      page('The document', '/write/DOCUMENT'),
      page('Steps and executors', '/write/EXECUTORS'),
      page('Placeholders', '/write/PLACEHOLDERS'),
      page('Composing documents', '/write/COMPOSING'),
      page('Configuration', '/write/CONFIG'),
      page('HTTP defaults', '/write/HTTP-DEFAULTS'),
      page('OpenAPI sources', '/write/OPENAPI'),
      page('Authentication', '/write/AUTHENTICATION'),
    ],
  },
  {
    text: 'Use what it makes',
    items: [
      page('Command line', '/use/CLI'),
      page('HTTP API', '/use/HTTP'),
      page('MCP tools', '/use/MCP'),
    ],
  },
  {
    text: 'Examples',
    items: [
      page('depot', '/examples/DEPOT'),
      page('gitlab', '/examples/GITLAB'),
      page('Petstore', '/examples/PETSTORE'),
    ],
  },
  {
    text: 'Reference',
    items: [
      page('Commands and options', '/reference/REFERENCE'),
      page('Document keys', '/reference/DOCUMENT-KEYS'),
    ],
  },
];

/** Release notes, newest first. */
const updates: DefaultTheme.SidebarItem[] = [
  { text: 'Updates', items: [page('0.4', '/updates/v0_4'), page('0.3', '/updates/v0_3')] },
];

/**
 * A relative link as the site serves it.
 *
 * A link to a page inside `docs/` stays relative to the page. A link that leaves
 * `docs/`, such as one to a sample, becomes the file on GitHub: `blob` for a
 * file and `tree` for a folder.
 */
const rewrite = (href: string, page: string): string => {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return href;
  const hash = href.indexOf('#');
  const path = hash === -1 ? href : href.slice(0, hash);
  const anchor = hash === -1 ? '' : href.slice(hash);
  const target = resolve(dirname(page), decodeURI(path));
  const inside = relative(DOCS, target);
  if (!inside.startsWith('..')) return href;
  const kind = existsSync(target) && statSync(target).isDirectory() ? 'tree' : 'blob';
  const repo = relative(ROOT, target).split(sep).join('/');
  return `${GITHUB}/${kind}/main/${encodeURI(repo)}${anchor}`;
};

export default defineConfig({
  title: 's2cmd',
  description,
  base: process.env.DOCS_BASE ?? '/s2cmd/',
  cleanUrls: true,
  lastUpdated: true,
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: `${process.env.DOCS_BASE ?? '/s2cmd/'}logo.svg` }]],

  markdown: {
    config(md) {
      // Inline code is shown as written, so a `{name}` placeholder in it is text and not a Vue expression.
      const code = md.renderer.rules.code_inline!;
      md.renderer.rules.code_inline = (tokens, index, options, env, self) => {
        tokens[index]!.attrSet('v-pre', '');
        return code(tokens, index, options, env, self);
      };

      md.core.ruler.push('s2cmd-relative-links', (state) => {
        const page: string | undefined = state.env?.path;
        if (page === undefined) return;
        for (const token of state.tokens) {
          for (const child of token.children ?? []) {
            if (child.type !== 'link_open') continue;
            const href = child.attrGet('href');
            if (href) child.attrSet('href', rewrite(href, page));
          }
        }
      });
    },
  },

  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: 'Get started', link: '/start/GET-STARTED' },
      { text: 'Updates', link: '/updates/v0_4', activeMatch: '^/updates/' },
      { text: 'All documents', link: '/README' },
    ],
    socialLinks: [
      { icon: 'github', link: GITHUB },
      { icon: 'npm', link: 'https://www.npmjs.com/package/s2cmd' },
    ],
    sidebar: { '/updates/': updates, '/': sidebar },
    search: { provider: 'local' },
    outline: { level: [2, 3] },
    editLink: {
      pattern: `${GITHUB}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License.',
    },
  },
});
