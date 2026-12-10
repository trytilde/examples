"""The agent's bundled tools: ordinary Pydantic AI tools that run in the agent's own code."""

import random
from typing import Annotated, TypedDict

from opentelemetry import trace
from pydantic import Field
from pydantic_ai import Tool

from tilde import BundledOptions, define_tools


class Roll(TypedDict):
    rolls: list[int]
    total: int


def roll_dice(
    count: Annotated[int, Field(ge=1, le=10, description="How many dice.")] = 1,
    sides: Annotated[int, Field(ge=2, le=100, description="Sides per die.")] = 6,
) -> Roll:
    """Roll dice and add them up."""
    rolls = [random.randint(1, sides) for _ in range(count)]
    total = sum(rolls)
    # OpenTelemetry: an attribute on Pydantic AI's span for this tool call.
    trace.get_current_span().set_attribute("dice.total", total)
    return {"rolls": rolls, "total": total}


# Bundled tool: a `Tool` object given to `define_tools` lets the adapter publish it to Tilde, so
# every call is recorded with the summary in `metadata["tilde"]`. At module level, `tilde deploy`
# declares it. A tool decorated with `@agent.tool` would not be recorded.
TOOLS = define_tools([Tool(roll_dice, metadata={"tilde": BundledOptions(summary="Rolled dice")})])
