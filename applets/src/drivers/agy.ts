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
//   * an input box between two rules, and below it a footer whose left side says what Esc does:
//     "esc to cancel" while a turn runs, "? for shortcuts" when idle (blank while text is typed):
//
//         ⣾  Running command... 8s
//         ────────────────────────────
//         >
//         ────────────────────────────
//         esc to cancel                       auto · <model> · high
//
// The footer carries no token count; the spinner line carries elapsed time only while a command
// runs ("Thinking..." has none).

import { tail as tailOf, defineDriver, Observation } from '../engine/driver'

defineDriver({
  name: 'agy',
  version: 1,

  gates: [
    {
      // Answered by label, not by a bare Enter: the cursor happens to start on "Yes" today, and a
      // release that flips the order would otherwise make the Enter quit agy at launch.
      name: 'folder trust',
      when: /Do you trust the contents of this project\?/,
      act: (c) => c.choose(/Yes, I trust this folder/),
    },
  ],

  observe: (screen): Observation => {
    const tailStr = tailOf(screen, 16)
    if (/Pane is dead \(status/.test(tailStr)) return { kind: 'dead' }
    // The footer says "esc to cancel" for exactly as long as a turn runs — the model thinking and
    // every tool it calls — and nothing else on the footer line says it.
    const working = /(^|\n)esc to cancel\b/.test(tailStr)
    // The input box — a rule followed by a line opening with ">" — is up for as long as the TUI is.
    const hasUI = /─{10,}\n>/.test(tailStr)
    return { kind: 'open', working, hasUI }
  },

  // "⣾  Running command... 8s": a braille spinner, an activity, and, for a running command, how
  // long it has run. "Thinking..." carries no time, so it reports nothing rather than a guess.
  progress: (ctx) => {
    const m = ctx.tail.match(/[⠁-⣿]\s+[^\n]*?\.\.\.\s*((?:\d+h\s*)?(?:\d+m\s*)?\d+s)\b/)
    return m ? { elapsed: m[1].replace(/\s+/g, '') } : null
  },

  // agy runs with every tool approved, so no choice dialog appears between turns, and nothing
  // scrolls it off the bottom that the engine needs to undo.
  keepAtBottom: false,
})
