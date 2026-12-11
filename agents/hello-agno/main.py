"""Hello Agno: an Agno agent hosted by Tilde that shows every Tilde primitive once. This file is
what Tilde's registry holds for the agent; `agent.py` is the Agno agent and how it runs.

`tilde deploy` from this folder applies it and runs the code hosted by Tilde.
"""

from tilde_agent import ALL, Blueprint, Routine, connection, define_agent, serve

from agent import MODEL, respond

agent = define_agent(
    key="hello-agno",
    name="Hello Agno",
    description="Says hello, rolls dice, searches the web and runs code. Built with Agno.",
    # Tilde inference: a model ID on Tilde's managed inference, the same one `agent.py` calls.
    model=MODEL,
    # Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
    channels=[{"access": "public"}],
    capabilities={"thread_read": True, "tools_invoke": "all"},
    concurrency="queue",
    # Tilde-hosted tool: every tool of the Parallel Search connection. Tilde runs them; the
    # agent never holds a credential.
    tools=[connection("parallel-search/search").tools(ALL)],
    # Tilde sandbox: gives the agent `exec`, `read_file`, `write_file` and the other sandbox
    # tools. One sandbox per thread, asleep after 5 idle minutes, gone after an hour.
    sandbox=Blueprint(
        name="hello-agno",
        connection=connection("tilde_sandbox/sandbox"),
        template="debian-python",
        reuse="thread",
        sleep_after_seconds=300,
        terminate_after_seconds=3600,
    ),
    # Scheduled routine: weekdays at 08:00 UTC. Created disabled; turn it on in Tilde, or add
    # `enabled=True` here and deploy again.
    routines=[
        Routine(
            name="Morning hello",
            cron="0 8 * * 1-5",
            thread_title="Morning hello",
            prompt="Say good morning and roll one die for the day's lucky number.",
        )
    ],
    # The Agno agent replaces the default loop, so the second argument (that loop) is unused.
    run=lambda ctx, _loop: respond(ctx),
)
handler = serve(agent)
