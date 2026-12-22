# Hyprland Setup

See the [desktop setup guide](desktop.md) for the shell, editor, and Stow
deployment. Use a Hyprland release that supports the
[`hyprland.lua`](../home/.config/hypr/hyprland.lua) configuration and
its `hl` API. The old `hyprland.conf` is kept as a reference.

## Applications

- **Session:** Waybar (status bar), Wofi (launcher), Ghostty (terminal),
  Dolphin (file manager), SwayNotificationCenter (`swaync`), and Firefox.
- **Clipboard and screenshots:** wl-clipboard, Cliphist, Grim, and Slurp.
- **Idle and devices:** hypridle and hyprlock, brightnessctl for display and
  keyboard backlights, `wpctl` (WirePlumber) for volume, and playerctl for
  media keys.
- **Optional:** The [autostart list](../home/.config/hypr/lua/autostart.lua)
  also runs `syncthingtray --wait` and an `amixer` command for a specific
  ALSA card. The [keybinds](../home/.config/hypr/lua/keybinds.lua) also
  reference Evolution, Vesktop, Obsidian, and wlsunset. Adjust or remove
  commands for tools and devices you don't use. A hyprpaper config is
  shipped in the current [wallpaper-block format](https://wiki.hypr.land/hypr-ecosystem/user/hyprpaper/),
  but Lua autostart does not launch hyprpaper.

## Monitors and fonts

Check `hyprctl monitors` and edit the device-specific rules in
[`lua/monitors.lua`](../home/.config/hypr/lua/monitors.lua) to match your
outputs, positions, and HDR settings. Unmatched outputs have an automatic
rule using their preferred mode.

Install fontconfig and FiraCode Nerd Font for the configured typefaces and
icons. Use `fc-match "FiraCode Nerd Font"` to check font resolution.

## Clipboard
The session starts Cliphist watchers for text and images via `wl-paste`.
Open history with **Super+V**. Neovim uses `<leader>y` and `<leader>p`
to copy and paste through the system clipboard.

## Logging out

Save your work, then run this command from the Hyprland session to quit the compositor:

```bash
hyprctl dispatch 'hl.dsp.exit()'
```

With the Lua configuration, `hyprctl dispatch` takes a Lua dispatcher expression.

## Locking and idle

Use **Super+M** to test hyprlock manually. The
[`hypridle.conf`](../home/.config/hypr/hypridle.conf) config dims the display,
locks the session, turns the display off, then attempts suspend-then-hibernate
with a fallback to suspend. Review the ThinkPad-specific backlight device
and sleep settings before relying on unattended locking or sleep.

For Hibernation: Make sure to follow [Arch guide](https://wiki.archlinux.org/title/Power_management/Suspend_and_hibernate#Configure_the_initramfs) to setup hibernation in `/etc/mkinitcpio.conf`.

On NVIDIA systems: Also follow [this guide](https://wiki.archlinux.org/title/NVIDIA/Tips_and_tricks) which contains the section "Preserve video memory after suspend".

## Waybar

Waybar is launched at login but [starts hidden](../home/.config/waybar/config.jsonc).
Hold **left Super** to reveal the bar, or use **Super+B** to toggle it.
Waybar shows a sheep icon for Herdr windows in the workspace list. It matches
the desktop app by class and the TUI by the terminal title set in the
[Herdr config](../home/.config/herdr/config.toml).

The `custom/media` module refers to `mediaplayer.py`, which is not tracked;
provide that script or remove the module from the bar layout if unused
(the separate MPRIS module is already configured).

Reload Waybar after changing its config or CSS:

```bash
pkill waybar --signal=SIGUSR2
```
Just `sudo seatd -u $USER -g $USER` and then run `hyprland`
If you need to start a graphical program from ssh set `export WAYLAND_DISPLAY=wayland-1`, and get the instance signature like this `export HYPRLAND_INSTANCE_SIGNATURE=$(cat $XDG_RUNTIME_DIR/hypr/$(ls -t $XDG_RUNTIME_DIR/hypr/ | head -n 1)/hyprland.log | grep "Instance Signature" | cut -d' ' -f 4 | head -n1)`
And you'll be able to start any app as if you were inside hyprland itself.
