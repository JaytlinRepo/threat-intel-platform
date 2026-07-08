/** Callbacks registered from the Lookup workspace for agent action execution. */

export type LookupAgentExecutor = {
  runLookup: (value: string) => Promise<void>;
  refreshSession: (sessionId: string) => Promise<void>;
  openSession: (sessionId: string) => Promise<void>;
  runCompare: (left: string, right: string) => Promise<void>;
};
