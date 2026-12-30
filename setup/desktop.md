# Desktop setup

This guide assumes an Arch-based Linux system and a regular user account. The
repository contains configuration, not an OS or package installer. Hyprland is
the Wayland session described here; for GNOME, see the [separate setup notes](gnome.md).

## 1. Clone the repo and install the tools

Install Git and GNU Stow, then clone the repository as your regular user:

```sh
git clone https://github.com/mah-luke/.config-files.git "$HOME/.config-files"
cd "$HOME/.config-files"
```

- For the compositor, bar, launcher, notification daemon, and session helpers, see the
  [Hyprland package and configuration notes](hyprland.md).
- Install Zsh, Ghostty, and tmux. The tracked `.zshrc` expects Oh My Zsh at
  `~/.oh-my-zsh`. On a fresh machine, review and run
  [`setup/oh-my-zsh.sh`](oh-my-zsh.sh) with `sh` from the checkout **before**
  stowing: it uses curl and Git, and the upstream installer can write
  `~/.zshrc`. With an existing installation, check that its custom plugins
  include `autoswitch_virtualenv`, `zsh-autosuggestions`, and
  `zsh-syntax-highlighting`; `git` and `z` ship with Oh My Zsh.
- Install fzf, uv (including `uvx`), direnv, and Starship for the commands
  loaded on interactive startup. The fzf bindings and completion files are
  sourced from `/usr/share/fzf/`; the previews use fd, bat, and tree.

## 2. Preview and link the dotfiles

From the repository root, preview the home package as your regular user:

```sh
stow -nv --dir="$PWD" --target="$HOME" home
```

The `home` package maps to `$HOME`, so, for example,
`home/.config/hypr/` becomes `~/.config/hypr/`. Keep the checkout in
place: the deployed files are symbolic links. Review the preview and back up
only conflicting regular (non-symlinked) files outside the checkout before
moving or merging them. Files already linked into this checkout by Stow
don't need a separate backup.
If the Oh My Zsh installer generated a `~/.zshrc`, that file can conflict too.

For a **desktop-only** setup, link just the home package, without adopting
existing files:

```sh
stow -v --dir="$PWD" --target="$HOME" home
```

For a **full system deployment**, review [`run-stow.sh`](../run-stow.sh) first.
It expects the checkout at `~/.config-files`; run it from the repository root
as your regular user. It calls sudo itself for the `etc` and `usr` packages,
which target `/etc` and `/usr` and include SSH server and locale files.
Start with a clean worktree and back up only existing regular (non-symlinked)
files at the target paths. The script uses `stow --adopt` to move those files
into the checkout, then runs `git reset --hard` and `git stash apply`. That
workflow does not preserve the adopted file contents and can reapply an old
stash if no new stash was created. The script does not install applications
or enable services.

## 3. Start the session and check the terminal

Review the [Hyprland notes](hyprland.md) for monitor and hardware settings,
then select the Hyprland session in your login manager or launch it from a TTY
using the [Hyprland startup instructions](https://wiki.hypr.land/Getting-Started/Master-Tutorial/).
Use **Super+A** to open Wofi and **Super+Q** to open Ghostty. Waybar starts
hidden; hold **left Super** or use **Super+B** to reveal it.

Use Zsh as your login shell if you want this shell setup by default. The
tracked [`.zshenv`](../home/.zshenv) links to
[`shell/environment.sh`](../home/.config/shell/environment.sh), which sets
XDG paths, editor defaults, and fzf options. Review personal paths such as
`SEM`, `BAC`, `NOTES`, and `ws`. The
[`.zshrc`](../home/.zshrc) loads aliases, enables vi keybindings, initializes
Starship, and starts tmux when `TERM=xterm-ghostty` and there is no active
tmux session. The [Ghostty config](../home/.config/ghostty/config) sets the
font and colors; it does not launch tmux itself. The
[tmux config](../home/.config/tmux/tmux.conf) expects TPM at
`/usr/share/tmux-plugin-manager/tpm`; use **Ctrl+Space**, then **Shift+I**
to install the configured plugins once TPM is present. See the
[tmux notes](tmux.md) for the separate remote SSH setup.

## 4. Set up the editor and PDF viewer

- **Neovim:** Install Neovim and open `nvim` with network access for the first
  launch. The [config](../home/.config/nvim/) clones lazy.nvim with Git if
  needed and loads its plugin specs. Use `:Lazy` to check plugins and
  `:Mason` to check language tools. For notebooks and the optional Rust REPL,
  follow the [Neovim setup notes](nvim.md).
- **Language tools:** Open a file to trigger Mason's first install, then
  reopen it once the tools you need are installed. For updates, run
  `:MasonUpdate`, then press `U` in `:Mason`. Node.js is needed for Node-based
  tools; use `:LspCopilotSignIn` in a source file to use Copilot or Sidekick.
  Copilot inline suggestions require Neovim 0.12 or later.
- **LTeX+:** Mason installs `ltex-ls-plus` instead of the archived `ltex-ls`.
  Open a Markdown or TeX file and use `:LspInfo` to check whether LTeX+ attached
  before uninstalling the old `ltex-ls` package. LTeX+ uses Austrian German
  for auto-detected German. The `ltex_extra.nvim` config loads `en-US` and
  `de-AT` data from [`~/.config/ltex`](../home/.config/ltex/); this checkout
  supplies an English dictionary and hidden false positives.
- **Zathura:** Install Zathura and the MuPDF PDF backend to match the
  [PDF association](../home/.config/mimeapps.list) for
  `org.pwmt.zathura-pdf-mupdf.desktop`. Open a local PDF with Zathura to
  check the [theme settings](../home/.config/zathura/zathurarc). Use
  `xdg-mime query default application/pdf` to check the desktop association
  separately.

## 5. Enable only the services you need

- **keyd:** Optional system-wide remapping. If you deploy
  [`etc/keyd/default.conf`](../etc/keyd/default.conf), review its keyboard
  layers before running `sudo systemctl enable --now keyd.service`. See the
  [keyd documentation](https://github.com/rvaiya/keyd).
- **SSH agent:** The shell points `SSH_AUTH_SOCK` at
  `$XDG_RUNTIME_DIR/gcr/ssh`, so follow the **SSH client** section of the
  [SSH notes](ssh.md) for the GCR socket, not the separately shipped
  `ssh-agent.service`. See also the [GPG notes](gpg.md).
- **Sync:** Hyprland starts the Syncthing tray, but not the Syncthing
  daemon. After installing and configuring Syncthing, start the
  [user unit](../home/.config/systemd/user/syncthing.service) with
  `systemctl --user enable --now syncthing.service`. For OneDrive, review the
  [setup script](onedrive.sh) and the matching
  [user units](../home/.config/systemd/user/) before running it; both use
  machine-specific account paths.
- **Other tools:** [Podman](podman.md), [Twingate](twingate.md), and
  [university VPN](uni-vpn.sh) and [mail](tu_mail.md) have separate setup
  notes and are not required to start the desktop.

## 6. Keep packages and plugins current

The repo does not pin installed versions. Update on the machine that runs the
dotfiles, then check the affected config against the new version:

- **Arch packages:** Review [Arch news](https://archlinux.org/news/) before a
  full `sudo pacman -Syu`; if you use Paru for AUR packages, use `paru -Syu`
  instead and review the AUR build changes. Verify package names against the
  [Arch package index](https://archlinux.org/packages/) and [AUR](https://aur.archlinux.org/).
- **Zsh:** Run `omz update` to update Oh My Zsh manually. Update the separately
  cloned plugins in [the setup script](oh-my-zsh.sh) with `git pull --ff-only`
  from each clone under `${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}/plugins`.
- **tmux:** Update TPM via the AUR, then use **Ctrl+Space**, **Shift+U**
  and select `all` to update the installed [TPM plugins](https://github.com/tmux-plugins/tpm#key-bindings).
- **Neovim:** Run `:Lazy update`, restart and run `:TSUpdate`. Run `:MasonUpdate`
  and press `U` in `:Mason` to update installed language tools. The Markdown
  preview plugin builds with Node.js and Yarn.
  Use the [Tree-sitter setup guide](nvim.md#tree-sitter) to install missing parsers.

When reviewing the repo, read upstream release notes for the plugins and apps
named in the dotfiles. Change tracked files for compatibility or package names,
not for version bumps already handled by these managers.
