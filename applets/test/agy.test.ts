import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeHost, runDriver } from './fake-host'
import { DOWN, ENTER, PGDN } from '../src/engine/keys'

function loadDriver() {
  const host = makeHost()
  runDriver('agy')
  return host
}

// Frames taken from a real agy 1.5.26 screen in tmux, trimmed in width.

const RULE = '─'.repeat(60)

const TRUST = [
  'Accessing workspace:',
  '',
  '/home/user/work',
  '',
  'Do you trust the contents of this project?',
  '',
  'Antigravity CLI requires permission to read, edit, and execute files here.',
  '',
  '> Yes, I trust this folder',
  '  No, exit',
  '',
  '  ↑/↓ Navigate · enter Confirm',
  '                                          auto · Gemini · high',
].join('\n')

const FRESH = [
  ' ┃ Auto is now the default agent mode',
  ' ┃ Press Shift+Tab to switch agent modes, or change Agent Mode in /config.',
  ' ┃ esc to dismiss',
  RULE,
  '> Auto mode: edits & safe commands auto-approved (shift+tab to cycle)',
  RULE,
  '? for shortcuts                           auto · Gemini · high',
].join('\n')

const RUNNING = [
  '> Run the shell command `sleep 8; echo hello > out.txt`',
  '○ Thought for 5.3s',
  '● Ran (sleep 8; echo hello > out.txt) (ctrl+o to expand)',
  '⣷  Running command... 8s',
  RULE,
  '>',
  RULE,
  'esc to cancel                             auto · Gemini · high',
].join('\n')

const THINKING = [
  '> Line one of a pasted message.',
  '⣾  Thinking...',
  RULE,
  '>',
  RULE,
  'esc to cancel                             auto · Gemini · high',
].join('\n')

const IDLE = [
  '> What word did I ask you to remember? One word.',
  '  PAPAYA',
  RULE,
  '>',
  RULE,
  '? for shortcuts                           auto · Gemini · high',
].join('\n')

// Text pasted into the box and not yet submitted: the footer's left side goes blank.
const TYPED = [
  '  PAPAYA',
  RULE,
  '> Line one of a pasted message.',
  '  Line two.',
  RULE,
  '                                          auto · Gemini · high',
].join('\n')

test('the folder-trust gate is answered by choosing to trust, by label', () => {
  const host = loadDriver()
  host.frame(TRUST)
  host.frame(TRUST)
  assert.ok(host.keys().includes(ENTER))
  assert.ok(!host.keys().includes(DOWN), 'the cursor is already on Yes')
})

test('the folder-trust gate moves to Yes when the cursor starts on No', () => {
  const host = loadDriver()
  const flipped = TRUST.replace('> Yes, I trust this folder\n  No, exit', '  Yes, I trust this folder\n> No, exit')
  host.frame(flipped)
  host.frame(flipped)
  assert.ok(!host.keys().includes(ENTER), 'Enter on "No, exit" quits agy')
})

test('a fresh session with its tip banner is idle, not still starting', () => {
  const host = loadDriver()
  host.frame(FRESH)
  assert.equal(host.vars['status'], 'idle')
})

test('a running command is busy, with its elapsed time', () => {
  const host = loadDriver()
  host.frame(RUNNING)
  assert.equal(host.vars['status'], 'busy')
  assert.equal(host.vars['elapsed'], '8s')
})

test('thinking is busy, and reports no time it does not paint', () => {
  const host = loadDriver()
  host.frame(THINKING)
  assert.equal(host.vars['status'], 'busy')
  assert.equal(host.vars['elapsed'], '')
})

test('a finished turn is idle again', () => {
  const host = loadDriver()
  host.frame(RUNNING)
  host.frame(IDLE)
  assert.equal(host.vars['status'], 'idle')
  assert.equal(host.vars['elapsed'], '')
})

test('text typed into the box is idle, not busy', () => {
  const host = loadDriver()
  host.frame(TYPED)
  assert.equal(host.vars['status'], 'idle')
})

test('"esc to cancel" in the conversation, not the footer, is not a turn', () => {
  const host = loadDriver()
  host.frame(IDLE.replace('  PAPAYA', '  press esc to cancel a turn'))
  assert.equal(host.vars['status'], 'idle')
})

test('a message is pasted as is and submitted', () => {
  const host = loadDriver()
  host.frame(IDLE)
  host.clearKeys()
  host.exposed.say('hello')
  assert.ok(host.keys().includes('hello'))
  assert.ok(!host.keys().includes('__MT_'), 'no operator-prompt placeholder rides along')
  host.frame(IDLE)
  host.frame(IDLE)
  assert.ok(host.keys().endsWith(ENTER))
})

test('a dead pane is dead', () => {
  const host = loadDriver()
  host.frame('Pane is dead (status 1)')
  assert.equal(host.vars['status'], 'dead')
})

test('an empty screen is starting, not idle', () => {
  const host = loadDriver()
  host.frame('')
  assert.equal(host.vars['status'], 'starting')
})

test('the applet announces itself as the agy driver', () => {
  const host = loadDriver()
  const ready = host.calls.find((c) => c.name === 'screenReady')
  assert.ok(ready, 'screenReady must be called at startup')
  assert.equal((ready.args as Record<string, unknown>)['driver'], 'agy')
})

// The slash-command menu, open under the box while a person types "/": the footer says "esc to
// cancel", but no turn is running.
const SLASH_MENU = [
  '  PAPAYA',
  RULE,
  '> /',
  RULE,
  '> /add-dir             Add a directory to the workspace',
  '  /agents              List available custom agents',
  '   ↓ 47 more',
  '  ↑/↓ Navigate · enter Select · tab Complete',
  'esc to cancel                             auto · Gemini · high',
].join('\n')

// The agent has handed work to three subagents and its own turn is over: the footer is back to
// "? for shortcuts", the subagent panel sits under the box.
const SUBAGENTS = [
  '● Spawned 3 subagents (ctrl+o to expand)',
  '  Launched three parallel subagents. Waiting for them to finish and report back.',
  RULE,
  '>',
  RULE,
  '  ● Agent(self: File 3 Reader) · Gemini  Sleep for 20 seconds · 5s',
  '  ● Agent(self: File 2 Reader) · Gemini  Sleep 20 seconds · 5s',
  '  ● Agent(self: File 1 Reader) · Gemini  Generating · 5s',
  RULE,
  '? for shortcuts                           auto · Gemini · high · 3 subagent(s)',
].join('\n')

const COMPACTING = [
  '> /compact',
  '⣽  Compacting conversation… (6s · esc to cancel)',
  RULE,
  '>',
  RULE,
  'esc to cancel                             auto · Gemini · high',
].join('\n')

test('the slash-command menu is not a turn, though the footer says esc to cancel', () => {
  const host = loadDriver()
  host.frame(SLASH_MENU)
  assert.equal(host.vars['status'], 'idle')
})

test('running subagents are busy and counted, after the agent’s own turn has ended', () => {
  const host = loadDriver()
  host.frame(SUBAGENTS)
  assert.equal(host.vars['status'], 'busy')
  assert.equal(host.vars['subagents'], 3)
  host.frame(IDLE)
  assert.equal(host.vars['status'], 'idle')
  assert.equal(host.vars['subagents'], 0)
})

test('compaction is busy, with its elapsed time', () => {
  const host = loadDriver()
  host.frame(COMPACTING)
  assert.equal(host.vars['status'], 'busy')
  assert.equal(host.vars['elapsed'], '6s')
})

test('compact types /compact and submits it', () => {
  const host = loadDriver()
  host.frame(IDLE)
  host.clearKeys()
  assert.equal(host.exposed.compact(), true)
  assert.equal(host.keys(), '/compact' + ENTER)
})

test('a viewer who stops scrolling back is brought back to the live bottom', () => {
  const host = loadDriver()
  host.frame(IDLE)
  host.setWatched('viewerLevel', 'scroll')
  host.frame(IDLE)
  host.clearKeys()
  host.setWatched('viewerLevel', 'passive')
  host.frame(IDLE)
  assert.ok(host.keys().includes(PGDN))
})
