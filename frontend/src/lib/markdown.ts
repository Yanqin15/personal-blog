import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';
import type { Root, Element } from 'hast';

export type TocItem = { id: string; text: string; level: 2 | 3 };

const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [
      ...(defaultSchema.attributes?.a || []),
      'href',
      'title',
      ['target', '_blank'],
      ['rel', 'noopener', 'noreferrer', 'noopener noreferrer'],
    ],
    img: [...(defaultSchema.attributes?.img || []), 'src', 'alt', 'title', 'width', 'height'],
    code: [...(defaultSchema.attributes?.code || []), ['className', /^language-./, 'hljs']],
    span: [...(defaultSchema.attributes?.span || []), ['className', /^hljs-/]],
    h2: [...(defaultSchema.attributes?.h2 || []), 'id'],
    h3: [...(defaultSchema.attributes?.h3 || []), 'id'],
    th: [...(defaultSchema.attributes?.th || []), 'align'],
    td: [...(defaultSchema.attributes?.td || []), 'align'],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  tagNames: [...(defaultSchema.tagNames || []), 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
};

function textOf(node: Element): string {
  let out = '';
  visit(node, 'text', (t: { value: string }) => {
    out += t.value;
  });
  return out;
}

function extractToc() {
  return (tree: Root, file: { data: Record<string, unknown> }) => {
    const toc: TocItem[] = [];
    visit(tree, 'element', (node: Element) => {
      if (node.tagName === 'h2' || node.tagName === 'h3') {
        const id = String(node.properties?.id || '');
        if (id) toc.push({ id, text: textOf(node), level: node.tagName === 'h2' ? 2 : 3 });
      }
    });
    file.data.toc = toc;
  };
}

function hardenTree() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName === 'a') {
        const href = String(node.properties?.href || '');
        const lower = href.trim().toLowerCase();
        if (
          lower.startsWith('javascript:') ||
          lower.startsWith('data:') ||
          lower.startsWith('vbscript:')
        ) {
          node.properties = { ...node.properties, href: undefined };
        } else if (/^https?:\/\//i.test(href)) {
          node.properties = {
            ...node.properties,
            target: '_blank',
            rel: ['noopener', 'noreferrer'],
          };
        }
      }
      if (node.tagName === 'img') {
        const src = String(node.properties?.src || '');
        const lower = src.trim().toLowerCase();
        const ok = /^https?:\/\//i.test(src) || (src.startsWith('/') && !src.startsWith('//'));
        if (!ok || lower.startsWith('javascript:')) {
          node.properties = { ...node.properties, src: undefined };
        }
      }
      if (node.tagName === 'table' && parent && typeof index === 'number') {
        const wrap: Element = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-wrap'] },
          children: [node],
        };
        parent.children[index] = wrap;
      }
    });
  };
}

function enhanceCode() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName === 'pre' && parent && typeof index === 'number') {
        const wrap: Element = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['code-block'] },
          children: [
            {
              type: 'element',
              tagName: 'button',
              properties: { type: 'button', className: ['code-copy'], 'data-copy': '1' },
              children: [{ type: 'text', value: '复制' }],
            },
            node,
          ],
        };
        parent.children[index] = wrap;
      }
    });
  };
}

export async function renderMarkdown(md: string): Promise<{ html: string; toc: TocItem[] }> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSlug)
    .use(rehypeSanitize, schema as never)
    .use(extractToc)
    .use(hardenTree)
    .use(rehypeHighlight, { detect: false, plainText: ['plaintext', 'txt', 'text'] })
    .use(enhanceCode)
    .use(rehypeStringify)
    .process(md || '');

  return { html: String(file), toc: ((file.data as { toc?: TocItem[] }).toc || []) };
}
