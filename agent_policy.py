"""Optional local decision support for the portable agents.

One restricted vocabulary per role. The model never supplies URLs, candidates, personal
facts or success criteria. Values from the browser are bounded counts and enumerations.
"""

import json
from typing import Literal, TypedDict

import httpx
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, ConfigDict, Field, model_validator

MENU = {
    "Supervisor": ("focus", "widen"),
    "Research": ("terms", "vectors"),
    "Verification": ("guides", "postings"),
    "Risk": ("history", "signals"),
    "Career": ("profile", "feedback"),
    "Critic": ("refill", "finish"),
}
TASK = {
    "Supervisor": "Choose a focused five or a wider nine candidate first pass. Widen after a short result.",
    "Research": "Choose exact terms or TF-IDF vectors with evidence passages for discovery.",
    "Verification": "Prioritize programme guides or employer postings for the first two online checks.",
    "Risk": "Choose whether earlier warnings or current signals get priority for an additional check.",
    "Career": "Weight listed profile fit or similarity to explicit feedback more. Neither overrides exclusions.",
    "Critic": "Ask Research to refill a short list or finish with fewer results. Favor refill for many exclusions.",
}


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: Literal["Supervisor", "Research", "Verification", "Risk", "Career", "Critic"]
    size: int = Field(ge=0, le=100000)
    warnings: int = Field(ge=0, le=100)
    history: int = Field(ge=0, le=80)
    preferred: str = Field(max_length=16)

    @model_validator(mode="after")
    def validate_choice(self):
        if self.preferred not in MENU[self.role]:
            raise ValueError("Choice not available to this agent")
        return self


class State(TypedDict, total=False):
    observation: Observation
    proposed: str
    attempted: int
    action: str


def build_policy(model: str, transport=None):
    """Route observations, attempt one correction of an invalid proposal, then stop."""

    def request(state):
        obs = state["observation"]
        choices = MENU[obs.role]
        attempt = state.get("attempted", 0) + 1
        schema = {
            "type": "object",
            "properties": {"action": {"type": "string", "enum": list(choices)}},
            "required": ["action"],
            "additionalProperties": False,
        }
        instruction = (
            "You are the "
            + obs.role
            + " agent. "
            + TASK[obs.role]
            + " Return one permitted action as JSON."
        )
        if attempt > 1:
            instruction += " The previous response was invalid. Use exactly one field named action."
        try:
            with (
                httpx.Client(
                    transport=transport,
                    trust_env=False,
                    timeout=5.0,
                    follow_redirects=False,
                ) as client,
                client.stream(
                    "POST",
                    "http://127.0.0.1:11434/api/generate",
                    json={
                        "model": model,
                        "stream": False,
                        "format": schema,
                        "options": {"temperature": 0, "num_predict": 32},
                        "system": instruction,
                        "prompt": obs.model_dump_json(),
                    },
                ) as response,
            ):
                response.raise_for_status()
                payload = bytearray()
                for b in response.iter_bytes(4096):
                    if len(payload) + len(b) > 65536:
                        raise ValueError("Model response too large")
                    payload.extend(b)
            answer = json.loads(json.loads(payload)["response"])
            if (
                type(answer) is dict
                and list(answer) == ["action"]
                and answer["action"] in choices
            ):
                return {"attempted": attempt, "proposed": answer["action"]}
        except httpx.HTTPError:
            return {"attempted": 2, "proposed": ""}
        except (ValueError, KeyError, TypeError, RecursionError):
            pass
        return {"attempted": attempt, "proposed": ""}

    def route(state):
        if not state["proposed"] and state["attempted"] < 2:
            return "retry"
        return "check"

    def validate(state):
        candidate = state.get("proposed", "")
        return {
            "action": candidate if candidate in MENU[state["observation"].role] else ""
        }

    graph = StateGraph(State)
    graph.add_node("propose", request)
    graph.add_node("validate", validate)
    graph.add_edge(START, "propose")
    graph.add_conditional_edges(
        "propose", route, {"retry": "propose", "check": "validate"}
    )
    graph.add_edge("validate", END)
    return graph.compile()
