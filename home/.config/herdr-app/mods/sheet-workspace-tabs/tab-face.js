import { div, image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

// Mirror the Spaces tab and inline pane rows; Herdr isolates each mod's imports.
const statusNames = { working: "Working", blocked: "Needs you", done: "Done", idle: "Idle" };
const harnessGlyphs = {
  "icons/codex.svg": "\uec81",
  "icons/claude.svg": "\uec82",
  "icons/copilot.svg": "\uec1e",
  "icons/cursor.svg": "\uec5c",
};
const workingPane = pane => pane.terminal && pane.program && !pane.program.shell && !pane.program.agent;
const nvimBuffer = pane => pane?.program?.key === "nvim" && pane.title?.startsWith("nvim: ")
  ? pane.title.slice(6).trim() : "";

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

function tabLabel(tab, pane) {
  const program = pane?.program;
  const fallback = tab.named ? tab.name : program?.name ?? "Terminal";
  if (!program?.agent || (tab.named && tab.name !== program.name)) return fallback;

  const raw = pane.title ?? "";
  let title = raw.replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
  if (pane.app === "pi" || program.key === "pi") title = formatPiTitle(title, pane.cwd);
  else if (pane.app === "devin" || program.key === "devin") title = title.replace(/^devin\s*:\s*/i, "");
  const path = /^[~/]|^[A-Za-z]:\\/.test(raw.replace(/^[^\p{L}\p{N}~/]+/u, ""));
  if (!title || title === pane.terminal || title === program.name ||
    title.toLowerCase() === program.key || path || title.includes("@")) return fallback;
  return title;
}

export function tabFace(tab, allPanes, t, active, workspaceColor) {
  const panes = allPanes.filter(pane => pane.tab === tab.id);
  const pane = (tab.active ? panes.find(pane => pane.focused) : null) ?? panes[0];
  const count = panes.length > 1 ? panes.length : 0;
  const inline = count > 0 && !tab.named;
  const working = panes.some(workingPane);
  const program = !count || inline ? pane?.program : null;
  const status = pane?.status;
  const buffer = !tab.named ? nvimBuffer(pane) : "";
  const neutralInk = active ? t.foreground : tab.settled ? t.dim : t.muted;
  const ink = tab.active ? workspaceColor : neutralInk;

  let name = count && tab.named ? tab.name : buffer || tabLabel(tab, pane);
  let icon = program?.icon;
  let tint = program?.tint;
  let iconOnly = false;
  if (inline) {
    const detail = buffer || (program?.agent ? tabLabel({ named: false }, pane)
      : program?.shell && pane.cwd ? pane.cwd.replace(/\/+$/, "").split("/").pop() || pane.cwd : "");
    name = pane.name || [program?.name || pane.title || "Pane 1",
      detail === program?.name ? "" : detail].filter(Boolean).join(" \u00b7 ");
    if (program && (!icon || icon === "icons/program.svg")) { icon = "icons/shell.svg"; tint = true; }
  } else if (program && !program.agent) {
    const generic = !program.shell && (!icon || icon === "icons/program.svg");
    if (generic) { icon = "icons/shell.svg"; tint = true; }
    if (program.shell && program.name !== "zsh") icon = null;
    iconOnly = Boolean(icon && !generic && !buffer &&
      (!tab.named || [program.key, program.name.toLowerCase()].includes(name.toLowerCase())));
  }
  const label = program?.agent ? `${name} \u00b7 ${program.name} \u00b7 ${statusNames[status] ?? "Status unavailable"}`
    : iconOnly ? program.name : name;
  const details = [label, count ? `${count} panes` : "", working ? "Terminal working" : ""].filter(Boolean).join(" \u00b7 ");
  return {
    name: iconOnly ? "" : name, count, details, ink, icon, tint,
    harness: program?.agent ? program.icon ?? "icons/agent.svg" : null,
    harnessColor: status ? t[status] ?? t.unknown : t.dim,
    iconColor: (inline ? workingPane(pane) : working) ? t.working
      : inline ? (pane.focused ? t.foreground : t.muted) : neutralInk,
    paneMarker: inline ? (pane.focused ? workspaceColor : workingPane(pane) ? t.working : t.border) : null,
  };
}

function harnessIcon(path, color) {
  const glyph = harnessGlyphs[path];
  if (glyph) return h_flex().size(14).flex_none().items_center().justify_center()
    .font_family("IntoneMono Nerd Font").text_size(14).text_color(color).child(glyph);
  if (/\.svg$/i.test(path)) return svg(path).size(14).flex_none().text_color(color);
  return h_flex().size(16).flex_none().items_center().justify_center()
    .rounded(4).border_1().border_color(color).child(image(path).size(12));
}

export function tabContent(face, t) {
  const parts = [];
  if (face.paneMarker) parts.push(div().size(5).rounded_full().flex_none().bg(face.paneMarker));
  if (face.harness) parts.push(harnessIcon(face.harness, face.harnessColor));
  else if (face.icon) parts.push(face.tint
    ? svg(face.icon).size(14).flex_none().text_color(face.iconColor)
    : image(face.icon).size(14).flex_none());
  if (face.name) parts.push(div().flex_initial().min_w(0).max_w(170).truncate().child(face.name));
  if (face.count) parts.push(div().flex_none().px(3).text_size(11).text_color(t.dim).child(String(face.count)));
  return parts;
}
