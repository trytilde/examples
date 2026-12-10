# Hello CrewAI

**`tilde deploy` cannot host this agent today.** CrewAI and its dependencies zip to about 220 MiB, and a Tilde Hosted bundle is at most 45 MiB. The code shows the wiring: read it and copy the part you need. To run it, use a server or container of your own with the dependencies installed.

A small agent built with CrewAI and wired to Tilde with `trytilde-crewai`. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
|---|---|
| Bundled tool | `roll_dice` and `TOOLS` in `tools.py` (lines 13 and 29), given to the agent by `with_tilde_tools` in `agent.py` (line 58) |
| Tilde-hosted tool | `tools` in `main.py` (line 49): every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `agent.py` (lines 53 and 54) |
| Local skill | `skills/greetings/SKILL.md`, read by CrewAI from `LOCAL_SKILLS` in `agent.py` (line 34) |
| Tilde-hosted skill | No code beyond `ctx.skills.directory()` in `agent.py` (line 62). See [Add a Tilde-hosted skill](#add-a-tilde-hosted-skill) |
| Tilde inference | `MODEL` and `tilde.inference("default")` in `agent.py` (lines 17 and 23), `model` in `main.py` (line 44) |
| Tilde sandbox | `workspace` in `main.py` (line 21) |
| Scheduled routine | `morning_hello` in `main.py` (line 32) |
| OpenTelemetry | The `respond` span in `agent.py` (line 43), the `roll_dice` span and `dice.total` in `tools.py` (line 19) |

The run is one CrewAI `Agent` and `kickoff_async` with the conversation's messages. The agent is built for each invocation, because its tools, skills and prompts belong to the invocation. The `LLM` is built once.

## How CrewAI differs

- **Prompts.** A CrewAI agent has a role, a goal and a backstory, and `kickoff_async` takes no instructions per call. Both Tilde prompts are rendered for each run and given as the backstory. The role and goal are two short strings in `agent.py`.
- **Prompt versions.** Rendering through `ctx.prompts` records the version of each Tilde prompt on the run. The adapter's own prompt registration reads `@CrewBase` YAML only, and this example has none.
- **Tool names.** CrewAI shows the model lowercase snake case names, so the reply tool `sendMessage` is `send_message`.
- **Tool schemas.** CrewAI makes every tool field required, so the model fills in optional ones too.
- **Tool call IDs.** CrewAI does not pass the model's tool call ID to tools. Tilde records each call under an ID it generates.
- **Telemetry.** `main.py` sets `CREWAI_DISABLE_TELEMETRY=true` before CrewAI is imported, which stops CrewAI sending its own anonymous telemetry. CrewAI has no OpenTelemetry option to turn on for Tilde, so the spans are the two this code starts and the ones Tilde records.
- **Memory.** CrewAI `memory` stays off. Tilde supplies the history.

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
tilde chat "Hello CrewAI"
```

Today `tilde deploy` stops at the build: the bundle is about 220 MiB and the limit is 45 MiB. See the first lines of this page.

The routine is created disabled. Turn it on in Tilde, or add `enabled=True` to `morning_hello` in `main.py` and deploy again.

## Add a Tilde-hosted skill

A skill group assigned to the agent in Tilde reaches it on its next invocation. The code does not change.

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-crewai <source-id>
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-crewai --since 1h
tilde logs search hello-crewai --since 1h
```

Each trace holds the `respond` span and a `roll_dice` span with `dice.total` for each roll.

## Change

- What it says: `prompts/instructions.md` and `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `agent.py`
- Its own tools: `tools.py`
- The step limit: `MAX_ITERATIONS` in `agent.py`
