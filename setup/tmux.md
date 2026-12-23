# TMUX setup

## Herdr desktop

Use [tmux.conf](../home/.config/tmux/tmux.conf) as the reference when changing
the [Herdr desktop config](../home/.config/herdr-app). The desktop app reads
`~/.config/herdr-app`, and the [Herdr TUI config](../home/.config/herdr/config.toml)
is read by the TUI.

### One Herdr window per project directory

Run `herdr-here` from a project directory to open or raise its own Herdr App
window. On first use it copies your desktop config (including keys, themes and
mods) into a profile under `~/.config/herdr-here/` and uses **Herdr with lazygit**.
Profiles are keyed by the resolved directory. They keep their own settings and
view state; changes to the main config do not automatically update existing
profiles. Spaces, tabs and terminals still belong to the same `hc` backend.

Each launch expands the local spaces whose **saved workspace folder** matches
`pwd -P`, selects one, and folds the rest. Running `cd` inside a pane does not
change the saved folder. From a subdirectory the launcher uses the closest
matching parent, without crossing a Git checkout or worktree boundary. If there
is no match, it folds all spaces without creating one.

To start a space rooted in the current directory, run `herdr-here --create`.
This passes the physical directory to Herdr when it creates the space, and
reuses an existing space if its saved folder already matches exactly. You can
still unfold any space manually; the next launch reapplies the directory folds.

On Hyprland, move the focused Herdr window to a desktop workspace with
**Super+Shift+number** and switch desktops with **Super+number**. The launcher
is installed by the `home` Stow package; `herdr-app` still opens the main window.

### Desktop keybindings

The Herdr desktop leader is **Ctrl+Space**.

| After Ctrl+Space | Desktop action |
|---|---|
| `h`, `j`, `k`, `l` | Move focus left, down, up, or right, including into the sidebars |
| `w` | Navigate Spaces in sidebar order. Use `k` or `j` for the previous or next workspace, and `h` or `l` for the previous or next tab or pane. At a workspace boundary, `h` moves to the last entry of the previous workspace and `l` moves to the first entry of the next workspace. Press `Esc` or `Enter` to exit. |
| `a` | Navigate Agents in sidebar order. Use `k` or `j` for the previous or next group, and `h` or `l` for the previous or next agent, even in folded groups. At a group boundary, `h` moves to the last agent of the previous group and `l` moves to the first agent of the next group. Press `Esc` or `Enter` to exit. |
| `-` or `%` | Split right in the current directory |
| `"` | Split down in the current directory |
| `c` | Open a tab in the current directory |
| `b` | Fold or unfold the left sidebar |
| `Shift+N` | Open the New worktree dialog for the current Git repository |
| `1`–`9`, `n`, `p` | Select a numbered tab, the next tab, or the previous tab |
| `f`, `z` | Open the tab picker or toggle pane zoom |
| `g` | Toggle the LazyGit panel and focus it when opening |
| `Shift+G` | Open LazyGit in a popout from the focused terminal's directory |
| `e` | Toggle the nvim panel and focus it when opening |
| `q` | Open Kitty running tmux in the focused local terminal's directory |
| `Ctrl+Space`, `Esc` | Send a literal Ctrl+Space or cancel the prefix |

New worktrees are created under `~/repos/worktrees/<repo>/<branch>/`.

In either navigation mode, press `b` to fold or reopen the left sidebar.
In **Herdr with lazygit**, press `f` to fold or unfold the current selection:
in Spaces, `j` or `k` selects the workspace for folding, and `h` or `l`
selects the current split tab when its pane rows are available (otherwise
`f` toggles the workspace). In Agents, `j` or `k` selects the agent group
for folding, and `h` or `l` selects the agent's helpers when available
(otherwise `f` toggles the group, if there is one). Helpers that need you
stay shown when their agent row is visible. Outside navigation mode,
`Ctrl+Space`, then `f`, still opens the tab picker.

Herdr reloads its config files live, so there is no reload shortcut. The GUI
uses its own terminal selection and scrollback, and pane focus uses the
prefix bindings even when Neovim is running inside a pane.

The LazyGit popout uses 95% of the window's width and height. It works in
any layout and falls back to the workspace directory when no terminal
directory is available. Press `q` to quit LazyGit, or close the popout
and reopen it later to resume the session.

In **Herdr with lazygit**, the right panel starts hidden. Open nvim or
LazyGit with its tab-bar button or the corresponding shortcut above. The
selected panel stays open when you switch workspaces and follows the active
workspace. Use the same button or shortcut again to hide it.
New nvim panel sessions start in Neogit for Git worktrees; press `q` in Neogit
to return to the file browser. Outside Git worktrees, nvim starts in the file browser.
Press Ctrl+Space then `l` from the right edge to enter the open panel.
Ctrl+Space then `h` returns to the
previous pane. From the left edge, Ctrl+Space then `h` enters selection mode
for the Spaces or Agents list that receives focus, using the same keys as
`w` or `a` above. Press `Enter` or `Esc` to return to the selected pane.
On narrower windows the open right panel shrinks to leave room for the panes.

The main layout already places tabs at the top. It uses Base16 Default Dark
from `settings.json` unless a theme has been selected for that layout. On
an existing installation, select **base16-default-dark** in Herdr's theme
picker if the layout remembers a different theme.

In the **Herdr with lazygit** layout, the top tab bar and its overflow menu
use the same tab styling as the **Spaces** sidebar. The top bar stays
horizontal and shows only the current workspace's tabs. The sidebar shows
individual split panes.

The expanded **Spaces** sidebar shows each workspace's tabs underneath it.
Workspace titles use their assigned colors instead of separate color badges.
Workspaces start folded. Click the chevron beside a workspace to show or
hide its tabs and panes. Herdr remembers the choice, but `h` and `l` still
visit tabs and panes in a folded workspace without unfolding it.
Click a tab to switch to it.
Split tab headers show a pane count and a status-colored icon for each pane,
without session or command names. Explicit tab names still appear.
Click a pane icon or row to focus it. Split tabs are unfolded by default;
click a chevron to fold or unfold the detailed rows. Herdr remembers manual
folds when you switch tabs or restart the app. Keyboard navigation visits
each pane in an unfolded split and treats a folded split as one tab.
The focused terminal pane has a full outline in its workspace color. Its
label uses that color in **Spaces** and, when listed, in **Agents**. The
active tab label uses the same color in **Spaces**, the top bar, and its
overflow menu. Selection backgrounds stay neutral. During `Ctrl+Space`,
then `w` navigation, the selected pane's header bar and title also use its
workspace color.
Tabs running Zsh or tools with their own icons use the icon in place of the
default name when they have only one pane. Neovim shows the active buffer
name beside its icon. Commands without a dedicated icon, such as `sleep`,
use the Zsh icon alongside their name. Custom tab names take precedence over
buffer names in the tab row.
In the top bar, unnamed split tabs show the focused pane's label and icon
when active.
Harness icons show agent status in both sidebars and the top tab bar,
independently of the workspace color used for labels.
Both sidebars and the top tab bar (including its overflow menu) show only
the Pi session name, or the directory name if the session is unnamed.
In the expanded **Agents** list, agents in the same Herdr workspace share one
heading, even if their working directories or statuses differ. Different
workspaces stay separate even if they use the same directory.
Agent workspace groups start folded. A workspace with just one agent row
shows that row directly, without a group heading. Click a heading to
unfold or fold the group; its rows are indented beneath it. If the focused
agent is in a folded group, the heading is highlighted instead of the
agent row. Pinning
an agent moves its workspace group to the top. Hover over an agent for its
full path, harness, and status.
Click its checkmark to move the session to the **Resolved** section at the
bottom. That section also groups live and archived sessions by workspace.
Finishing a turn does not resolve the session. Click the checkmark again to
reopen it. For a resolved session, the branch button opens Herdr's **Remove
worktree** dialog for its workspace. Confirm only once you've verified the
changes are merged: removal closes the whole workspace and deletes the
worktree, but keeps the branch.

When explicitly asked to finish its session, an agent running inside Herdr can
mark itself resolved with:

```sh
hc label "${HC_TERMINAL_ID:?not running in a Herdr terminal}" dotfiles.resolved=1
```

Use `dotfiles.resolved=0` to reopen it. Neither command closes the session or
removes its worktree.

Once a terminal closes, its session appears under **Unresolved** if it wasn't
marked resolved, or stays under **Resolved** if it was. Click the checkmark
on a closed unresolved session to move it to **Resolved**. The sidebar saves
the session name, workspace, and working directory locally; it does not save
terminal output or reopen the session. Older sessions without a saved workspace
appear under **Workspace unavailable**.

In this layout, **LazyGit** opens lazygit in the
right sidebar from the live working directory of the active workspace's
first terminal. Workspaces in different directories of the same Git
repository get their own
LazyGit terminals. The command runs on the workspace's machine, where
`lazygit` must be installed. Press `Ctrl+Space`, then `g`, to open or
hide the panel. If you quit lazygit with `q`, select **Open** in the
panel to start it again.

The **nvim** panel opens the same workspace directory with `nvim .`.
With this repository's Neovim config, directory buffers open in Oil.
Both panels give the terminal the full sidebar height while it is running.

Commit the new desktop config before running `./run-stow.sh` so Stow's
adoption of existing `keys.json` and `settings.json` can be reset to the
repository versions.

## Remote hosts

for remote hosts with tmux (e.g. into ~/.profile or ~/.bashrc):

```bash
if [[ $- =~ i ]] && [[ -z "$TMUX" ]] && [[ -n "$SSH_TTY" ]]; then
  tmux attach-session -t ssh_tmux || tmux new-session -s ssh_tmux && logout
fi
```
