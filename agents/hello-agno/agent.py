"""The Agno agent, built once at module scope, and `respond`, which runs it for one invocation
with Tilde's tools, skills, prompts and history."""

from datetime import UTC, datetime
from pathlib import Path

import tilde
from agno.agent import Agent
from agno.models.openai import OpenAIChat
from agno.run import RunContext
from agno.skills import LocalSkills
from opentelemetry import trace
from tilde_agent import AgentRunContext
from tilde_agno import TildeSkills, convert_to_agno_messages, tilde_agno

from tools import TOOLS

MODEL = "openai/gpt-5-mini"

# Tilde inference: Agno's OpenAI chat model pointed at Tilde's gateway. No provider key here;
# each request carries the token of the invocation running it.
INFERENCE = tilde.inference("default")


# Tilde prompts: Agno takes instructions on the agent, not per call, so they are a function
# that Agno calls for each run. It returns what `respond` rendered for this run.
def instructions(run_context: RunContext) -> list[str]:
    return run_context.dependencies["instructions"]


responder = Agent(
    model=OpenAIChat(
        id=MODEL,
        base_url=INFERENCE.base_url,
        api_key=INFERENCE.api_key,
        http_client=INFERENCE.async_client(),
    ),
    instructions=instructions,
    # Local skill: `skills/greetings` ships with the deployment. Tilde-hosted skills: groups
    # assigned to the agent in Tilde join through `TildeSkills` on the next invocation.
    skills=TildeSkills([LocalSkills(str(Path(__file__).parent / "skills"))]),
    tool_call_limit=8,
    telemetry=False,
)


async def respond(ctx: AgentRunContext) -> None:
    # OpenTelemetry: one custom span around the run. Leaving the block ends it, and records the
    # exception and an error status if the run failed. Tilde exports it with no setup.
    with trace.get_tracer("hello-agno").start_as_current_span("respond"):
        # Tilde prompts: rendering through `ctx.prompts` records each prompt's version on the run.
        prompts = [
            ctx.prompts["instructions"].render(),
            ctx.prompts["today"].render(date=datetime.now(UTC).strftime("%A %d %B %Y")),
        ]
        history = await ctx.message.history()
        messages = await convert_to_agno_messages(history.items, context=ctx)
        # Bundled tool, Tilde-hosted tools and Tilde sandbox: `tilde_agno` adds `roll_dice`, the
        # Parallel Search and sandbox tools and the channel's reply tools to this run.
        await responder.arun(
            input=messages,
            dependencies={"instructions": prompts},
            **await tilde_agno(ctx, responder, bundled=TOOLS),
        )
