import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, exec, hc, home, layout, panes, props, run, setShared, shared, spaces, terminals, theme } from "herdr";

const panels = {
    changes: { name: "LazyGit", argv: ["lazygit"], id: "lazygit-terminal", header: "lazygit-header", label: "dotfiles.lazygit" },
    files: { name: "nvim", argv: ["nvim", "."], id: "nvim-terminal", header: "nvim-header", label: "dotfiles.nvim" },
};
const placeholder = { mod: "lazygit-panel", props: { placeholder: true } };

function node(root, id) {
    if (root?.id === id) return root;
    for (const child of root?.children ?? []) {
        const found = node(child, id);
        if (found) return found;
    }
}

function visible(panel, root = layout()) {
    return shared("layout") === "main-lazygit"
        && !node(root, "panel")?.hidden
        && node(root, "panel-body")?.active === panel;
}

function workspace_folder(space) {
    if (!space) return null;
    const tabs = new Set(space.tabs.map((tab) => tab.id));
    const first_terminal = panes().find((pane) => pane.terminal && tabs.has(pane.tab));
    return first_terminal?.cwd || space.folder;
}

async function set_terminal(panel, address) {
    const root = layout();
    const column = node(root, panel);
    const id = panels[panel].id;
    const block = node(column, id);
    if (!column || (block?.content?.terminal ?? null) === address) return;

    const content = address ? { terminal: address } : placeholder;
    if (block) {
        block.content = content;
    } else {
        // Herdr drops a layout block when the terminal it displays exits.
        column.children.push({ id, type: "block", content });
    }
    // The full layout exceeds the nesting limit for objects passed through run().
    const app = `${home()}/.local/bin/herdr-app`;
    const result = await exec(app, ["do", "layout.set", JSON.stringify({ layout: root })]);
    if (result.code !== 0) throw new Error(result.stderr.trim() || "Could not update the panel");
}

export default class SidebarTerminal extends View {
    init() {
        this.request = null;
        this.panel = props()?.panel ?? "changes";
    }

    launch(space, folder, key, cx, focus = false) {
        const panel = this.panel;
        const { name, argv, id, label } = panels[panel];
        this.request = key;
        this.busy = true;
        this.message = `Opening ${name}…`;
        cx.spawn(async (cx) => {
            const current = () => visible(panel) && spaces().some((item) =>
                item.active && item.id === space.id && workspace_folder(item) === folder);
            try {
                const attached = node(layout(), id)?.content?.terminal;
                const existing = terminals().find((terminal) =>
                    terminal.state === "live" && terminal.labels?.[label] === key);
                if (attached && attached !== existing?.address) {
                    await set_terminal(panel, null);
                }
                if (!current()) return;

                let command = argv;
                if (panel === "changes" || !existing) {
                    const git = await exec("git", ["rev-parse", "--is-inside-work-tree"], {
                        cwd: folder, on: space.machine,
                    });
                    if (!current()) return;
                    const in_worktree = git.code === 0 && git.stdout.trim() === "true";
                    if (panel === "changes" && !in_worktree) {
                        await set_terminal(panel, null);
                        this.message = "No Git repository in this workspace";
                        return;
                    }
                    if (panel === "files" && in_worktree) command = [...argv, "+Neogit"];
                }

                let address = existing?.address;
                if (!address) {
                    const machine = space.machine ? ["--on", space.machine] : [];
                    const result = await hc(["run", "--json", "--bg", "--rm", "--no-parent",
                        "--cwd", folder, "--label", `${label}=${key}`, ...machine, "--", ...command]);
                    if (result.code !== 0) throw new Error(result.stderr.trim() || `${name} could not start`);
                    address = JSON.parse(result.stdout).address;
                    if (!address) throw new Error("Herdr did not return a terminal address");
                }
                if (!current()) return;
                await set_terminal(panel, address);
                if (focus && current()) run("pane.focus", { terminal: address });
                this.message = "";
            } catch (error) {
                this.message = error.message || String(error);
            } finally {
                this.busy = false;
                if (!current()) this.request = null;
                cx.notify();
            }
        });
    }

    render(cx) {
        if (props()?.placeholder) return div().size_full();

        const panel = this.panel;
        const { id, header, label } = panels[panel];
        const colors = theme();
        const space = spaces().find((item) => item.active);
        const folder = workspace_folder(space);
        const key = folder ? JSON.stringify([space.id, folder]) : null;
        const root = layout();
        const address = node(root, id)?.content?.terminal;
        const live = terminals().some((terminal) =>
            terminal.address === address && terminal.state === "live" && terminal.labels?.[label] === key);
        const panelVisible = !checking() && visible(panel, root);
        if (panelVisible) {
            const headerBlock = node(root, header);
            const px = live ? 0 : 32;
            if (headerBlock && headerBlock.size?.px !== px) run("layout.resize", { id: header, px });
        }
        if (panelVisible && !this.busy) {
            const request = shared("dotfiles.sidebar.open");
            const focus = Boolean(space && request?.space === space.id && request.panel === panel);
            if (focus) setShared("dotfiles.sidebar.open", null);

            if (focus && key === this.request && live) {
                run("pane.focus", { terminal: address });
            } else if (key && (focus || key !== this.request)) {
                this.launch(space, folder, key, cx, focus);
            } else if (!key && this.request !== null) {
                this.request = null;
                this.message = "";
                cx.spawn(async (cx) => {
                    try {
                        await set_terminal(panel, null);
                    } catch (error) {
                        this.message = error.message || String(error);
                        cx.notify();
                    }
                });
            }
        }

        if (live) return div();

        return h_flex().size_full().px(9).gap(8).items_center().text_size(12)
            .bg(colors.chrome).text_color(colors.foreground)
            .child(div().flex_1().truncate().text_color(colors.muted)
                .child(this.message || (key ? "" : "Open a workspace")))
            .when(Boolean(key && !this.busy), (element) => element.child(
                div().id(`open-${panel}`).px(6).py(2).rounded(4).cursor_pointer()
                    .hover((style) => style.bg(colors.hover))
                    .on_click((_event, cx) => this.launch(space, folder, key, cx))
                    .child("Open")));
    }
}
