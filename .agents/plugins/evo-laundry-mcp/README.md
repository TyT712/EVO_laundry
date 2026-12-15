# EVO Laundry Workspace MCP Plugin

Workspace-scoped MCP plugin bundled directly inside `.agents/plugins/evo-laundry-mcp/` following the project-isolation policy so global plugins can stay minimal.

## Included MCP Servers

| Server Key | Transport | Purpose |
| :--- | :--- | :--- |
| `evo-laundry-mcp-chrome-devtools` | Stdio (`npx -y chrome-devtools-mcp@latest`) | Live browser inspection, console/network audit, and responsive checks (375px mobile & 1280px POS/Dashboard) |
| `evo-laundry-mcp-context7` | Streamable HTTP (`https://mcp.context7.com/mcp`) | Live version-accurate docs lookup for React 19, Vite, TailwindCSS v4, Express, and `mssql` |

## Notes

- Because Chrome DevTools is bundled locally here, you may disable any global `chrome-devtools-plugin` when working across multiple projects.
- SQL Server (`.\SQLEXPRESS`) operations continue to run natively via `sqlcmd -E -C -f 65001` guided by `.agents/skills/sqlserver-schema-and-tsql/` and `.agents/skills/sqlserver-migrations-and-tuning/`.
