// Workspace sidebar adapted from Herdr App 0.1.21's sheet-side mod (Apache-2.0; see ../LICENSE).
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, layout, nextCommand, openOverlay, props, run, setShared, shared, spaces, theme, window } from "herdr";
import { AgentList, groupedBySpace } from "./agents.js";
import { EXPANDED_WORKSPACES, SpaceList } from "./spaces.js";

export default class SpacesAndTabs extends View {
  init(_props, cx) {
    this.focus = cx.focus_handle();
    if (!checking()) cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        const agentNav = /^(agent(?:-group)?)-(next|prev)$/.exec(command);
        if (agentNav) {
          this.agentList?.navigate(agentNav[2] === "next" ? 1 : -1, agentNav[1] === "agent-group");
          continue;
        }
        if (command === "fold-agent" || command === "fold-agent-group") {
          this.agentList?.foldSelection(command === "fold-agent-group", cx);
          continue;
        }
        if (command === "fold-workspace" || command === "fold-tab") {
          this.list?.foldSelection(command === "fold-tab");
          continue;
        }
        if (command.startsWith("expand-only:")) {
          if (this.list) setShared(EXPANDED_WORKSPACES, command.slice("expand-only:".length).split(",").filter(Boolean));
          continue;
        }
        if (command === "focus") this.focus.focus();
        if (!this.focus.is_focused()) continue;
        if (command === "prefix" || command === "select") {
          const selection = command === "select" ? (this.agentList ? "agents" : "tabs") : null;
          openOverlay({ mod: "tmux-prefix", kind: "popup", at: "top", offset: 48, width: 420, height: 168,
            props: { fromSidebar: true, selection } });
        } else if (command.startsWith("move-")) {
          run("pane.go", { direction: command.slice(5) });
        }
      }
    });
    if (props()?.part === "agents") {
      this.agentList = new AgentList(cx, !checking());
      return;
    }
    this.list = new SpaceList(cx, !checking());
    this.scroll = ScrollHandle.new();
  }

  sidebar(t) {
    return v_flex().size_full().min_h(0).text_size(13).track_focus(this.focus)
      .focus(el => el.border_color(t.accent)).border_1().border_color(t.chrome)
      .on_key_down((event, cx) => {
        if (event.modifiers.control || event.modifiers.alt || event.modifiers.platform || event.modifiers.shift) return;
        const key = event.key_char || event.key;
        if (key === "l" || key === "right" || key === "escape") {
          run("pane.go", { direction: "right" });
        } else if (key === "j" || key === "down" || key === "k" || key === "up") {
          const next = key === "j" || key === "down";
          run(next ? "space.next" : "space.prev");
        } else {
          return;
        }
        cx.stop_propagation();
      });
  }

  revealSelection() {
    if (this.list.activeAt >= 0) this.scroll.scroll_to_item(this.list.activeAt);
  }

  cancelDrag(cx) {
    if (this.list.pressed === null) return;
    this.list.pressed = this.list.over = null;
    cx.notify();
  }

  renderAgents(t, narrow, cx) {
    const list = agents();
    const rows = this.agentList.rows(t, narrow, cx);
    const grouped = groupedBySpace();
    const needs = list.filter(agent => agent.status === "blocked").length;
    const heading = h_flex().flex_1().gap(6).items_center().child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
    const sort = div().id("sheet-agent-sort").size(26).flex_none().items_center().justify_center()
      .rounded(7).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
      .tooltip(`Sort workspaces: ${grouped ? "Workspace order" : "Agent priority"}`)
      .on_click(() => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }))
      .child(svg(`mods/workspace-chrome/${grouped ? "layers" : "clock"}.svg`).size(15));

    return this.sidebar(t)
      .when(!narrow, el => el.child(h_flex().h(30).flex_none().mx(8).mt(6).px(8).items_center()
        .text_size(11.5).font_medium().text_color(t.dim).child(heading).child(sort)))
      .when(!narrow && rows.length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(rows))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.bg(t.hover)).cursor_pointer()
          .tooltip("Expand sidebar").on_click(() => {
            const width = shared(JSON.stringify(["sidebar.width", shared("layout")]));
            run("layout.resize", { id: "sidebar", px: typeof width === "number" && width >= 160 ? width : 268 });
          }).child("»"))));
  }

  render(cx) {
    const t = theme();
    const sidebar = layout()?.children?.find(node => node.id === "sidebar");
    const narrow = (sidebar?.size?.px ?? 268) < 160;
    if (this.agentList) return this.renderAgents(t, narrow, cx);
    const allSpaces = spaces();
    const rows = this.list.rows(t, narrow, allSpaces);
    const activeSpace = allSpaces.find(space => space.active);
    const selected = narrow ? activeSpace?.id : activeSpace?.tabs.find(tab => tab.active)?.id;
    if (selected !== this.revealed || this.list.activeAt !== this.revealedAt || narrow !== this.narrow) {
      this.revealed = selected;
      this.revealedAt = this.list.activeAt;
      this.narrow = narrow;
      this.revealSelection();
    }

    return this.sidebar(t)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelDrag(cx);
      })
      .when(!narrow && window()?.platform === "macos" && !window()?.fullscreen, el => el.child(
        h_flex().flex_none().mx(10).h(28).px(9).gap(8).items_center().rounded(7)
          .id("sheet-search").bg(t.hover).text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.selected).text_color(t.foreground))
          .on_click(() => run("app.palette"))
          .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
          .child(div().truncate().text_size(12.5).child("Search or run")),
      ))
      .child(h_flex().h(30).flex_none().mt(1).mx(narrow ? 0 : 8).px(narrow ? 0 : 8)
        .items_center().text_size(11.5).font_medium().text_color(t.dim)
        .when(narrow, el => el.justify_center())
        .when(!narrow, el => el.justify_between().child("Spaces"))
        .child(h_flex().id("sheet-new-space").size(26).items_center().justify_center().rounded(7)
          .cursor_pointer().tooltip("New space").hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => run("space.new"))
          .child(svg("mods/workspace-chrome/plus.svg").size(15))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.list.activeAt < 0) return;
          this.revealSelection();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelDrag(cx))
        .children(rows));
  }
}
