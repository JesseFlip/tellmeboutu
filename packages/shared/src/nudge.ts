/**
 * A message from one player to one friend they have placed. It says a guess
 * exists and never what it is, so callers cannot pass a value.
 * Milestone 3 supplies `link`; until then the friend answers in person.
 */
export function buildNudge({ to, topic, link }: { to: string; topic: string; link?: string }) {
  return [
    `${to}, I put you on the line 👀`,
    `today: ${topic}`,
    link ?? 'Find me and answer on my phone to see where.',
  ].join('\n')
}
