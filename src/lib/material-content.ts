export interface MaterialTextBlock {
  type: 'text';
  text: string;
  html?: string;
}

export interface MaterialTableBlock {
  type: 'table';
  rows: string[][];
  htmlRows?: string[][];
}

export type MaterialContentBlock = MaterialTextBlock | MaterialTableBlock;

const CONTENT_PREFIX = 'STANDUPINDO_MATERIAL_BLOCKS:';
export const MATERIAL_TEXT_COLORS = ['#7f1d1d', '#dc2626', '#ea580c', '#15803d', '#1d4ed8', '#7c3aed', '#334155'] as const;
export const MATERIAL_HIGHLIGHT_COLORS = ['#fef08a', '#fed7aa', '#fecaca', '#bbf7d0', '#bfdbfe', '#e9d5ff', '#e2e8f0'] as const;
const ALLOWED_TAGS = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'blockquote', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'hr', 'span', 'font', 'mark', 'sub', 'sup']);
const DROP_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math']);

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeColor(value: string | null) {
  const color = value?.trim().toLowerCase() ?? '';
  if (/^#[\da-f]{3,8}$/i.test(color) || color === 'transparent') return color;
  const rgb = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/);
  if (!rgb || Number(rgb[1]) > 255 || Number(rgb[2]) > 255 || Number(rgb[3]) > 255) return null;
  return color;
}

function isStringRows(value: unknown): value is string[][] {
  return Array.isArray(value) && value.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === 'string'));
}

function serializeSafeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? '');
  if (!(node instanceof HTMLElement)) return '';
  const tagName = node.tagName.toLowerCase();
  if (DROP_CONTENT_TAGS.has(tagName)) return '';
  const children = Array.from(node.childNodes).map(serializeSafeNode).join('');
  if (tagName === 'center') return `<div style="text-align:center">${children}</div>`;
  if (!ALLOWED_TAGS.has(tagName)) return children;
  if (tagName === 'br' || tagName === 'hr') return `<${tagName}>`;
  const styles: string[] = [];
  const alignment = node.style.textAlign || node.getAttribute('align')?.toLowerCase() || '';
  if (['left', 'center', 'right', 'justify'].includes(alignment)) styles.push(`text-align:${alignment}`);
  const foreground = safeColor(node.style.color || node.getAttribute('color'));
  const background = safeColor(node.style.backgroundColor || node.getAttribute('bgcolor'));
  if (foreground) styles.push(`color:${foreground}`);
  if (background) styles.push(`background-color:${background}`);
  if (['bold', 'bolder', '600', '700', '800', '900'].includes(node.style.fontWeight)) styles.push('font-weight:bold');
  if (['italic', 'oblique'].includes(node.style.fontStyle)) styles.push('font-style:italic');
  const decoration = node.style.textDecorationLine || node.style.textDecoration;
  if (decoration.includes('underline')) styles.push('text-decoration:underline');
  if (decoration.includes('line-through')) styles.push('text-decoration:line-through');
  if (['sub', 'super'].includes(node.style.verticalAlign)) styles.push(`vertical-align:${node.style.verticalAlign}`);
  const safeTag = tagName === 'font' ? 'span' : tagName;
  const safeStyle = styles.length ? ` style="${styles.join(';')}"` : '';
  return `<${safeTag}${safeStyle}>${children}</${safeTag}>`;
}

export function sanitizeMaterialHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return escapeHtml(html);
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(parsed.body.childNodes).map(serializeSafeNode).join('');
}

export function parseMaterialContent(content: string): MaterialContentBlock[] {
  if (!content.startsWith(CONTENT_PREFIX)) return [{ type: 'text', text: content }];
  try {
    const blocks = JSON.parse(content.slice(CONTENT_PREFIX.length)) as MaterialContentBlock[];
    if (Array.isArray(blocks) && blocks.every((block) => block && (
      (block.type === 'text' && typeof block.text === 'string' && (block.html === undefined || typeof block.html === 'string'))
      || (block.type === 'table' && isStringRows(block.rows) && (block.htmlRows === undefined || isStringRows(block.htmlRows)))
    ))) return blocks;
  } catch {
    // Keep malformed or older content readable as plain text.
  }
  return [{ type: 'text', text: content }];
}

export function serializeMaterialContent(blocks: MaterialContentBlock[]): string {
  const visibleBlocks = blocks.filter((block) => block.type === 'table' || block.text.trim());
  const hasRichText = visibleBlocks.some((block) => block.type === 'text' && typeof block.html === 'string');
  if (!visibleBlocks.some((block) => block.type === 'table') && !hasRichText) {
    return visibleBlocks.map((block) => block.type === 'text' ? block.text : '').join('\n\n').trim();
  }
  return `${CONTENT_PREFIX}${JSON.stringify(visibleBlocks)}`;
}