// Antigravity CLI (agy), as a declaration.
//
// Everything here is a statement about what agy paints — verified against real 1.5.x screens in
// tmux. The control plane launches agy with its standing instructions already in the conversation
// (the launch sends them in a print-mode turn first and opens the TUI on that conversation), so
// unlike Codex nothing is prepended to the first message.
//
// What agy paints:
//
//   * a folder-trust dialog the first time it opens in a folder, with the cursor on the option to
//     trust it:
//
//         Do you trust the contents of this project?
//         > Yes, I trust this folder
//           No, exit
//
//   * an input box between two rules; below it, while subagents run, one row per subagent and a
//     rule; and last a footer whose left side says what Esc does and whose right side counts the
//     running subagents:
//
//         ⣾  Running command... 8s
//         ────────────────────────────
//         >
//         ────────────────────────────
//           ● Agent(self: Reader) · <model>  Sleep 20 seconds · 5s
//         ────────────────────────────
//         esc to cancel                 auto · <model> · high · 1 subagent(s)
//
// A turn of the agent itself shows both the braille spinner row above the box and "esc to cancel"
// in the footer. Neither alone is a turn: the footer also says "esc to cancel" while the slash-command
// menu is open under the box, and a spinner glyph can sit in ordinary output. Subagents run on after
// the agent's own turn has ended — the footer then reads "? for shortcuts" — so a running subagent
// counts as busy on its own, as Claude Code's subagent rows do.
//
// The footer carries no token count; the spinner row carries elapsed time only for some activities
// ("Running command... 8s", "Compacting conversation… (2s · esc to cancel)"; "Thinking..." has none).
//
// agy draws inline rather than on the alternate screen and asks for no mouse, so a viewer scrolling
// back scrolls tmux's history; the engine's keep-at-bottom keystrokes bring the pane back, because
// the connector leaves copy-mode before anything the driver writes (agy itself ignores PgDn).
//
// Extra variable: subagents — how many subagents are running. Extra command: compact — agy's
// /compact.

import { tail as tailOf, defineDriver, ENTER, host, Observation } from '../engine/driver'

const SPINNER_ROW = /(^|\n)[⠁-⣿]\s/

function observe(screen: string): Observation & { subagents: number } {
  const tailStr = tailOf(screen, 32)
  if (/Pane is dead \(status/.test(tailStr)) return { kind: 'dead', subagents: 0 }
  const lines = tailStr.split('\n')
  const footer = lines[lines.length - 1] ?? ''
  const sub = footer.match(/·\s*(\d+)\s+subagent\(s\)/)
  const subagents = sub ? parseInt(sub[1], 10) : 0
  const ownTurn = /^esc to cancel\b/.test(footer) && SPINNER_ROW.test(tailStr)
  // The input box — a rule followed by a line opening with ">" — is up for as long as the TUI is.
  const hasUI = /─{10,}\n>/.test(tailStr)
  return { kind: 'open', working: ownTurn || subagents > 0, hasUI, subagents }
}

defineDriver({
  name: 'agy',
  version: 2,
  // A dozen subagents put a dozen rows under the input box; the spinner row above it must still be
  // in the tail.
  tailLines: 32,

  gates: [
    {
      // Answered by label, not by a bare Enter: the cursor happens to start on "Yes" today, and a
      // release that flips the order would otherwise make the Enter quit agy at launch.
      name: 'folder trust',
      when: /Do you trust the contents of this project\?/,
      act: (c) => c.choose(/Yes, I trust this folder/),
    },
  ],

  observe,

  vars: { subagents: 0 },

  report: (_ctx, vars, o) => {
    vars.subagents.set(o.kind === 'open' ? ((o as any).subagents ?? 0) : 0)
  },

  // The elapsed time follows the activity's "..." or "…", bare or in parentheses.
  progress: (ctx) => {
    const row = ctx.tail.split('\n').find((l) => /^[⠁-⣿]\s/.test(l))
    const m = row?.match(/(?:\.\.\.|…)\s*\(?((?:\d+h\s*)?(?:\d+m\s*)?\d+s)\b/)
    return m ? { elapsed: m[1].replace(/\s+/g, '') } : null
  },

  commands: {
    // Two writes, not one: the command text and its submit, the same way a person sends it.
    compact: () => {
      host.term.write('/compact')
      host.term.write(ENTER)
      return true
    },
  },
})
