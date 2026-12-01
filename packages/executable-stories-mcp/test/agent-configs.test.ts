/**
 * The repository registers this server for Claude Code, Codex and OpenCode. All three
 * must start the same command, and that command must start the server.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { describe, expect, it } from 'vitest';

const repository = resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../..',
);

const read = (file: string) => readFileSync(join(repository, file), 'utf8');

function claudeCode(): Array<string> {
  const server = JSON.parse(read('.mcp.json')).mcpServers['executable-stories'];

  return [server.command, ...server.args];
}

function codex(): Array<string> {
  const config = read('.codex/config.toml');
  expect(config).toContain('[mcp_servers.executable-stories]');
  const command = /^command = (".*")$/m.exec(config)?.[1];
  const args = /^args = (\[.*\])$/m.exec(config)?.[1];

  return [JSON.parse(command!), ...JSON.parse(args!)];
}

function openCode(): Array<string> {
  const server = JSON.parse(read('opencode.json')).mcp['executable-stories'];
  expect(server.type).toBe('local');

  return server.command;
}

describe('agent configs', () => {
  it('start the same server for Codex and OpenCode as for Claude Code', () => {
    expect(codex()).toEqual(claudeCode());
    expect(openCode()).toEqual(claudeCode());
  });

  // Starts a real server process, which takes seconds while the rest of the monorepo tests.
  it('start a server that lists the tools', { timeout: 30_000 }, async () => {
    const [command, ...args] = claudeCode();
    expect(
      existsSync(join(repository, args[0]!)),
      'Build the package first: pnpm --filter executable-stories-mcp build',
    ).toBe(true);
    const client = new Client({ name: 'agent-configs', version: '0.0.0' });
    await client.connect(
      new StdioClientTransport({
        command: command === 'node' ? process.execPath : command!,
        args,
        cwd: repository,
        stderr: 'ignore',
      }),
    );

    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toContain('run_scenarios');
    } finally {
      await client.close();
    }
  });
});
