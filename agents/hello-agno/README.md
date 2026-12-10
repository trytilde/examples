# Hello Agno

A small agent built with Agno and hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so copy the part you need.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
|---|---|
| Bundled tool | `roll_dice` in `tools.py` (line 10), published as `TOOLS` (line 23) and given to the run as `bundled` in `agent.py` (line 63) |
| Tilde-hosted tool | `tools` in `main.py` (line 21): every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `agent.py` (line 53) and handed to Agno by `instructions` (line 27) |
| Local skill | `skills/greetings/SKILL.md`, loaded by `TildeSkills` in `agent.py` (line 41) |
| Tilde-hosted skill | No code. See [Add a Tilde-hosted skill](#add-a-tilde-hosted-skill) |
| Tilde inference | `MODEL` and `tilde.inference("default")` in `agent.py` (lines 18 and 22), `model` in `main.py` (line 16) |
| Tilde sandbox | `sandbox` in `main.py` (line 24) |
| Scheduled routine | `routines` in `main.py` (line 35) |
| OpenTelemetry | The `respond` span in `agent.py` (line 50), the `roll_dice` span and `dice.total` in `tools.py` (lines 13 and 17) |

The run is a plain Agno `Agent.arun` call. `tilde_agno` from `trytilde-agno` adds Tilde's tools and skills to it.

## Set up

Create the search connection once:

```sh
tilde tool-connections start --provider parallel-search --type public --name search --team <team>
```

## Run

After `uv sync` in this folder:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
tilde chat "Hello Agno"
```

The routine is created disabled. Turn it on in Tilde, or add `enabled=True` to the routine in `main.py` and deploy again.

## Add a Tilde-hosted skill

A skill group assigned to the agent in Tilde reaches it on its next invocation. The code does not change.

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-agno <source-id>
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-agno --since 1h
tilde logs search hello-agno --since 1h
```

Each trace holds the `respond` span, Tilde's spans for model and tool calls, and a `roll_dice` span with `dice.total`.

## Change

- What it says: `prompts/instructions.md` and `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `agent.py`
- Its own tools: `tools.py`
- The tool call limit: `tool_call_limit` in `agent.py`
