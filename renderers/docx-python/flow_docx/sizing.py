from __future__ import annotations

from dataclasses import dataclass


FIGURE_MAX_WIDTH_MM = 160.0
FIGURE_MAX_HEIGHT_MM = 205.0


@dataclass(frozen=True)
class FigureSize:
    width_mm: float
    height_mm: float
    scale: float
    capped: bool


def _positive(value: float, label: str) -> float:
    if value <= 0:
        raise ValueError(f"{label} must be positive.")
    return value


def fit_figure_size(
    natural_width_mm: float,
    natural_height_mm: float,
    *,
    width_mm: float | None = None,
    height_mm: float | None = None,
    max_width_mm: float = FIGURE_MAX_WIDTH_MM,
    max_height_mm: float = FIGURE_MAX_HEIGHT_MM,
) -> FigureSize:
    natural_width = _positive(natural_width_mm, "Natural width")
    natural_height = _positive(natural_height_mm, "Natural height")
    requested_width = (
        None if width_mm is None else _positive(width_mm, "Requested width")
    )
    requested_height = (
        None if height_mm is None else _positive(height_mm, "Requested height")
    )

    scale = 1.0
    if requested_width is not None and requested_height is not None:
        scale = min(
            requested_width / natural_width,
            requested_height / natural_height,
        )
    elif requested_width is not None:
        scale = requested_width / natural_width
    elif requested_height is not None:
        scale = requested_height / natural_height

    fitted_width = natural_width * scale
    fitted_height = natural_height * scale
    cap_scale = min(
        1.0,
        max_width_mm / fitted_width,
        max_height_mm / fitted_height,
    )
    capped = cap_scale < 1.0
    return FigureSize(
        width_mm=fitted_width * cap_scale,
        height_mm=fitted_height * cap_scale,
        scale=scale * cap_scale,
        capped=capped,
    )
