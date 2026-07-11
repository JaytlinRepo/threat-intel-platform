/** Shared MCP (Model Context Protocol) shapes for the remote-server client. */

export interface McpToolDef {
  name: string;
  description?: string;
  /** JSON Schema for the tool's arguments, as advertised by the server. */
  inputSchema?: Record<string, unknown>;
}

export interface McpContentBlock {
  type: string;
  text?: string;
  [key: string]: unknown;
}

export interface McpToolResult {
  content: McpContentBlock[];
  isError?: boolean;
}

export interface McpServerInfo {
  name?: string;
  version?: string;
}

export interface McpConnection {
  serverInfo: McpServerInfo;
  tools: McpToolDef[];
}
