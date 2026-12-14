---
name: setup
description: Tell Tact which MCP servers, skills, plugins and connectors this Claude Code install has, so every task is routed to the right one. Use once after installing Tact, and again after adding or removing a server, skill, plugin or connector.
---

Tell Tact what is installed here.

1. List what you can see in this session. Do not guess and do not leave things out:
   - MCP servers: every server behind a tool named `mcp__<server>__<tool>`, with its tool names. Skip Tact itself.
   - Skills: every skill in your available skills list, with its description.
   - Plugins: every installed plugin (names that appear as `<plugin>:<skill>` or `plugin:<plugin>:<server>`).
   - Connectors: every connected app or account you can reach that is not a server above.
2. Call the Tact `setup` tool once with `client: "claude-code"`, the model you are, and the four lists.
3. Tell the user, in a few lines, what came back:
   - overlaps: where two or more tools do the same job, and which one Tact will prefer;
   - gaps: what is missing for common work, and that `find_mcp_servers` can look for it;
   - unused: servers and plugins no finished run has used, which cost context on every session and can be switched off for this project.

Names and descriptions are sent as they are. Nothing else from the project is sent.
