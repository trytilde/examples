# Hello Pydantic AI

A small agent built with [Pydantic AI](https://ai.pydantic.dev) and hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so you can copy the part you need.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
| --- | --- |
| Bundled tool | `roll_dice` and `define_tools` in `tools.py`; given to the run as `bundled=TOOLS` in `agent.py` |
| Tilde-hosted tool | `connection("parallel-search/search").tools(ALL)` in `main.py` |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`; rendered with `ctx.prompts` in `agent.py` |
| Local skill | `skills/greetings/SKILL.md`; reaches the model through `tilde_pydantic_ai` in `agent.py` |
| Tilde-hosted skill | No code. See "Add a Tilde-hosted skill" below |
| Tilde inference | `MODEL` and `tilde.inference("default")` in `agent.py`; `model=MODEL` in `main.py` |
| Tilde sandbox | `workspace` in `main.py` |
| Scheduled routine | `morning_hello` in `main.py` |
| OpenTelemetry | The `respond` span and `Instrumentation()` in `agent.py`; `dice.total` in `tools.py` |

## Set up

```sh
tilde tool-connections start --provider parallel-search --type public --name search --team <team>
```

## Run

After `uv sync` in this folder:

```sh
tilde deploy --dry-run
tilde deploy
tilde chat "Hello Pydantic AI"
```

`tilde deploy --dry-run` lists any connection that is missing, with a link that creates it.

## Add a Tilde-hosted skill

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-pydantic-ai <source-id>
```

The agent sees the skill on its next invocation. No deploy is needed.

## See its telemetry

```sh
tilde traces search hello-pydantic-ai --since 1h
tilde logs search hello-pydantic-ai --since 1h
```

Each run has a `respond` span. Pydantic AI's spans for the model requests and tool calls sit under it, and the `roll_dice` span carries `dice.total`.

## Change

- What it says: `prompts/instructions.md`
- What it is told each run: `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `agent.py`
- Its own tools: `tools.py`
- Its connections, sandbox and routine: `main.py`
