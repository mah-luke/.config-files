# Pi with Devin under sandbox-runtime

This setup runs Pi and its tools inside sandbox-runtime (SRT) on Linux.
The Stow package provides Pi's settings at `~/.pi/agent/settings.json` and
the SRT profile at `~/.config/srt/pi.json`. Install Pi, Node.js/npm and
`sandbox-runtime` (with Bubblewrap). This setup was verified with Pi 1.10.0,
Node.js 26 and sandbox-runtime 0.0.83.

## Prompt status colors

The stowed `~/.pi/agent/extensions/prompt-status.ts` extension colors the
lines above and below the interactive prompt using the status Pi reports to
Herdr: gray for idle, yellow for working, coral for blocked or failed, and
blue for a completion that happened out of focus. Blue turns gray when the
Pi pane gets keyboard focus; merely seeing it in a split does not count. A
completion in an already focused Pi pane stays gray. This relies on the
terminal forwarding focus reports and does not change the status reported to
Herdr. Pi keeps its normal theme for the prompt text. Run `/reload` after
deploying the extension to pick it up in an open Pi session.

## Install and patch the provider

If `@buyong/pi-devin` 0.1.19, 0.1.20 or 0.1.21 is already installed, skip the
install command.
Run the patch on the host, from the dotfiles checkout:

```bash
pi install npm:@buyong/pi-devin@0.1.20
node setup/patch-pi-devin-proxy.mjs
```

SRT sets `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY`, but these `pi-devin`
releases create custom HTTP and HTTPS agents that ignore them. The patch adds
`proxyEnv: process.env` to both agents. `NODE_USE_ENV_PROXY=1` alone does
not fix these custom agents. The profile already allows `server.codeium.com`,
`api.devin.ai` and `app.devin.ai`; no direct network access is needed.

The patch changes only the installed npm bundle under `~/.pi/agent/npm`;
it also respects `PI_CODING_AGENT_DIR` if set. It is safe to rerun after a
reinstall and refuses to edit other versions or an unexpected bundle. After upgrading, check whether the new release supports proxies
and run the smoke test before changing the patch. Restart Pi if it was
running when you applied the patch.

## Sign in and run

For first-time login, start Pi on the host and use `/login` to sign in
with Devin. Let the model list refresh before running in print mode.
Pi stores the login locally in `~/.pi/agent/auth.json`; don't commit it.

From the project directory you want Pi to access, run:

```bash
sandbox-runtime --settings "$HOME/.config/srt/pi.json" -- pi
```

Pi still defaults to the configured OpenAI Codex model if no model is
specified. Run from the project rather than the dotfiles checkout:
the SRT profile makes the current directory writable. The profile also
allows Pi's agent directory, so it does not isolate Pi's credentials from
its tools.

For the diploma workspace, use the dedicated profile:

```bash
cd ~/Documents/projects/diploma
srt --settings "$HOME/.config/srt/diploma.json" -- pi
```

This profile allows writes to the workspace and to the linked checkout at
`~/Programming/uni/diploma`. The workspace link `repos/diploma` points directly
there: the intermediate host alias `~/repos` is hidden inside SRT. For another
linked checkout, point the link at its canonical path and add that exact target
under `allowRead` and, if edits are needed, `allowWrite` in the profile.

For a live smoke test without tools or a saved session (uses Devin quota):

```bash
sandbox-runtime --settings "$HOME/.config/srt/pi.json" -- \
    pi --no-tools --no-mcp --no-session \
    --no-approve --no-context-files --no-skills --no-prompt-templates \
    -p 'Reply with exactly OK.'
```
