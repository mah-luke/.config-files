# Nvim configuration & setup

## Tree-sitter

The `main` branches of `nvim-treesitter` and `nvim-treesitter-textobjects`
require a current Neovim (0.12 or newer for this setup). For parser installs,
use the system `tree-sitter` CLI (0.26.1 or newer), `curl`, `tar`, and a C compiler.

Run this once in Neovim to install the recommended parsers, then reopen any
buffers that were already open:

```vim
:TSInstall bash comment diff git_rebase gitcommit gitignore java json latex lua markdown markdown_inline python query r regex ron rust vim vimdoc yaml
```

Opening a file does not install a parser. `:TSUpdate` updates installed parsers;
use `:TSInstall` to add more. Parsers and generated queries are stored under
`stdpath("data") .. "/treesitter"`, outside the stowed config. LaTeX keeps VimTeX's
highlighting, even when its parser is installed.

Use `:Inspect`, `:InspectTree`, and `:EditQuery` instead of Playground. In Visual
mode, `an` and `in` expand and shrink the syntax selection. In Markdown, Quarto,
and R Markdown, `]b` and `[b` jump between the opening fences of code blocks.

## Obsidian

After `:Lazy update`, use `:Obsidian` subcommands such as
`:Obsidian quick_switch` and `:Obsidian today` instead of legacy commands
like `:ObsidianQuickSwitch`.


## jupyter setup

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
