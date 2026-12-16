/**
 * Gives headings that contain emojis the same anchor they would get without them.
 *
 * Docusaurus slugs a heading's raw text, so `## 📦 The Bundler` becomes `#-the-bundler`, and an
 * emoji with a variation selector (🗜️) even leaves an invisible U+FE0F at the start of the id.
 * Links written by hand (`#the-bundler`) then never match. This plugin runs before Docusaurus's
 * own heading plugin and hands it the emoji-free text as the id; Docusaurus still slugs and
 * de-duplicates it. Headings without emojis, and headings with an explicit `{#id}`, are untouched.
 */

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> } & Record<string, unknown>;
}

const EMOJI_CHARS = '[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{Regional_Indicator}\\u{FE0F}\\u{200D}\\u{20E3}]';
const HAS_EMOJI = new RegExp(EMOJI_CHARS, 'u');
const ALL_EMOJI = new RegExp(EMOJI_CHARS, 'gu');
const EXPLICIT_ID = /\{#[^}]+\}\s*$/;
// Docusaurus 3.10+ also reads an explicit id from a trailing comment: {/* #my-id */} or <!-- #my-id -->
const COMMENT_ID = /^(\/\*|<!--)\s*#\S/;

function hasCommentId(heading: MdNode): boolean {
  const last = heading.children?.at(-1);
  return (last?.type === 'mdxTextExpression' || last?.type === 'html') && COMMENT_ID.test((last.value ?? '').trim());
}

function textOf(node: MdNode): string {
  if (typeof node.value === 'string') {
    return node.value;
  }
  return (node.children ?? []).map(textOf).join('');
}

function visitHeadings(node: MdNode, onHeading: (heading: MdNode) => void): void {
  if (node.type === 'heading') {
    onHeading(node);
    return;
  }
  node.children?.forEach((child) => visitHeadings(child, onHeading));
}

export default function emojiHeadingIds() {
  return (root: MdNode): void => {
    visitHeadings(root, (heading) => {
      // Same text Docusaurus slugs: raw html/jsx children are left out.
      const text = (heading.children ?? [])
        .filter(({ type }) => type !== 'html' && type !== 'jsx')
        .map(textOf)
        .join('');

      if (EXPLICIT_ID.test(text) || hasCommentId(heading) || !HAS_EMOJI.test(text)) {
        return;
      }

      const withoutEmoji = text.replace(ALL_EMOJI, '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (withoutEmoji === '') {
        return;
      }

      const data = (heading.data ??= {});
      const properties = (data.hProperties ??= {});
      if (properties.id === undefined) {
        properties.id = withoutEmoji;
      }
    });
  };
}
