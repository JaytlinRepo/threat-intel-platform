/** Pure helpers for agent AI task ids — safe for client and server. */

export function isAgentAiTask(task: string): boolean {
  return task.startsWith("agent.");
}
