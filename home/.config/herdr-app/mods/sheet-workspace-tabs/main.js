// Based on Herdr App 0.1.21's sheet-tabs mod (Apache-2.0; see ../LICENSE).
import { View, div, svg, PathBuilder, Background } from "gpui-kit";
import { Button, h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, checking, focused, nextCommand, run, openOverlay, closeOverlay, props, theme, window, shared, setShared, layout, settings, appHome, readTextFile, writeTextFile } from "herdr";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, railWidth, sidebarMode, sidebarWidthKey, resizeSidebar, rememberWidth, toggleSidebar, hideSidebar, showSidebar } from "./sidebar.js";
import { tabFace, tabContent } from "./tab-face.js";
import { PaneHeader, workspaceColor } from "./pane-header.js";

const TAB_HEIGHT = 35;
const PANEL_CHOICE = "dotfiles.sidebar.selection";
const WORKSPACE_LAYOUT = "main-lazygit";
const PANEL_TERMINALS = new Map([["files", "nvim-terminal"], ["changes", "lazygit-terminal"]]);
const paneFocus = root => findNode(root, "main")?.content?.pane?.focus;

function shownPanel(panel, body) {
  return panel && !panel.hidden ? body?.active ?? null : null;
}

function updateFocusBorders(tree, { color, panelTerminal }, apply = false) {
  const focus = paneFocus(tree);
  let changed = Boolean(focus && color && focus.color !== color);
  if (changed && apply) focus.color = color;
  for (const id of PANEL_TERMINALS.values()) {
    const block = findNode(tree, id);
    if (!block) continue;
    // Even an inactive focus border prevents Herdr from rounding the sheet's corners.
    const border = id === panelTerminal && block.content?.terminal ? color : null;
    const current = block.focus?.border;
    if (border ? current?.color === border && current.width === 2 : !block.focus) continue;
    changed = true;
    if (!apply) continue;
    if (border) block.focus = { border: { width: 2, color: border } };
    else delete block.focus;
  }
  return changed;
}

export default class Tabs extends View {
  init(_props, cx) {
    if (props()?.part === "pane-header") {
      this.paneHeader = new PaneHeader();
      return;
    }
    // Opened as the popup listing tabs scrolled out of view.
    if (props()?.hidden) {
      this.menu = { ids: props().hidden, at: 0, focus: cx.focus_handle(), scroll: ScrollHandle.new() };
      this.menu.focus.focus();
      return;
    }
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    this.shown = [];
    this.widths = new Map();
    this.edges = { left: [], right: [] };
    try { this.panelFit = JSON.parse(localStorage.getItem("panel.fit")); } catch {}
    if (!checking()) cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        if (command === "toggle-sidebar") toggleSidebar();
        else this.movePanelFocus(command);
      }
    });
  }

  movePanelFocus(command) {
    const root = layout();
    const panel = shownPanel(findNode(root, "panel"), findNode(root, "panel-body"));
    const id = PANEL_TERMINALS.get(panel);
    if (!id) return;
    const terminal = findNode(root, id)?.content?.terminal;
    if (!terminal) return;

    const target = focused();
    if (target?.pane && command === `focus-from/${target.pane}`) {
      this.lastPane = target.pane;
      run("pane.focus", { terminal });
    } else if (command === "return-to-pane" && !target?.pane && target?.terminal === terminal) {
      const tabPanes = panes().filter(pane => pane.tab === target.tab);
      const pane = tabPanes.find(pane => pane.pane === this.lastPane) ?? tabPanes[0];
      if (pane) run("pane.focus", { pane: pane.pane });
    }
  }

  fitPanel(panel, rowWidth) {
    const width = panel?.size?.px;
    if (checking() || !Number.isFinite(width) || !Number.isFinite(rowWidth) || rowWidth <= 0) return;

    // The tab row has the same available width as the panes and the right panel together.
    const room = Math.max(panel.min ?? 0, Math.floor(rowWidth - Math.min(240, rowWidth / 2) - 12));
    const saved = this.panelFit;
    const preferred = width === saved?.applied && Number.isFinite(saved.preferred) ? saved.preferred : width;
    const next = panel.hidden ? preferred : Math.min(preferred, room);
    this.panelFit = { applied: next, preferred };
    if (next === preferred && saved?.applied !== saved?.preferred) {
      localStorage.removeItem("panel.fit");
    } else if (next !== preferred && (saved?.applied !== next || saved?.preferred !== preferred)) {
      localStorage.setItem("panel.fit", JSON.stringify(this.panelFit));
    }
    if (next !== width) run("layout.resize", { id: panel.id, px: next });
  }

  // The scroll position only settles after layout: look once things have moved.
  measure(cx) {
    if (!this.shown.length || this.measuring) return;
    this.measuring = cx.timer.after(30, cx => {
      this.measuring = null;
      // Size observers schedule a fresh measurement when the strip gets space.
      const next = this.hidden(), key = e => `${e.left}|${e.right}`;
      if (key(next) !== key(this.edges)) { this.edges = next; cx.notify(); }
    });
  }

  // Tabs at least partly scrolled out of view on each side, nearest first.
  hidden() {
    const off = this.scroll.offset().x, view = this.scroll.viewport_size().width;
    const left = [], right = [];
    if (view <= 0) return { left, right };
    let x = 0;
    for (const { id } of this.shown) {
      const w = this.widths.get(id);
      if (w === undefined) return this.edges;
      if (x < off - 1) left.unshift(id);
      else if (x + w > off + view + 1) right.push(id);
      x += w;
    }
    return { left, right };
  }

  togglePanel(panel, focusSpace) {
    const next = shared(PANEL_CHOICE) === panel ? null : panel;
    setShared("dotfiles.sidebar.open", next && focusSpace ? { space: focusSpace, panel: next } : null);
    setShared(PANEL_CHOICE, next);
  }

  syncSidebar(sidebar) {
    const previous = this.sidebarMode;
    const mode = this.sidebarMode = sidebarMode();
    if (!sidebar) return;

    const width = sidebar.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    // Only on a switch from rail, or while hidden: a visible sidebar being dragged narrow is the user's.
    if (mode === "hide" && !expanded(width) && (previous === "rail" || sidebar.hidden)) {
      if (previous === "rail" && !sidebar.hidden) hideSidebar();
      const remembered = shared(sidebarWidthKey());
      resizeSidebar(expanded(remembered) ? remembered : DEFAULT_SIDEBAR_WIDTH);
    } else if (mode === "rail" && previous === "hide" && sidebar.hidden) {
      if (expanded(width)) setShared(sidebarWidthKey(), width);
      resizeSidebar(railWidth());
      showSidebar();
    }
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The panel terminal follows the workspace; the visibility choice does not.
  syncPanel(space, panel, body, enabled) {
    if (checking() || !panel || !body) return;
    const toggle = shared("dotfiles.sidebar.toggle");
    if (toggle && toggle.space === space?.id) {
      setShared("dotfiles.sidebar.toggle", null);
      this.togglePanel(toggle.panel, space.id);
    }

    const selected = shared(PANEL_CHOICE);
    if (enabled.includes(selected)) {
      if (body.active !== selected) run("layout.select", { stack: body.id, child: selected });
      if (panel.hidden) run("layout.show", { id: panel.id });
    } else if (!panel.hidden) {
      run("layout.hide", { id: panel.id });
    }
  }

  syncFocusBorders(root, color, panel, target, cx) {
    if (checking() || shared("layout") !== WORKSPACE_LAYOUT) return;
    const id = PANEL_TERMINALS.get(panel);
    const panelTerminal = target?.terminal && id && !target.pane &&
      findNode(root, id)?.content?.terminal === target.terminal ? id : null;
    this.focusBorders = { color, panelTerminal };
    if (this.syncingFocusBorders || !updateFocusBorders(root, this.focusBorders)) return;
    this.syncingFocusBorders = true;
    cx.spawn(async () => {
      try {
        // Edit the authored fields only; layout.set would also bake in saved clicks.
        const path = `${appHome()}/layouts/${WORKSPACE_LAYOUT}.json`;
        const source = await readTextFile(path);
        if (!source || shared("layout") !== WORKSPACE_LAYOUT) return;
        const authored = JSON.parse(source);
        if (!updateFocusBorders(authored, this.focusBorders, true)) return;
        await writeTextFile(path, JSON.stringify(authored, null, 2) + "\n", source);
      } catch (error) {
        console.warn(`Could not update the focus borders: ${error}`);
      } finally {
        this.syncingFocusBorders = false;
      }
    });
  }

  renderMenu(t) {
    const close = () => closeOverlay(props().overlay);
    const allPanes = panes();
    const space = spaces().find(s => s.active);
    const tabs = (space?.tabs ?? []).filter(tab => this.menu.ids.includes(tab.id));
    const color = workspaceColor(t, space?.id);
    const pick = tab => { close(); run("tab.select", { id: tab.id }); };
    return v_flex().id("hidden-tabs").track_focus(this.menu.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(tabs.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover").track_scroll(this.menu.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if ((e.key === "up" || e.key === "down") && tabs.length) {
          this.menu.at = (this.menu.at + (e.key === "down" ? 1 : tabs.length - 1)) % tabs.length;
          if (tabs.length > 9) this.menu.scroll.scroll_to_item(this.menu.at);
        }
        else if (e.key === "enter") { if (tabs[this.menu.at]) pick(tabs[this.menu.at]); }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(tabs.map((tab, i) => {
        const cursor = i === this.menu.at;
        const face = tabFace(tab, allPanes, t, tab.active || cursor, color);
        return h_flex().id(`hidden-tab-${tab.id}`).h(31).px(5).gap(7).rounded(5).items_center().flex_none()
          .text_size(12).text_color(face.ink)
          .when(cursor, el => el.bg(t.selected))
          .hover(s => s.bg(t.hover).text_color(tab.active ? face.ink : t.foreground)).cursor_pointer()
          .accessibility_label(face.details).tooltip(face.details)
          .on_click(() => pick(tab))
          .children(tabContent(face, t));
      }));
  }

  render(cx) {
    const t = theme();
    if (this.paneHeader) return this.paneHeader.render(t);
    if (this.menu) return this.renderMenu(t);
    const target = focused();
    if (target?.pane) this.lastPane = target.pane;
    const space = spaces().find(p => p.active);
    const color = workspaceColor(t, space?.id);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    const allPanes = panes();
    const root = layout(), sidebar = findNode(root, SIDEBAR.id), w = window();
    const panel = findNode(root, "panel"), body = findNode(root, "panel-body");
    this.syncFocusBorders(root, space ? color : null, shownPanel(panel, body), target, cx);
    rememberWidth(root, sidebar);
    this.syncSidebar(sidebar);
    // With the sidebar gone the sheet would touch the window's edge: give it the same margin as on the right.
    const leftMargin = findNode(root, "sheet-left-margin");
    if (leftMargin && Boolean(leftMargin.hidden) === Boolean(sidebar?.hidden))
      run(sidebar?.hidden ? "layout.show" : "layout.hide", { id: "sheet-left-margin" });
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(0, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 0;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const windows = w?.platform === "windows";
    const rowWidth = (this.rowWidth ?? Infinity) / settings().zoom;
    const captions = w?.buttons ? 3 * (windows ? 28 : 22) + 2 * 8 + 16 : 0;
    const restore = sidebar?.hidden ? 28 : 0;
    const compact = rowWidth - Math.max(11, lightsPadding) - 12 - captions - restore - 28 < 90;
    const left = Math.max(compact ? 4 : 11, lightsPadding);
    const right = compact ? 4 : 12;
    const captionWidth = w?.buttons && compact ? 3 * 20 + 2 * 4 : captions;
    const tabRoom = rowWidth - left - right - restore - captionWidth - 28;
    // Keep room for the active tab before giving any of it to the panels.
    const panelWidths = (enabled.includes("files") ? 64 : 0) + (enabled.includes("changes") ? 86 : 0);
    const iconWidths = enabled.filter(panel => panel === "files" || panel === "changes").length * 32;
    const panelLabels = tabRoom >= 110 + panelWidths;
    const panelIcons = panelLabels || tabRoom >= 110 + iconWidths;
    const tabWidth = tabRoom - (panelLabels ? panelWidths : panelIcons ? iconWidths : 0);
    const narrowTab = tabWidth < 145;

    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, icon, label, action, round = false, size = round ? 22 : 28) => div().id(id).size(size).flex_none().flex().items_center().justify_center()
      .rounded(round ? size / 2 : 6).when(round, el => el.bg(t.raised)).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label(label).tooltip(label).on_mouse_down("left", stop).on_click(action).child(icon);
    const item = (c, i) => {
      const face = tabFace(c, allPanes, t, c.active, color);
      const squeeze = c.active && narrowTab;
      const tab = h_flex().id(`tab-${c.id}`).h(24).px(squeeze ? 4 : 5).gap(squeeze ? 4 : 7).rounded(5).items_center().flex_none()
        .text_size(12).text_color(face.ink).cursor_pointer().accessibility_label(face.details).tooltip(face.details)
        .when(c.active, el => el.bg(t.selected)
          .when(Number.isFinite(tabWidth), tab => tab.max_w(Math.max(0, tabWidth - 4))))
        .when(!c.active, el => el.hover(s => s.bg(t.hover).text_color(t.foreground)))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = c.id; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from && from !== c.id && shown.some(tab => tab.id === from)) run("tab.move", { id: from, index: i + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .children(tabContent(face, t))
        .when(!squeeze && Boolean(c.zoomed), el => el.child(svg("mods/pane/unzoom.svg").size(12).flex_none().text_color(t.accent)))
        .when(c.active && !squeeze, el => el.child(div().id(`close-${c.id}`).flex_none().text_color(t.dim).hover(s => s.text_color(t.foreground))
          .accessibility_label("Close tab").tooltip("Close tab")
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
      return h_flex().id(`tab-slot-${c.id}`).pr(4).flex_none()
        // A label change on this or an earlier tab can push the active one out.
        .on_size_change((size, cx) => {
          this.widths.set(c.id, size.width / settings().zoom);
          if (i <= active) { this.scroll.scroll_to_item(active); cx.notify(); }
          this.measure(cx);
        })
        .child(tab);
    };
    this.shown = shown;
    const ids = new Set(shown.map(tab => tab.id));
    for (const id of this.widths.keys()) if (!ids.has(id)) this.widths.delete(id);
    if (!shown.length) {
      this.measuring?.cancel();
      this.measuring = null;
      this.edges = { left: [], right: [] };
    }
    const shape = `${[...ids]}|${selected}|${this.rowWidth}`;
    if (shape !== this.shape) { this.shape = shape; this.measure(cx); }
    const hiddenLeft = this.edges.left.filter(id => ids.has(id)), hiddenRight = this.edges.right.filter(id => ids.has(id));
    // How many tabs are off that side; a click lists them.
    const more = (side, hidden) => div().h(TAB_HEIGHT).self_center().flex_none().flex().items_center().when(side === "left", el => el.mr(4)).when(side === "right", el => el.ml(4).mr(6))
      .child(h_flex().id(`more-${side}`).h(22).px(7).items_center().rounded(11).text_size(11.5).font_medium()
        .bg(t.raised).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
        .accessibility_label(`${hidden.length} more tabs`).tooltip(`${hidden.length} more`)
        .on_mouse_down("left", stop).on_click(() => openOverlay({ mod: "sheet-workspace-tabs", kind: "popup", width: 220,
          height: Math.min(310, hidden.length * 31 + 10), props: { hidden } }))
        .child(side === "left" ? `‹ ${hidden.length}` : `${hidden.length} ›`));
    const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
    const fade = side => div().absolute().top(0).h_full().w(36).when(side === "left", el => el.left(0)).when(side === "right", el => el.right(0))
      .child(globalThis.window.paint_path(rect, Background.linear_gradient(side === "left" ? 270 : 90, `${t.chrome}00`, t.chrome)).absolute().top(0).left(0).size_full());
    this.fitPanel(panel, rowWidth);
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label(label).when(!panelLabels, el => el.tooltip(label))
        .text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => this.togglePanel(id)).child(svg(icon).size(14)).when(panelLabels, el => el.child(label));
    };
    const windowIcon = name => svg(`mods/tabs/win-${name}.svg`).size(windows && !compact ? 16 : 14);
    const captionSize = compact ? 20 : windows ? 28 : 22;
    return h_flex().id("sheet-tab-row").relative().size_full().min_w(0).pl(left).pr(right)
      .on_size_change(({ width }, cx) => {
        if (width === this.rowWidth) return;
        this.rowWidth = width;
        cx.notify();
      })
      .on_window_mouse_move(e => { if (e.pressed_button !== "left") this.pressed = null; })
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e, cx) => { this.wheel(e); this.measure(cx); })
      .when(Boolean(sidebar?.hidden), el => el.child(h_flex().h(TAB_HEIGHT).self_center().flex_none().items_center()
        .child(Button.new("restore-sidebar").size(28).flex_none().flex().items_center().justify_center().rounded(6)
          .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).focus(s => s.bg(t.selected))
          .accessibility_label("Show sidebar").tooltip("Show sidebar").on_mouse_down("left", stop)
          .on_click(toggleSidebar).child(svg("mods/workspace-chrome/sidebar.svg").size(15)))))
      .when(hiddenLeft.length > 0, el => el.child(more("left", hiddenLeft)))
      .child(div().relative().flex_initial().min_w(0).h_full()
        .child(h_flex().id("tab-scroll").h_full().items_center().overflow_x_scroll().track_scroll(this.scroll)
          .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } this.measure(cx); })
          .children(shown.map(item)))
        .when(hiddenLeft.length > 0, el => el.child(fade("left")))
        .when(hiddenRight.length > 0, el => el.child(fade("right"))))
      .when(hiddenRight.length > 0, el => el.child(more("right", hiddenRight)))
      .child(div().h(TAB_HEIGHT).self_center().flex_none().flex().items_center()
        .child(button("tab-new", svg("mods/workspace-chrome/plus.svg").size(15), "New tab", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))))
      .child(div().flex_1())
      .child(h_flex().h(TAB_HEIGHT).self_center().flex_none().items_center()
        .when(panelIcons && enabled.includes("files"), el => el.child(panelButton("files", "nvim", "mods/files/file.svg")))
        .when(panelIcons && enabled.includes("changes"), el => el.child(panelButton("changes", "LazyGit", "mods/changes/changes.svg")))
        .when(w?.buttons, el => el.child(h_flex().ml(compact ? 0 : 16).gap(compact ? 4 : 8).flex_none()
          .child(button("minimize", windowIcon("min"), "Minimize", () => run("window.minimize"), !windows, captionSize))
          .child(button("maximize", windowIcon(w.maximized ? "restore" : "max"), w.maximized ? "Restore" : "Maximize", () => run("window.maximize"), !windows, captionSize))
          .child(button("close-window", windowIcon("close"), "Close window", () => run("window.close"), !windows, captionSize)))));
  }
}
