"""The agent's bundled tool: a plain Agno tool function that ships in its code and runs in its
process."""

import random

from opentelemetry import trace
from tilde import BundledOptions, define_tools


def roll_dice(count: int = 1, sides: int = 6) -> dict[str, int | list[int]]:
    """Roll dice and add them up. 1 to 10 dice of 2 to 100 sides."""
    # OpenTelemetry: a span per roll, with the total as an attribute.
    with trace.get_tracer("hello-agno").start_as_current_span("roll_dice") as span:
        count = min(max(count, 1), 10)
        sides = min(max(sides, 2), 100)
        rolls = [random.randint(1, sides) for _ in range(count)]
        span.set_attribute("dice.total", sum(rolls))
        return {"rolls": rolls, "total": sum(rolls)}


# Bundled tool: published to Tilde through the adapter, so every call is recorded. At module
# scope, so `tilde deploy` declares it. Agno tools carry no metadata, so the summary is an option.
TOOLS = define_tools([roll_dice], options={"roll_dice": BundledOptions(summary="Rolled dice")})
