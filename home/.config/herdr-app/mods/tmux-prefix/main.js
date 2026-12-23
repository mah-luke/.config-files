import { View, div } from "gpui-kit";
import { agents, checking, closeOverlay, exec, focused, hc, layout, layoutOptions, nextCommand, notify, openOverlay, panes, props, run, setShared, shared, spaces, terminals, theme, window } from "herdr";

// Keep the prefix bindings aligned with home/.config/tmux/tmux.conf.
const bindings = new Map([
    ["h", ["pane.go", { direction: "left" }]],
    ["j", ["pane.go", { direction: "down" }]],
    ["k", ["pane.go", { direction: "up" }]],
    ["l", ["pane.go", { direction: "right" }]],
    ["left", ["pane.go", { direction: "left" }]],
    ["down", ["pane.go", { direction: "down" }]],
    ["up", ["pane.go", { direction: "up" }]],
    ["right", ["pane.go", { direction: "right" }]],
    ["-", ["pane.split", { direction: "right" }]],
    ["%", ["pane.split", { direction: "right" }]],
    ['"', ["pane.split", { direction: "down" }]],
    ["c", ["tab.new"]],
    ["f", ["mod.open", { name: "picker" }]],
    ["n", ["tab.next"]],
    ["p", ["tab.prev"]],
    ["z", ["pane.zoom"]],
]);

const navigation_bindings = new Map([
    ["h", -1],
    ["j", 1],
    ["k", -1],
    ["l", 1],
]);

function navigate_sidebar(step, by_workspace) {
    const all_spaces = spaces();
    const active_space = all_spaces.find((space) => space.active);
    const active_tab = active_space?.tabs.find((tab) => tab.active);
    // The Spaces sidebar lists local workspaces first, then remote machines by name.
    const machines = [...new Set(all_spaces.map((space) => space.machine).filter(Boolean))].sort();
    const ordered_spaces = [null, ...machines].flatMap((machine) =>
        all_spaces.filter((space) => (space.machine ?? null) === machine),
    );
    const sidebar = shared("layout") === "main-lazygit" && layout()?.children?.find(node => node.id === "sidebar");
    if (!by_workspace && sidebar && !sidebar.hidden && (sidebar.size?.px ?? 268) >= 160) {
        navigate_sidebar_panes(ordered_spaces, active_space?.id, active_tab?.id, step);
        return;
    }
    const entries = by_workspace ? ordered_spaces : ordered_spaces.flatMap((space) => space.tabs);
    if (!entries.length) return;

    const active = by_workspace ? active_space : active_tab;
    const current = entries.findIndex((entry) => entry.id === active?.id);
    const next = current < 0
        ? (step > 0 ? 0 : entries.length - 1)
        : (current + step + entries.length) % entries.length;
    if (next !== current) run(by_workspace ? "space.select" : "tab.select", { id: entries[next].id });
}

function navigate_sidebar_panes(workspaces, active_space, active_tab, step) {
    const expanded_workspaces = shared("dotfiles.spaces.expanded-workspaces");
    const folded_by_default = Array.isArray(expanded_workspaces);
    const workspace_choices = new Set(folded_by_default ? expanded_workspaces : shared("dotfiles.spaces.folded-workspaces") ?? []);
    const folded_tabs = new Set(shared("dotfiles.spaces.folded-splits") ?? []);
    const pane_ids = new Map();
    for (const pane of panes()) {
        if (!pane_ids.has(pane.tab)) pane_ids.set(pane.tab, []);
        pane_ids.get(pane.tab).push(pane.pane);
    }
    const entries = workspaces.flatMap(space => workspace_choices.has(space.id) !== folded_by_default ? [{ space: space.id }]
        : space.tabs.flatMap(({ id }) => {
            const children = pane_ids.get(id);
            return children?.length > 1 && !folded_tabs.has(id)
                ? children.map(pane => ({ tab: id, pane }))
                : [{ tab: id }];
        }));
    if (!entries.length) return;

    const active_pane = focused()?.pane;
    const current = entries.findIndex(entry => entry.space ? entry.space === active_space
        : entry.tab === active_tab && (!entry.pane || entry.pane === active_pane));
    if (current >= 0 && entries.length === 1) return;
    const candidates = current >= 0 ? entries : entries.filter(entry => entry.tab && entry.tab === active_tab);
    const next = current >= 0
        ? entries[(current + step + entries.length) % entries.length]
        : (step > 0 ? candidates[0] ?? entries[0] : candidates.at(-1) ?? entries.at(-1));
    if (next.space) run("space.select", { id: next.space });
    else if (next.pane) run("pane.focus", { pane: next.pane });
    else run("tab.select", { id: next.tab });
}

function navigate_agent_group(step) {
    if (shared("layout") === "main-lazygit" &&
        layout()?.children?.some(node => node.id === "sidebar" && !node.hidden)) {
        run(step > 0 ? "sheet-spaces-tabs.agent-group-next" : "sheet-spaces-tabs.agent-group-prev");
        return;
    }

    const list = agents();
    const statuses = new Map(list.map((agent) => [agent.address, agent.status]));
    const children = new Map();
    for (const terminal of terminals()) {
        if (!terminal.parent || terminal.state !== "live") continue;
        if (!children.has(terminal.parent)) children.set(terminal.parent, []);
        children.get(terminal.parent).push(terminal);
    }

    const descendants = (address) => (children.get(address) ?? []).flatMap((child) =>
        [child, ...descendants(child.address)],
    );
    const families = new Map(list.map((agent) => [agent.address, descendants(agent.address)]));
    const nested = new Set([...families.values()].flatMap((family) => family.map((child) => child.address)));
    const priority = { blocked: 4, done: 3, working: 2, idle: 1 };
    const helper_priority = { ...priority, error: priority.blocked, done: priority.idle };
    const grouped_by_space = shared("agents.sort") === "grouped";
    const groups = new Map();
    for (const agent of list) {
        if (!agent.pinned && nested.has(agent.address)) continue;
        // A helper that needs attention can move its parent into a higher-priority group.
        const family = families.get(agent.address);
        const rank = family.reduce((highest, child) => {
            const status = statuses.get(child.address) ?? child.status;
            return Math.max(highest, helper_priority[status] ?? priority.idle);
        }, priority[agent.status] ?? priority.idle);
        const group = agent.pinned ? "pinned" : grouped_by_space ? `space:${agent.space}` : rank;
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(agent);
    }

    const order = [...groups.keys()].filter((group) => group !== "pinned");
    if (!grouped_by_space) order.sort((a, b) => b - a);
    if (groups.has("pinned")) order.unshift("pinned");
    if (!order.length) return;

    const view = focused();
    const address = view?.agent ?? view?.terminal;
    const group_of = (matches) => order.findIndex((group) => groups.get(group).some(matches));
    let current = group_of((agent) => agent.address === address);
    if (current < 0) {
        current = group_of((agent) => families.get(agent.address).some((child) => child.address === address));
    }
    const next = current < 0 ? (step > 0 ? 0 : order.length - 1) : (current + step + order.length) % order.length;
    if (next !== current) run("agent.focus", { terminal: groups.get(order[next])[0].address });
}

function toggle_sidebar() {
    const name = shared("layout");
    if (name === "main-lazygit") {
        run("sheet-workspace-tabs.toggle-sidebar");
        return;
    }

    const sidebar = layout()?.children?.find(node => node.id === "sidebar");
    if (!sidebar) return;
    const id = sidebar.id;
    if (name !== "main" || layoutOptions().sidebar_button === "hide") {
        run("layout.toggle", { id });
        return;
    }

    const width = sidebar.size?.px ?? 268;
    const width_key = JSON.stringify(["sidebar.width", name]);
    if (sidebar.hidden || width < 160) {
        run("layout.resize", { id, px: width >= 160 ? width : shared(width_key) ?? 268 });
        if (sidebar.hidden) run("layout.show", { id });
    } else {
        setShared(width_key, width);
        run("layout.resize", { id, px: window()?.platform === "macos" ? 76 : 44 });
    }
}

function move_focus(direction, from_sidebar) {
    if (from_sidebar) {
        run(`sheet-spaces-tabs.move-${direction}`);
        return;
    }

    const target = focused();
    const use_panels = shared("layout") === "main-lazygit";
    if (use_panels && direction === "left" && target?.terminal && !target.pane) {
        run("sheet-workspace-tabs.return-to-pane");
        return;
    }

    run("pane.go", { direction });
    if (use_panels && direction === "left" &&
        layout()?.children?.some(node => node.id === "sidebar" && !node.hidden)) {
        run("sheet-spaces-tabs.select");
    }
    // The panel receives this after Herdr has tried the neighboring pane.
    if (use_panels && direction === "right" && target?.pane) {
        run(`sheet-workspace-tabs.focus-from/${target.pane}`);
    }
}

export default class TmuxPrefix extends View {
    init(_props, cx) {
        this.navigation = props()?.selection ?? null;
        this.selection_is_group = this.navigation === "tabs";
        this.handle = cx.focus_handle();
        this.handle.focus();
        if (checking()) return;

        if (this.navigation === "tabs") this.show_pane_preview();
        cx.spawn(async () => {
            for (;;) {
                const command = await nextCommand();
                if (command === "exit") {
                    this.exit_navigation();
                    return;
                }
                if (command === "send-prefix") {
                    this.send_prefix();
                    return;
                }
            }
        });
    }

    show_pane_preview() {
        this.preview_owner = props().overlay;
        setShared("dotfiles.pane-navigation-preview", this.preview_owner);
    }

    async close() {
        if (this.preview_owner && shared("dotfiles.pane-navigation-preview") === this.preview_owner) {
            setShared("dotfiles.pane-navigation-preview", null);
        }
    }

    exit_navigation() {
        const { overlay, selection } = props();
        const pane = selection && focused()?.pane;
        if (pane) run("pane.focus", { pane });
        closeOverlay(overlay);
    }

    send_prefix() {
        const terminal = focused()?.terminal;
        this.exit_navigation();
        if (terminal) run("terminal.send_key", { terminal, keys: "ctrl-space" });
    }

    open_kitty() {
        const target = focused();
        closeOverlay(props().overlay);
        if (!target?.cwd || spaces().find((space) => space.id === target.space)?.machine) {
            notify({ title: "Focus a local terminal to open Kitty", level: "warning" });
            return;
        }

        exec("kitty", ["--detach", "tmux"], { cwd: target.cwd })
            .then((result) => {
                if (result.code !== 0) {
                    notify({ title: "Could not open Kitty", body: result.stderr.trim(), level: "error" });
                }
            })
            .catch((error) => notify({ title: "Could not open Kitty", body: String(error), level: "error" }));
    }

    open_worktree() {
        const target = focused();
        const all_spaces = spaces();
        const space = all_spaces.find((item) => item.id === target?.space) ?? all_spaces.find((item) => item.active);
        closeOverlay(props().overlay);
        if (!space) {
            notify({ title: "Select a Git workspace to create a worktree", level: "warning" });
            return;
        }

        openOverlay({
            mod: "worktree",
            kind: "dialog",
            width: 460,
            height: 280,
            props: { space: space.id, folder: target?.space === space.id ? target.cwd : space.folder, action: "new" },
        });
    }

    async open_lazygit() {
        if (this.launching_lazygit) return;
        const overlay = props().overlay;
        const target = focused();
        const space = spaces().find((item) => item.id === target?.space);
        const folder = target?.cwd || space?.folder;
        if (!folder) {
            closeOverlay(overlay);
            notify({ title: "Focus a terminal or workspace to open LazyGit", level: "warning" });
            return;
        }

        this.launching_lazygit = true;
        const label = "dotfiles.lazygit-popout";
        const key = JSON.stringify([space?.id, folder]);
        try {
            let address = terminals().find((terminal) =>
                terminal.state === "live" && terminal.labels?.[label] === key)?.address;
            if (!address) {
                const machine = space?.machine ? ["--on", space.machine] : [];
                const result = await hc(["run", "--json", "--bg", "--rm", "--no-parent",
                    "--cwd", folder, "--label", `${label}=${key}`, ...machine, "--", "lazygit"]);
                if (result.code !== 0) throw new Error(result.stderr.trim() || "LazyGit could not start");
                address = JSON.parse(result.stdout).address;
                if (!address) throw new Error("Herdr did not return a terminal address");
            }
            // Closing the prefix tears down the mod, so keep it alive until hc returns.
            closeOverlay(overlay);
            openOverlay({
                kind: "dialog",
                width: 0.95,
                height: 0.95,
                layout: {
                    type: "column",
                    children: [
                        { type: "block", size: { px: 32 }, content: { mod: "peek", props: { terminal: address } } },
                        { type: "block", content: { terminal: address } },
                    ],
                },
            });
        } catch (error) {
            closeOverlay(overlay);
            notify({ title: "Could not open LazyGit", body: String(error), level: "error" });
        }
    }

    on_key(event, cx) {
        cx.stop_propagation();
        const { key, key_char, modifiers } = event;
        if (key === "space" && modifiers.control && !modifiers.shift && !modifiers.alt && !modifiers.platform) {
            this.send_prefix();
            return;
        }
        if (modifiers.control || modifiers.alt || modifiers.platform) {
            this.exit_navigation();
            return;
        }

        const input = key_char || (modifiers.shift && key.length === 1 ? key.toUpperCase() : key);
        if (this.navigation) {
            if (key === "escape" || key === "enter") {
                this.exit_navigation();
                return;
            }
            if (input === "b") {
                toggle_sidebar();
                return;
            }
            if (input === "f") {
                if (shared("layout") === "main-lazygit") {
                    const target = this.navigation === "agents"
                        ? (this.selection_is_group ? "agent-group" : "agent")
                        : (this.selection_is_group ? "workspace" : "tab");
                    run(`sheet-spaces-tabs.fold-${target}`);
                }
                return;
            }
            const step = navigation_bindings.get(input);
            if (step) {
                const jump = input === "h" || input === "l";
                this.selection_is_group = jump;
                if (this.navigation === "agents") {
                    if (jump) navigate_agent_group(step);
                    else run(step < 0 ? "agent.prev" : "agent.next");
                } else {
                    navigate_sidebar(step, jump);
                }
            }
            return;
        }
        if ((input === "a" || input === "w") && !modifiers.shift) {
            this.navigation = input === "a" ? "agents" : "tabs";
            this.selection_is_group = this.navigation === "tabs";
            if (this.navigation === "tabs") this.show_pane_preview();
            cx.notify();
            return;
        }
        if (input === "q" && !modifiers.shift) {
            this.open_kitty();
            return;
        }
        if (modifiers.shift && key.toLowerCase() === "g") {
            this.open_lazygit();
            return;
        }
        if (modifiers.shift && key.toLowerCase() === "n") {
            this.open_worktree();
            return;
        }
        closeOverlay(props().overlay);
        if (input === "b") {
            toggle_sidebar();
            return;
        }
        if ((input === "g" || input === "e") && !modifiers.shift && shared("layout") === "main-lazygit") {
            const space = focused()?.space;
            if (space) setShared("dotfiles.sidebar.toggle", { space, panel: input === "g" ? "changes" : "files" });
            return;
        }
        if (/^[1-9]$/.test(input)) {
            run("tab.select", { index: Number(input) });
            return;
        }
        const binding = bindings.get(input);
        if (binding?.[0] === "pane.go") move_focus(binding[1].direction, props().fromSidebar);
        else if (binding) run(...binding);
    }

    render() {
        const colors = theme();
        const panel = div().id("tmux-prefix").track_focus(this.handle)
            .on_key_down((event, cx) => this.on_key(event, cx))
            .size_full().p(12).bg(colors.popover).text_color(colors.foreground).text_size(13);

        if (this.navigation === "agents") {
            return panel
                .child(div().font_semibold().child("Agent navigation"))
                .child(div().child("k / j  Previous / next agent"))
                .child(div().child("h / l  Previous / next agent group"))
                .child(div().child("b  Toggle sidebar     f  Fold / unfold selection"))
                .child(div().text_color(colors.muted).child("Esc / Enter  Exit"));
        }

        if (this.navigation === "tabs") {
            const active_space = spaces().find((space) => space.active);
            const tab = active_space?.tabs.find((tab) => tab.active);
            const label = tab ? `${active_space.name} · ${tab.named ? tab.name : `Tab ${tab.index}`}` : "No tab selected";
            return panel
                .child(div().font_semibold().child("Tab navigation"))
                .child(div().truncate().child(label))
                .child(div().child("k / j  Previous / next tab or pane"))
                .child(div().child("h / l  Previous / next workspace"))
                .child(div().child("b  Toggle sidebar     f  Fold / unfold selection"))
                .child(div().text_color(colors.muted).child("Esc / Enter  Exit"));
        }

        return panel
            .child(div().font_semibold().child("Ctrl+Space"))
            .child(div().child('h j k l  Move focus     - / %  Split right     "  Split down'))
            .child(div().child("w  Tabs     a  Agents     c  New tab     1–9  Select tab"))
            .child(div().child("g  LazyGit panel     Shift+G  LazyGit popout"))
            .child(div().child("e  nvim     q  Open Kitty + tmux"))
            .child(div().child("b  Toggle sidebar     Shift+N  New worktree"))
            .child(div().text_color(colors.muted).child("Esc  Cancel     Ctrl+Space  Send to terminal"));
    }
}
