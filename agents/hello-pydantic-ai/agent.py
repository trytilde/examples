"""The Pydantic AI side: the model and the agent at module scope, and `respond`, which runs one
invocation. The adapter (`tilde_pydantic_ai`) adds what Tilde gives the run."""

from datetime import UTC, datetime

from opentelemetry import trace
from pydantic_ai import Agent
from pydantic_ai.capabilities import Instrumentation
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from pydantic_ai.usage import UsageLimits
from tools import TOOLS

import tilde
from tilde_agent import AgentRunContext
from tilde_pydantic_ai import convert_to_pydantic_ai_messages, tilde_pydantic_ai

MODEL = "openai/gpt-5-mini"

# Tilde inference: the client holds Tilde's URL and a placeholder key, never a provider key.
INFERENCE = tilde.inference("default")
model = OpenAIChatModel(
    MODEL,
    provider=OpenAIProvider(
        base_url=INFERENCE.base_url,
        api_key=INFERENCE.api_key,
        http_client=INFERENCE.async_client(),
    ),
)

# OpenTelemetry: `Instrumentation` turns on Pydantic AI's own spans for the run, its model
# requests and its tool calls. The agent has no instructions here: they are Tilde prompts,
# given to each run.
responder = Agent(model, name="hello-pydantic-ai", capabilities=[Instrumentation()])

tracer = trace.get_tracer("hello-pydantic-ai")


async def respond(ctx: AgentRunContext) -> None:
    # OpenTelemetry: one span of our own around the run. Tilde exports it with the rest. The
    # context manager records an exception on failure and always ends the span.
    with tracer.start_as_current_span("respond"):
        # Tilde prompts: rendering through `ctx.prompts` records each prompt's version on the
        # run. Pydantic AI takes instructions per run, so both go to `run`.
        instructions = [
            ctx.prompts["instructions"].render(),
            ctx.prompts["today"].render(date=datetime.now(UTC).date().isoformat()),
        ]

        # Tilde owns the history: load it on each invocation and convert it for Pydantic AI.
        history = await ctx.message.history()
        messages = await convert_to_pydantic_ai_messages(history.items, context=ctx)

        await responder.run(
            message_history=messages,
            instructions=instructions,
            usage_limits=UsageLimits(request_limit=8),
            # Adds the channel's reply tools, the Tilde-hosted tools (Parallel Search, the
            # sandbox), the bundled tools, and skills. Pydantic AI has no skill loader, so
            # skills, local and Tilde-hosted alike, arrive as `list_skills` and `read_skill`
            # tools with a summary in the instructions.
            **await tilde_pydantic_ai(ctx, bundled=TOOLS),
        )
