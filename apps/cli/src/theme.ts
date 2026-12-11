/** Terminal styles (node:util styleText). */

import { styleText } from "node:util";
import type { EditorTheme, MarkdownTheme } from "@folk-agent/tui";

type Format = Parameters<typeof styleText>[0];

/** A text styler; styleText drops colors when stdout is not a terminal or NO_COLOR is set. */
export const style = (format: Format) => (text: string) => styleText(format, text);

export const markdownTheme: MarkdownTheme = {
  heading: style(["bold", "cyan"]),
  link: style("cyan"),
  linkUrl: style("dim"),
  code: style("yellow"),
  codeBlock: style("yellow"),
  codeBlockBorder: style("dim"),
  quote: style("italic"),
  quoteBorder: style("dim"),
  hr: style("dim"),
  listBullet: style("cyan"),
  bold: style("bold"),
  italic: style("italic"),
  strikethrough: style("strikethrough"),
  underline: style("underline"),
};

export const editorTheme: EditorTheme = {
  borderColor: style("dim"),
  selectList: {
    selectedPrefix: style("cyan"),
    selectedText: style("cyan"),
    description: style("dim"),
    scrollInfo: style("dim"),
    noMatch: style("dim"),
  },
};
