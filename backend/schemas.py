"""Pydantic schemas for the GridSpan MST API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class NodePayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=32)
    label: str = Field(..., min_length=1, max_length=64)
    x: float
    y: float


class EdgePayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    u: str = Field(..., min_length=1, max_length=32)
    v: str = Field(..., min_length=1, max_length=32)
    weight: float = Field(..., ge=0)

    @field_validator("weight")
    @classmethod
    def check_finite_weight(cls, value: float) -> float:
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("Edge weight must be finite")
        return value


class RunMSTRequest(BaseModel):
    algorithm: Literal["prims", "kruskals"]
    startNodeId: str | None = None
    nodes: list[NodePayload]
    edges: list[EdgePayload]
