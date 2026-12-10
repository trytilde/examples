"""How Hello CrewAI runs: one CrewAI `Agent` per invocation, on a model client built once.

The agent is built in `respond` because its tools, skills and prompts belong to the invocation.
"""

from datetime import UTC, datetime
from pathlib import Path

from crewai import LLM, Agent
from opentelemetry import trace
from tools import TOOLS

import tilde
from tilde_agent import AgentRunContext
from tilde_crewai import (
    convert_to_crewai_messages,
    inference_interceptor,
    with_tilde_skills,
    with_tilde_tools,
)

MODEL = "openai/gpt-5-mini"
MAX_ITERATIONS = 8

# Tilde inference: no provider key. CrewAI's `LLM` takes no HTTP client, so the adapter's
# interceptor sends each chat completions request through the running invocation's gateway.
# `provider="openai"` keeps the whole model ID; without it CrewAI drops the `openai/` prefix.
INFERENCE = tilde.inference("default")
llm = LLM(
    model=MODEL,
    provider="openai",
    base_url=INFERENCE.base_url,
    api_key=INFERENCE.api_key,
    interceptor=inference_interceptor(INFERENCE),
    max_retries=0,
)

# Local skill: `skills/` ships with the deployment and CrewAI's own skill loader reads it.
LOCAL_SKILLS = Path(__file__).parent / "skills"

tracer = trace.get_tracer("hello-crewai")


async def respond(ctx: AgentRunContext) -> None:
    """One turn. The agent replies with the channel tools; the text it returns stays private."""
    # OpenTelemetry: a span around the run. The block ends it, and records an exception and an
    # error status if the run fails.
    with tracer.start_as_current_span("respond"):
        history = await ctx.message.history()
        messages = await convert_to_crewai_messages(history.items, context=ctx)
        if not messages:
            return

        # Tilde prompts: rendering through `ctx.prompts` records each prompt's version on the
        # run. A CrewAI agent's system prompt is its role, goal and backstory, and `kickoff`
        # takes no instructions per call, so both prompts are the backstory of this
        # invocation's agent.
        instructions = ctx.prompts["instructions"].render()
        today = ctx.prompts["today"].render(date=datetime.now(UTC).date().isoformat())

        # Bundled and Tilde-hosted tools: the channel's reply tools, Parallel Search, the
        # sandbox tools and `roll_dice`, as CrewAI tools.
        tools = await with_tilde_tools(ctx, TOOLS.tools, options=TOOLS.options)

        # Tilde-hosted skill: the local skills plus the skills assigned to the agent in Tilde at
        # the time of this invocation, with no redeploy.
        skills = await with_tilde_skills(ctx, [LOCAL_SKILLS])

        agent = Agent(
            role="Hello CrewAI",
            goal="Answer the latest message.",
            backstory=f"{instructions}\n\n{today}",
            llm=llm,
            tools=tools,
            skills=skills,
            max_iter=MAX_ITERATIONS,
        )
        await agent.kickoff_async(messages)
