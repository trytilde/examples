"""Hello CrewAI: a CrewAI agent wired to Tilde, showing each Tilde primitive once.

This file is what Tilde's registry holds for the agent; `agent.py` is how it runs. The folder is
the agent: `prompts/` holds its prompts and `skills/` its local skills.

Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
link that creates it.
"""

import os

# CrewAI reads this when it is imported; it sends its own anonymous telemetry otherwise.
os.environ.setdefault("CREWAI_DISABLE_TELEMETRY", "true")

from agent import MODEL, respond  # noqa: E402

from tilde_agent import ALL, Blueprint, Routine, connection, define_agent, serve  # noqa: E402

# Tilde sandbox: one Linux machine per conversation. It gives the agent the sandbox tools
# (exec, read_file, write_file and the rest) with no code here.
workspace = Blueprint(
    name="hello-crewai",
    connection=connection("tilde_sandbox/sandbox"),
    template="debian-python",
    reuse="thread",
    sleep_after_seconds=300,
    terminate_after_seconds=3600,
)

# Scheduled routine: cron is UTC, weekdays at 08:00. Created disabled: turn it on in Tilde, or
# add `enabled=True` here to have the deploy turn it on.
morning_hello = Routine(
    name="Morning hello",
    cron="0 8 * * 1-5",
    thread_title="Morning hello",
    prompt="Say good morning and roll one die for the day's lucky number.",
)

agent = define_agent(
    key="hello-crewai",
    name="Hello CrewAI",
    description="Says hello, rolls dice, searches the web and runs code, on CrewAI.",
    # Tilde inference: a model ID and no `inference` connection is Tilde's managed inference.
    model=MODEL,
    # Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
    channels=[{"access": "public"}],
    capabilities={"thread_read": True, "tools_invoke": "all"},
    concurrency="queue",
    # Tilde-hosted tools: every tool of the Parallel Search connection. Tilde runs them, so the
    # agent holds no credential.
    tools=[connection("parallel-search/search").tools(ALL)],
    sandbox=workspace,
    routines=[morning_hello],
    # The CrewAI run in place of the default loop, which is the second argument.
    run=lambda ctx, _loop: respond(ctx),
)
handler = serve(agent)
