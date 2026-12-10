"""The agent's bundled tools: ordinary CrewAI tools that run in the agent's own code."""

import random

from crewai.tools import tool
from opentelemetry import trace

from tilde import BundledOptions, define_tools

tracer = trace.get_tracer("hello-crewai")


@tool("roll_dice")
def roll_dice(count: int = 1, sides: int = 6) -> dict[str, int | list[int]]:
    """Roll dice and add them up. 1 to 10 dice of 2 to 100 sides."""
    count = min(max(count, 1), 10)
    sides = min(max(sides, 2), 100)
    # OpenTelemetry: a span for the roll, with the total as an attribute.
    with tracer.start_as_current_span("roll_dice") as span:
        rolls = [random.randint(1, sides) for _ in range(count)]
        total = sum(rolls)
        span.set_attribute("dice.total", total)
        return {"rolls": rolls, "total": total}


# Bundled tool: `define_tools` at module level lets `tilde deploy` declare it, and
# `with_tilde_tools` in `agent.py` publishes it so every call is recorded. CrewAI tools carry no
# metadata of their own, so the summary shown for a call is an option.
TOOLS = define_tools([roll_dice], options={"roll_dice": BundledOptions(summary="Rolled dice")})
