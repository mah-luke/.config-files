import { image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

export const statusNames = { working: "Working", blocked: "Needs you", done: "Done", idle: "Idle" };

export function formatAgentTitle(title, source, cwd = source?.cwd) {
  if (source?.app === "pi" || source?.program?.key === "pi") return formatPiTitle(title, cwd);
  return source?.app === "devin" || source?.program?.key === "devin"
    ? title.replace(/^devin\s*:\s*/i, "") : title;
}

function formatPiTitle(title, cwd) {
  const label = title.replace(/^\u03c0 -(?:\s+|$)/, "");
  if (label === title) return title;

  // The basename can itself contain the separator, including for unnamed sessions.
  const directory = cwd?.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
  if (label === directory) return label;
  const suffix = ` - ${directory}`;
  if (directory && label.endsWith(suffix)) return label.slice(0, -suffix.length);
  const separator = label.lastIndexOf(" - ");
  return separator < 0 ? label : label.slice(0, separator);
}

const harnessGlyphs = {
  "icons/codex.svg": "\uec81",   // cod-openai
  "icons/claude.svg": "\uec82",  // cod-claude
  "icons/copilot.svg": "\uec1e", // cod-copilot
  "icons/cursor.svg": "\uec5c",  // cod-cursor
};

export function harnessIcon(program, color) {
  const path = program?.icon ?? "icons/agent.svg";
  const glyph = harnessGlyphs[path];
  if (glyph) {
    return h_flex().size(14).flex_none().items_center().justify_center()
      .font_family("IntoneMono Nerd Font").text_size(14).text_color(color).child(glyph);
  }
  if (/\.svg$/i.test(path)) return svg(path).size(14).flex_none().text_color(color);
  return h_flex().size(16).flex_none().items_center().justify_center()
    .rounded(4).border_1().border_color(color).child(image(path).size(12));
}
