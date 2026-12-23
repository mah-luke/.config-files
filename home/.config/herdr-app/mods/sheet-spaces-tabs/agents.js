// Based on Herdr App 0.1.21's sheet-side agents.js (Apache-2.0; see ../LICENSE).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, hc, notify, openOverlay, run, shared, setAgentOrder, window, layoutOptions } from "herdr";
import { harnessIcon, statusNames, formatAgentTitle } from "./harness.js";
import { colorFill } from "./spaces.js";

const rank = { blocked: 4, done: 3, working: 2, idle: 1 };
const urgency = status => rank[status] ?? 0;
const resolvedLabel = "dotfiles.resolved";
// Keep the existing key so previously archived resolutions remain visible.
const historyKey = "agents.resolvedHistory";
export const groupedBySpace = () => shared("agents.sort") === "grouped";
const standalone = group => group.members.length === 1 && !group.archived.length;

// Keep the same title rules as the shipped Agents list.
const clean = s => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

function labelsFor(list, livePanes, liveSpaces, dirs) {
  const leads = new Map();
  for (const pane of livePanes) {
    if (!pane.terminal) continue;
    const lead = leads.get(pane.tab);
    if (!lead || (!lead.program?.agent && (pane.program?.agent || (!lead.focused && pane.focused)))) leads.set(pane.tab, pane);
  }
  const tabs = new Map(liveSpaces.flatMap(s => s.tabs).map(tab => [tab.id, tab]));
  const counts = new Map();
  for (const a of list) counts.set(a.tab, (counts.get(a.tab) ?? 0) + 1);
  const labels = new Map();
  for (const a of list) {
    const tab = tabs.get(a.tab);
    const many = counts.get(a.tab) > 1;
    const lead = many ? a : leads.get(a.tab);
    const program = lead?.program?.name;
    const live = formatAgentTitle(clean(lead?.title), lead, lead?.cwd ?? dirs.get(lead?.terminal ?? lead?.address));
    const path = /^[~/]|^[A-Za-z]:\\/.test((lead?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
    const telling = live && live !== (lead?.terminal ?? lead?.address) && live !== program && !path && !live.includes("@") && live.toLowerCase() !== lead?.program?.key;
    const fallback = tab?.named ? tab.name : a.program?.name || "Agent";
    const label = tab ? ((tab.name === program || !tab.named || many) && telling ? live : fallback)
      : formatAgentTitle(a.title ?? "", a, dirs.get(a.address)) || fallback;
    labels.set(a.address, label);
  }
  return labels;
}

const directoryLine = (t, cwd, color) => div().min_w(0).truncate().text_size(11).text_color(cwd ? color : t.dim)
  .child(cwd || "Directory unavailable");
const machineOf = address => address.includes("/") ? address.split("/")[0] : null;

function age(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

function mark(t, status, compact = false) {
  if (status === "blocked") return h_flex().h(18).px(compact ? 4 : 6).flex_none().items_center().justify_center().rounded(5)
    .bg(t.blocked + "26").text_color(t.blocked).text_size(10.5).font_semibold().child(compact ? "!" : "Needs you");
  const slot = h_flex().w(14).flex_none().items_center().justify_center();
  if (status === "working") return slot.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
  const dot = div().size(7).rounded_full();
  if (status === "idle") return slot.child(dot.border(1.5).border_color(t.idle ?? t.dim));
  return status === "done" ? slot.child(dot.bg(t.done)) : slot;
}

// Agent address -> helpers folded (true) or shown (false), as the person last chose. Read fresh
// each time: several copies of this mod share the store, and none may write over another's click.
function helperChoices() {
  try {
    const value = JSON.parse(localStorage.getItem("helpers.folded") ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
const saveHelperChoices = choices => localStorage.setItem("helpers.folded", JSON.stringify(choices));

function resolvedSessions(all) {
  let resolved = new Set();
  try {
    // Keep resolutions saved before the sidebar used terminal labels.
    const addresses = JSON.parse(localStorage.getItem("agents.resolved") ?? "[]");
    if (Array.isArray(addresses)) resolved = new Set(addresses);
  } catch {}
  for (const terminal of all) {
    const value = terminal.labels?.[resolvedLabel];
    if (value === "1") resolved.add(terminal.address);
    if (value === "0") resolved.delete(terminal.address);
  }
  return resolved;
}

function loadHistory() {
  try {
    const entries = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    return new Map(entries.map(entry => [entry.address, entry]));
  } catch { return new Map(); }
}

function reviewWorktreeRemoval(spaceId) {
  const space = spaces().find(s => s.id === spaceId);
  if (!space?.folder) return;
  openOverlay({ mod: "worktree", kind: "dialog", width: 440, height: 260,
    props: { action: "remove", space: space.id, folder: space.folder, machine: space.machine } });
}

export class AgentList {
  constructor(cx, persist) {
    this.persist = persist;
    this.expandedGroups = new Set();
    this.foldedSections = new Set();
    this.pendingPins = new Map();
    this.writingPins = new Set();
    this.writingResolutions = new Set();
    this.restoringPins = new Set();
    this.history = loadHistory();
    this.finishedNonAgents = new Set();
    try { this.changed = JSON.parse(localStorage.getItem("agents.changed") ?? "{}"); }
    catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};

    if (persist) cx.timer.every(30000, cx => { if (window()?.visible) cx.notify(); });
  }

  restorePins(all) {
    const stored = localStorage.getItem("agents.pendingPins");
    if (!stored) return;
    let pins;
    try { pins = JSON.parse(stored); } catch { return; }
    if (!Array.isArray(pins) || !pins.length) return;

    const live = new Map(all.filter(terminal => terminal.state === "live").map(terminal => [terminal.address, terminal]));
    // The core's label is the confirmation, even if the write was sent earlier.
    const pending = pins.filter(address => {
      if (typeof address !== "string" || !address) return false;
      const terminal = live.get(address);
      if (!terminal || terminal.labels?.["herdr.pinned"]) {
        this.restoringPins.delete(address);
        return !terminal;
      }
      if (!this.restoringPins.has(address)) {
        this.restoringPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length !== pins.length) localStorage.setItem("agents.pendingPins", JSON.stringify(pending));
  }

  togglePin(agent, cx) {
    const request = this.pendingPins.get(agent.address);
    this.writePin(agent.address, !(request?.visible ? request.pinned : agent.pinned), cx);
  }

  writePin(address, pinned, cx) {
    const request = { pinned, accepted: false, visible: true };
    this.pendingPins.set(address, request);
    this.hovered = null;
    cx.notify();
    // The feedback can expire while an older request still holds up this one.
    cx.timer.after(4000, cx => {
      if (this.pendingPins.get(address) !== request) return;
      request.visible = false;
      if (request.accepted) this.pendingPins.delete(address);
      cx.notify();
    });

    // Use the same core label as terminal.pin, with a result we can check.
    // Serialize clicks on one row so a slow pin cannot overwrite a newer unpin.
    if (this.writingPins.has(address)) return;
    this.writingPins.add(address);
    cx.spawn(async cx => {
      try {
        for (let next = this.pendingPins.get(address); next; next = this.pendingPins.get(address)) {
          let accepted = false;
          try {
            const result = await hc(["label", address, `herdr.pinned=${next.pinned ? "1" : ""}`]);
            accepted = result.code === 0;
          } catch {}
          if (this.pendingPins.get(address) !== next) continue;
          if (accepted && next.visible) next.accepted = true;
          else this.pendingPins.delete(address);
          cx.notify();
          break;
        }
      } finally {
        this.writingPins.delete(address);
      }
    });
  }

  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const status = a.status === "done" ? "idle" : a.status;
      const previous = this.changed[a.address];
      const before = previous?.s ?? previous?.status;
      if (previous && before === status) continue;
      this.changed[a.address] = { s: status, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const addresses = new Set(list.map(a => a.address));
    for (const [address, entry] of Object.entries(this.changed)) {
      if (!addresses.has(address) && now - entry.at > 30 * 86400000) {
        delete this.changed[address];
      }
    }
    // A fold outlives its agent only as long as the agent's age record does.
    if (this.persist) {
      const choices = helperChoices();
      const stale = Object.keys(choices).filter(a => !addresses.has(a) && !(a in this.changed));
      if (stale.length) { for (const a of stale) delete choices[a]; saveHelperChoices(choices); }
    }
    if (this.persist) localStorage.setItem("agents.changed", JSON.stringify(this.changed));
  }

  groupForSelection(address) {
    const groups = this.groups ?? [];
    return groups.find(group => group.members.some(({ agent }) => agent.address === address))
      ?? groups.find(group => group.members.some(({ agent }) =>
        this.helpers.get(agent.address).some(k => k.terminal.address === address)));
  }

  toggle(set, id, cx) {
    if (set.has(id)) set.delete(id);
    else set.add(id);
    cx.notify();
  }

  toggleHelpers(address, cx) {
    const choices = helperChoices();
    const folded = choices[address] ?? layoutOptions().helpers === "folded";
    saveHelperChoices({ ...choices, [address]: !folded });
    cx.notify();
  }

  foldSelection(preferGroup, cx) {
    const view = focused();
    const address = view?.agent ?? view?.terminal;
    const group = this.groupForSelection(address);
    if (!group) return;
    const helpers = this.helpers.get(address);
    const isGroupMember = group.members.some(({ agent }) => agent.address === address);
    const single = standalone(group);
    if (!preferGroup && isGroupMember && (single || this.expandedGroups.has(group.id)) && helpers?.length) {
      if (!helpers.some(k => k.status === "blocked")) this.toggleHelpers(address, cx);
    } else if (!single) {
      this.toggle(this.expandedGroups, group.id, cx);
    }
  }

  navigate(step, byGroup) {
    const groups = this.groups ?? [];
    // Group folds hide rows but leave the agents in navigation order.
    const entries = byGroup ? groups.map(group => group.members)
      : groups.flatMap(group => group.members.map(member => [member]));
    if (!entries.length) return;

    const view = focused();
    const address = view?.agent ?? view?.terminal;
    let current = entries.findIndex(entry => entry.some(({ agent }) => agent.address === address));
    if (current < 0) {
      current = entries.findIndex(entry => entry.some(({ agent }) =>
        this.helpers.get(agent.address)?.some(k => k.terminal.address === address)));
    }
    const next = current < 0 ? (step > 0 ? 0 : entries.length - 1) : (current + step + entries.length) % entries.length;
    if (next !== current) run("agent.focus", { terminal: entries[next][0].agent.address });
  }

  toggleResolved(address, resolved, cx, archived = false) {
    if (this.writingResolutions.has(address)) return;
    this.writingResolutions.add(address);
    cx.spawn(async cx => {
      try {
        const result = await hc(["label", address, `${resolvedLabel}=${resolved ? "0" : "1"}`]);
        // Herdr may have already pruned the terminal; its local archive can still be resolved.
        if (result.code !== 0 && !(archived && result.code === 3)) {
          throw new Error(result.stderr.trim() || "Herdr could not update the terminal label.");
        }
        const previous = this.history.get(address);
        if (previous) {
          this.history.set(address, { ...previous, resolved: !resolved });
          this.saveHistory();
        }
        if (!resolved) this.foldedSections.delete("resolved");
        this.hovered = null;
      } catch (error) {
        notify({ title: "Could not update session resolution", body: String(error), level: "error" });
      } finally {
        this.writingResolutions.delete(address);
        cx.notify();
      }
    });
  }

  saveHistory() {
    if (this.persist) localStorage.setItem(historyKey, JSON.stringify([...this.history.values()]));
  }

  rememberAgents(list, resolved, titles, dirs, workspaces, now) {
    let changed = false;
    for (const { address, program, space, space_name } of list) {
      const previous = this.history.get(address);
      const entry = { address, title: titles.get(address), cwd: dirs.get(address) || previous?.cwd, space,
        spaceName: workspaces.get(space)?.name || space_name || (previous?.space === space ? previous?.spaceName : undefined),
        program, at: previous?.at ?? now, resolved: resolved.has(address), closed: false };
      if (JSON.stringify(entry) === JSON.stringify(previous)) continue;
      this.history.set(address, entry);
      changed = true;
    }
    if (changed) this.saveHistory();
  }

  recoverHistory(all, cx) {
    if (!this.persist || !cx || this.recoveringHistory) return;
    const key = JSON.stringify([Math.floor(Date.now() / 30000),
      all.filter(t => t.state === "live").map(t => t.address).sort()]);
    if (key === this.historyTerminals) return;
    this.historyTerminals = key;
    this.recoveringHistory = true;
    cx.spawn(async cx => {
      let changed = false;
      try {
        const result = await hc(["ls", "--all", "--json"]);
        if (result.code !== 0) return;
        const finished = JSON.parse(result.stdout).terminals.filter(t => t.state === "finished");
        for (const { address, cwd } of finished) {
          if (this.history.get(address)?.closed || this.finishedNonAgents.has(address)) continue;
          const result = await hc(["get", address, "--json"]);
          if (result.code !== 0) continue;
          const detail = JSON.parse(result.stdout);
          if (detail.state !== "finished") continue;
          const previous = this.history.get(address);
          const app = detail.status?.app;
          const value = detail.labels?.[resolvedLabel];
          if (!previous && !app && value !== "1") {
            this.finishedNonAgents.add(address);
            continue;
          }
          const program = previous?.program ?? { key: app?.toLowerCase(), name: app || "Agent" };
          const title = previous?.title || formatAgentTitle(clean(detail.title), { app, program }, detail.cwd ?? cwd)
            || detail.name || program.name;
          const resolved = value === "1" || (value !== "0" && previous != null && previous.resolved !== false);
          this.history.set(address, { address, title, cwd: cwd || previous?.cwd, space: previous?.space,
            spaceName: previous?.spaceName, program, at: detail.finished_ms ?? Date.now(), resolved, closed: true });
          changed = true;
        }
      } catch {} finally {
        this.recoveringHistory = false;
        if (changed) this.saveHistory();
        cx.notify();
      }
    });
  }

  historyRow(t, { address, title, cwd, program, at, resolved }) {
    const local = new Date(at);
    const date = Number.isFinite(at) && Number.isFinite(local.getTime())
      ? [String(local.getFullYear()).padStart(4, "0"), String(local.getMonth() + 1).padStart(2, "0"),
        String(local.getDate()).padStart(2, "0")].join("-")
      : null;
    const label = program?.key === "pi" ? formatAgentTitle(title ?? "", { program }, cwd) || program.name : title;
    return h_flex().id(`archived-agent-${address}`).h(26).px(8).gap(7).rounded(7).flex_none().items_center()
      .hover(s => s.bg(t.hover))
      .tooltip([label, cwd, program?.name, "Archived", date].filter(Boolean).join(" · "))
      .child(harnessIcon(program, resolved === false ? t.dim : t.done))
      .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(label))
      .child(div().flex_none().text_size(10).text_color(t.dim).child("Archived"))
      .when(resolved === false, row => row.child(div().id(`resolve-archived-${address}`).p(2).rounded(4).flex_none()
        .text_color(t.dim).cursor_pointer().hover(s => s.bg(t.selected).text_color(t.foreground))
        .tooltip("Mark session resolved").accessibility_label("Mark session resolved")
        .on_click((_e, cx) => this.toggleResolved(address, false, cx, true))
        .child(svg("mods/workspace-chrome/check.svg").size(13))));
  }

  row(t, { agent: a, resolved }, label, cwd, workspaceFolder, members, now, folded, forced, workspaceInk) {
    const toggle = (_e, cx) => {
      cx.stop_propagation();
      this.toggleHelpers(a.address, cx);
    };
    const duration = age(now - this.changed[a.address].at);
    const machine = machineOf(a.address);
    const pic = harnessIcon(a.program, t[a.status] ?? t.unknown);
    const helperStatus = members.reduce((top, kid) => urgency(kid.status) > urgency(top) ? kid.status : top, null);
    const action = (id, icon, tooltip, click) => div().id(`${id}-${a.address}`).p(2).rounded(4).flex_none()
      .text_color(t.dim).cursor_pointer().hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tooltip).accessibility_label(tooltip).on_click((_e, cx) => {
        cx.stop_propagation();
        click(cx);
      }).child(svg(`mods/workspace-chrome/${icon}.svg`).size(13));
    const actions = () => h_flex().gap(3).flex_none().items_center()
      .child(action("resolve", resolved ? "circle-check" : "check", resolved ? "Reopen session" : "Mark session resolved",
        cx => this.toggleResolved(a.address, resolved, cx)))
      .when(!resolved, buttons => buttons.child(action("pin", a.pinned ? "pin-off" : "pin",
        a.pinned ? "Unpin" : "Pin to the top", cx => this.togglePin(a, cx))))
      .when(resolved && Boolean(workspaceFolder), buttons => buttons.child(action("cleanup", "git-branch", "Remove workspace worktree...",
        () => reviewWorktreeRemoval(a.space))));
    const session = h_flex().min_w(0).gap(7).items_center()
      .child(div().id(`agent-icon-${a.address}`).flex_none().child(pic)
        .when(members.length > 0 && !forced, icon => icon.on_click(toggle)))
      .child(div().flex_1().min_w(0).truncate().text_color(a.focused ? workspaceInk : a.status === "idle" ? t.muted : t.foreground).child(label))
      .when(a.pinned && !resolved && this.hovered !== a.address, el => el.child(
        svg("mods/workspace-chrome/pin.svg").size(12).flex_none().text_color(t.dim)))
      .when(members.length > 0, el => el.child(h_flex().id(`helper-fold-${a.address}`).gap(2).flex_none().items_center()
        .text_size(11.5).text_color(folded ? t[helperStatus] ?? t.dim : t.dim)
        .when(!forced, btn => btn.h(18).px(3).rounded(4).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(toggle).tooltip(folded ? "Show helpers" : "Hide helpers"))
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11))
        .when(folded, btn => btn.child(String(members.length)))))
      .when(this.hovered === a.address, el => el.child(actions()))
      .when(this.hovered !== a.address, el => el.child(div().flex_none().text_size(11.5).text_color(t.dim).child(duration)));
    return v_flex().id(`agent-${a.address}`).h(26).px(8).rounded(7).flex_none().justify_center()
      .when(a.focused, el => el.bg(t.selected))
      .when(!a.focused, el => el.hover(s => s.bg(t.hover))).cursor_pointer()
      .tooltip([...new Set([a.space_name, cwd, label, machine, a.program?.name, statusNames[a.status]].filter(Boolean))].join(" · "))
      .on_hover((over, cx) => {
        if (over) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .child(session);
  }

  subRow(t, parent, { terminal: k, status, lines }, cwd, color, showPath, shown, listed, workspaceInk) {
    const pic = harnessIcon(k.program, t[status] ?? t.unknown);
    const title = k.name || k.template || k.program?.name || k.address;
    return h_flex().id(`helper-${parent}-${k.address}`).h(showPath ? 40 : 26).pl(28).pr(8).rounded(7).flex_none().items_center()
      .when(k.address === shown, el => el.bg(t.selected))
      .when(k.address !== shown, el => el.hover(s => s.bg(t.hover))).cursor_pointer()
      .tooltip([cwd, title, k.program?.name, statusNames[status]].filter(Boolean).join(" · "))
      .on_click(() => run(listed.has(k.address) ? "pane.focus" : "terminal.peek", { terminal: k.address }))
      .children(lines.map(line => div().self_start().mt(-4).w(9).h(showPath ? 29 : 20).mr(4).flex_none()
        .when(Boolean(line), el => el.border_l(1.5).border_color(t.input))
        .when(line === "└" || line === "├", el => el.border_b(1.5).rounded_bl(6))))
      .child(v_flex().flex_1().min_w(0).gap(2).when(showPath, el => el.child(directoryLine(t, cwd, color)))
        .child(h_flex().min_w(0).gap(7).items_center()
          .child(div().flex_none().child(pic))
          .child(div().flex_1().min_w(0).truncate().text_color(k.address === shown ? workspaceInk : t.muted).child(title))));
  }

  rows(t, rail, cx) {
    const all = terminals();
    this.recoverHistory(all, cx);
    if (this.persist) this.restorePins(all);
    const list = agents().map(agent => {
      const request = this.pendingPins.get(agent.address);
      if (!request?.visible) return agent;
      if (request.accepted && agent.pinned === request.pinned) {
        this.pendingPins.delete(agent.address);
        return agent;
      }
      return { ...agent, pinned: request.pinned };
    });
    const listed = new Map(list.map(a => [a.address, a.status]));
    const resolvedAddresses = resolvedSessions(all);
    const families = new Map();
    for (const k of all) {
      if (!k.parent || k.state !== "live") continue;
      if (!families.has(k.parent)) families.set(k.parent, []);
      families.get(k.parent).push(k);
    }
    const tree = (parent, resolved, lead = []) => {
      // A helper with its own agent row belongs in its own resolution section.
      const members = (families.get(parent) ?? [])
        .filter(k => !listed.has(k.address) || resolvedAddresses.has(k.address) === resolved);
      return members.flatMap((k, i) => {
        const last = i === members.length - 1;
        const status = listed.get(k.address) ?? (k.status === "error" ? "blocked" : k.status === "done" ? "idle" : k.status);
        return [{ terminal: k, status, lines: [...lead, last ? "└" : "├"] }, ...tree(k.address, resolved, [...lead, last ? "" : "│"])];
      });
    };
    const helpers = new Map(list.map(a => [a.address, tree(a.address, resolvedAddresses.has(a.address))]));
    const nested = new Set([...helpers.values()].flatMap(ks => ks.map(k => k.terminal.address)));
    const now = Date.now();
    this.track(list, now);
    const liveSpaces = spaces();
    const workspaces = new Map(liveSpaces.map(space => [space.id, space]));
    const workspaceColors = shared("space.colors");
    const workspaceInk = space => colorFill(t, workspaceColors?.[space]);
    const pathColor = space => workspaces.has(space) ? workspaceInk(space) : t.dim;
    const agentSpaces = new Map(list.map(a => [a.address, a.space]));
    const livePanes = panes();
    const paneDirs = new Map(livePanes.map(p => [p.pane, p.cwd]));
    const dirs = new Map(all.map(k => [k.address, k.cwd]));
    for (const a of list) {
      const cwd = paneDirs.get(a.pane);
      if (cwd) dirs.set(a.address, cwd);
    }
    const titles = labelsFor(list, livePanes, liveSpaces, dirs);
    this.rememberAgents(list, resolvedAddresses, titles, dirs, workspaces, now);
    const archived = rail ? [] : [...this.history.values()]
      .filter(entry => !listed.has(entry.address) && (entry.closed || entry.resolved !== false))
      .sort((a, b) => b.at - a.at);
    const top = list.filter(a => rail || a.pinned || resolvedAddresses.has(a.address) || !nested.has(a.address)).map(a => {
      const state = helpers.get(a.address).reduce((top, { status }) => {
        const next = status === "done" ? "idle" : status;
        return urgency(next) > urgency(top) ? next : top;
      }, a.status);
      return { agent: a, state, resolved: resolvedAddresses.has(a.address) };
    });
    const byPriority = !groupedBySpace();
    const pinned = item => item.agent.pinned && !item.resolved;
    top.sort((a, b) => Number(a.resolved) - Number(b.resolved) || Number(pinned(b)) - Number(pinned(a))
      || (byPriority ? urgency(b.state) - urgency(a.state)
        || this.changed[b.agent.address].at - this.changed[a.agent.address].at
        || b.agent.seq - a.agent.seq : 0));
    const activeGroups = new Map(), unresolvedGroups = new Map(), resolvedGroups = new Map();
    const groupFor = (address, space, spaceName, groups) => {
      const workspace = workspaces.get(space);
      const machine = workspace ? workspace.machine : machineOf(address);
      const section = groups === activeGroups ? "active" : groups === resolvedGroups ? "resolved" : "unresolved";
      const id = JSON.stringify([section, machine, space ?? null]);
      if (!groups.has(id)) groups.set(id, { id, machine, space, workspace, spaceName, members: [], archived: [] });
      const group = groups.get(id);
      group.spaceName ||= spaceName;
      return group;
    };
    for (const item of top) {
      const { address, space, space_name } = item.agent;
      groupFor(address, space, space_name, item.resolved ? resolvedGroups : activeGroups).members.push(item);
    }
    for (const entry of archived) {
      groupFor(entry.address, entry.space, entry.spaceName, entry.resolved === false ? unresolvedGroups : resolvedGroups).archived.push(entry);
    }
    const groups = [...activeGroups.values(), ...resolvedGroups.values()];
    this.groups = groups.filter(group => group.members.length);
    this.helpers = helpers;

    const ordered = groups.flatMap(group => group.members);
    setAgentOrder(ordered.map(({ agent }) => agent.address));
    // A fixed cell centered in the rail: the rail is wider where window buttons sit above it.
    if (rail) return ordered.map(({ agent: a }) => h_flex().flex_none().justify_center().child(h_flex().id(`agent-${a.address}`).w(36).h(26).px(1).gap(3)
      .rounded(6).flex_none().items_center().when(a.focused, el => el.bg(t.selected))
      .when(!a.focused, el => el.hover(s => s.bg(t.hover)))
      .tooltip([...new Set([a.space_name, dirs.get(a.address), titles.get(a.address), a.program?.name, statusNames[a.status]].filter(Boolean))].join(" · "))
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .justify_center().child(harnessIcon(a.program, t[a.status] ?? t.unknown))));

    const focus = focused();
    const shown = focus?.agent ?? focus?.terminal;
    const selectedGroup = shown ? this.groupForSelection(shown) : null;
    const helperInk = workspaceInk(focus?.space);
    const choices = helperChoices();
    const renderMember = (item, workspace) => {
      const { agent: a } = item;
      const kids = helpers.get(a.address);
      const forced = kids.some(k => k.status === "blocked");
      // Until the person chooses, the layout's option decides; a helper that needs you always shows.
      const folded = (choices[a.address] ?? layoutOptions().helpers === "folded") && !forced;
      const cwd = dirs.get(a.address);
      return [this.row(t, item, titles.get(a.address), cwd, workspace?.folder, kids, now, folded, forced, workspaceInk(a.space)),
        ...(folded ? [] : kids.map(k => {
          const address = k.terminal.address;
          const dir = dirs.get(address);
          const showPath = Boolean(dir) && (dir !== cwd || machineOf(address) !== machineOf(a.address));
          return this.subRow(t, a.address, k, dir, pathColor(agentSpaces.get(address) ?? a.space), showPath, shown, listed, helperInk);
        }))];
    };
    const renderGroup = group => {
      const { id, machine, space, workspace, spaceName, members, archived } = group;
      if (standalone(group)) return renderMember(members[0], workspace);
      const open = this.expandedGroups.has(id);
      const selected = !open && selectedGroup?.id === id;
      const name = workspace?.name || spaceName || space || "Workspace unavailable";
      const state = members.reduce((highest, item) =>
        !item.resolved && urgency(item.state) > urgency(highest) ? item.state : highest, null);
      const header = h_flex().id(`agent-section-${id}`).mt(4).h(26).px(8).gap(7).flex_none().items_center().text_size(11.5)
        .child(div().flex_1().min_w(0).truncate().font_medium().text_color(pathColor(space)).child(name))
        .when(Boolean(machine), el => el.child(div().flex_none().text_size(10).text_color(t.dim).child(machine)))
        .when(Boolean(state), el => el.child(mark(t, state, true)))
        .child(div().flex_none().text_color(t.dim).child(String(members.length + archived.length)))
        .rounded(7).cursor_pointer()
        .when(selected, el => el.bg(t.selected))
        .when(!selected, el => el.hover(s => s.bg(t.hover)))
        .tooltip([...new Set([name, machine, workspace?.folder].filter(Boolean))].join(" · "))
        .on_click((_e, cx) => this.toggle(this.expandedGroups, id, cx))
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(13).flex_none().text_color(t.dim));
      if (!open) return [header];
      return [header, v_flex().flex_none().min_w(0).pl(16)
        .children(members.flatMap(item => renderMember(item, workspace)))
        .children(archived.map(entry => this.historyRow(t, entry)))];
    };
    const renderSection = (id, title, color, groups) => {
      if (!groups.size) return [];
      const open = !this.foldedSections.has(id);
      const count = [...groups.values()].reduce((total, group) => total + group.members.length + group.archived.length, 0);
      const selected = !open && groups.has(selectedGroup?.id);
      const header = h_flex().id(`agent-section-${id}`).mt(6).h(26).px(8).gap(7).flex_none().items_center().rounded(7)
        .text_size(11.5).text_color(t.dim).cursor_pointer()
        .on_click((_e, cx) => this.toggle(this.foldedSections, id, cx))
        .when(selected, el => el.bg(t.selected))
        .when(!selected, el => el.hover(s => s.bg(t.hover)))
        .child(div().font_medium().text_color(color).child(title))
        .child(String(count)).child(div().flex_1())
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(13));
      return [header, ...(open ? [...groups.values()].map(group =>
        v_flex().flex_none().min_w(0).pl(8).children(renderGroup(group))) : [])];
    };
    return [...[...activeGroups.values()].flatMap(renderGroup),
      ...renderSection("unresolved", "Unresolved", t.muted, unresolvedGroups),
      ...renderSection("resolved", "Resolved", t.done, resolvedGroups)];
  }
}
