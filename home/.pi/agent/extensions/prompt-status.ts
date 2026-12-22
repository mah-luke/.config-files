import { CustomEditor, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { parseColor, StdinBuffer, type ProgramStatus } from "@earendil-works/pi-tui";

const focusIn = "\x1b[I";
const focusOut = "\x1b[O";

// Herdr Desktop's default status colors, also used by our Base16 theme.
const colors = {
    idle: parseColor("#696a6d"),
    working: parseColor("#e5c07b"),
    blocked: parseColor("#f0705f"),
    done: parseColor("#76a8ff"),
};

type Status = keyof typeof colors;

export default function (pi: ExtensionAPI) {
    let cleanup: (() => void) | undefined;

    pi.on("session_start", (_event, ctx) => {
        if (ctx.mode !== "tui") return;

        cleanup?.();
        let status: Status = ctx.isIdle() ? "idle" : "working";
        let color: Status = status;
        let focused: boolean | undefined;
        ctx.ui.setEditorComponent((tui, editorTheme, keybindings) => {
            const terminal = tui.terminal;
            const original = terminal.setProgramStatus;
            const setColor = (next: Status) => {
                if (color === next) return;
                color = next;
                tui.requestRender();
            };
            // Pi's fullscreen renderer consumes focus reports before extension input handlers.
            // Observe a separately parsed copy of stdin so Pi still receives its normal input.
            const input = new StdinBuffer();
            const observeInput = (data: string | Buffer) => input.process(data);
            input.on("data", (data) => {
                if (data === focusIn) {
                    focused = true;
                    if (status === "done") setColor("idle");
                } else if (data === focusOut) {
                    focused = false;
                }
            });
            process.stdin.on("data", observeInput);
            const stopConsumingFocus = ctx.ui.onTerminalInput((data) => {
                if (data === focusIn || data === focusOut) return { consume: true };
            });
            let mode: typeof tui.mode | undefined;
            const enableFocusReports = () => {
                if (mode === tui.mode) return;
                mode = tui.mode;
                if (mode === "regular") terminal.write("\x1b[?1004h");
            };
            enableFocusReports();

            // Forward Pi's status unchanged. Acknowledging completion only affects the border.
            const report = (program: ProgramStatus) => {
                original.call(terminal, program);
                const next = program.state === "error" ? "blocked" : program.state === "clear" ? "idle" : program.state;
                if (status === next) return;
                status = next;
                setColor(next === "done" && focused ? "idle" : next);
            };
            terminal.setProgramStatus = report;
            cleanup = () => {
                if (terminal.setProgramStatus === report) terminal.setProgramStatus = original;
                process.stdin.off("data", observeInput);
                input.destroy();
                stopConsumingFocus();
                if (tui.mode === "regular") terminal.write("\x1b[?1004l");
            };

            return new class extends CustomEditor {
                handleInput(data: string): void {
                    // The terminal may not send an initial focus report when Pi starts.
                    focused ??= true;
                    super.handleInput(data);
                }

                render(width: number): string[] {
                    enableFocusReports();
                    // Pi also sets borderColor for thinking levels and shell mode. Only
                    // override it while drawing this editor, not on the shared theme.
                    const previous = this.borderColor;
                    this.borderColor = (line) => ctx.ui.theme.style(line, { fg: colors[color] });
                    try {
                        return super.render(width);
                    } finally {
                        this.borderColor = previous;
                    }
                }
            }(tui, editorTheme, keybindings);
        });
    });

    pi.on("session_shutdown", () => {
        cleanup?.();
        cleanup = undefined;
    });
}
