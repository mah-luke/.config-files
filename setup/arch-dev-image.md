# Arch dotfiles test image

Build and run from the repository root with Docker:

```sh
docker build --pull --no-cache -t dotfiles-arch .
docker run --rm -it dotfiles-arch
```

The image copies the local `home/` package and stows it into `/home/dev`.
Commands start as `dev` with passwordless sudo. It does not mount your host
home or deploy `etc/` or `usr/`. It starts Bash rather than the desktop's
interactive Zsh setup, which assumes Oh My Zsh and other tools are installed.

Inside the container, run the checks or test Arch package upgrades:

```sh
pacman -Q neovim stylua tree-sitter-cli
readlink -f "$HOME/.config/nvim/init.lua"
stylua --check home/.config/nvim
nvim --headless "+qa"
sudo pacman -Syu
```

First-time Neovim startup needs network access to fetch lazy.nvim, plugins
and their dependencies. These are not preinstalled in the image. Run the
same checks again after a package upgrade or plugin update, inspecting
Neovim's output for errors even if it exits zero. Changes inside the
container are discarded on exit; rebuild to test changes from your checkout.

On the baseline checkout, StyLua reports existing formatting differences,
and a fresh Neovim bootstrap reports missing Tree-sitter APIs in the current
plugin configuration. The image leaves those checks and configs unchanged.
