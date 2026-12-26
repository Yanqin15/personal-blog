import MarkdownIt from 'markdown-it';

type Token = {
  type: string;
  content: string;
  children: Token[] | null;
};

const parser = new MarkdownIt({
  html: true,
  linkify: false,
  breaks: false,
  typographer: false,
});
parser.validateLink = () => true;

function collectPlainText(tokens: Token[], parts: string[]) {
  for (const token of tokens) {
    if (token.type === 'fence' || token.type === 'code_block') {
      const content = (token.content || '').replace(/\s+/g, ' ').trim();
      if (content) parts.push(content);
      continue;
    }
    if (token.type === 'html_block' || token.type === 'html_inline') {
      continue;
    }
    if (token.type === 'softbreak' || token.type === 'hardbreak' || token.type === 'hr') {
      parts.push(' ');
      continue;
    }
    if (token.children && token.children.length) {
      collectPlainText(token.children, parts);
      continue;
    }
    if ((token.type === 'text' || token.type === 'code_inline') && token.content) {
      parts.push(token.content);
    }
  }
}

export function excerptFromMarkdown(md: string, maxLen = 160): string {
  const tokens = parser.parse(md || '', {});
  const parts: string[] = [];
  collectPlainText(tokens, parts);
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen);
}

export function escapeLike(keyword: string): string {
  return keyword.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}
