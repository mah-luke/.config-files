# Nvim configuration & setup

## Editor dependencies

- Neovim 0.12 or newer, Git, curl, tar, unzip, a C compiler, make, and
  `tree-sitter-cli` 0.26.1 or newer for plugins and parsers.
- Node.js and Yarn for the Markdown preview build and Node-based language tools.

Open a file to load the Mason config and start installing missing tools. In
`:Mason`, wait for the tools you need, then reopen the file to attach its LSP.
Open a source file and use `:LspCopilotSignIn` to authenticate Copilot if you use
Sidekick or inline suggestions.

## Updating

1. Run `:Lazy update` and restart Neovim. If you are upgrading from the old
   Tree-sitter config, run `:Lazy clean` to remove the archived Playground
   plugin; use `:InspectTree` and `:EditQuery` instead. Incremental selection
   uses Neovim's built-in node mappings (`an`, `in`, `]n`, `[n`).
2. Run `:TSUpdate` to match installed parsers to nvim-treesitter.
3. Run `:MasonUpdate` to refresh the package registry, then open `:Mason`
   and press `U` to update installed tools. Once LTeX+ is working, you can
   uninstall the old `ltex-ls` entry in Mason; the same dictionaries still apply.

The maintained Obsidian plugin uses `:Obsidian` subcommands, such as
`:Obsidian quick_switch` and `:Obsidian today`, instead of commands like
`:ObsidianQuickSwitch`.

## Jupyter setup

### System dependencies

- Arch: `imagemagick` for image rendering, `python-pynvim` for the Neovim
  Python provider, `python-cairosvg` for SVG, and `jupyter-console` and
  `python-ipykernel` for the console and Python kernel. Add `jupyter-nbformat`
  to import and export notebook output, or `python-plotly` for Plotly figures.
- AUR: `python-jupytext` for notebook conversion, `python-pnglatex` for LaTeX
  output, and `python-kaleido-bin` plus a compatible Chrome/Chromium
  installation if you need static Plotly exports.

Run `:UpdateRemotePlugins` and restart Neovim after installing the Python
provider if Molten commands aren't registered. To use a virtual environment
for Molten, pass its interpreter with
`nvim --cmd "let g:python3_host_prog = '/path/to/venv/bin/python'"`.

See [reddit](https://www.reddit.com/r/neovim/comments/17ynpg2/how_to_edit_jupyter_notebooks_in_neovim_with_very/).

### Remote connection:
Start kernel on remote:
```shell
jupyter console --kernel <kernel-name> --ip <ip> -f ~/remote.json
```

then copy file to client:
```shell
scp 1.2.3.4:~/remote.json ./remote.json
```

And run inside neovim:
```
:MoltenInit remote.json
```
TODO: currently this approach does not work for dic lab, maybe go the jupyterhub route or forward all ports mentioned in the json?
    There seems to exist the jupyter console --ssh=<ssh-name>  possibility, did not work for dic

### Rust REPL:
Install [evcxr_jupyter](https://github.com/evcxr/evcxr/tree/main/evcxr_jupyter) from AUR and install its kernel with:

```sh
evcxr_jupyter --install
```

Start the rust kernel using `:MoltenInit rust`.
