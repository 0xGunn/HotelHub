"""Server-rendered charts.

Matplotlib runs on the **Agg** backend: no display, no window, just pixels into
a buffer. Figures are built through the object API (`Figure` + `FigureCanvasAgg`)
rather than `pyplot`, because `pyplot` keeps a global registry of open figures —
under a web server that is both a memory leak and a thread-safety hazard.

The palette matches the React dashboard, so a PNG dropped into a report looks
like it came from the same product.
"""

from __future__ import annotations

import io

import matplotlib

# Must be selected before any other Matplotlib import touches a backend.
matplotlib.use("Agg")

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib.backends.backend_agg import FigureCanvasAgg  # noqa: E402
from matplotlib.figure import Figure  # noqa: E402
import matplotlib.dates as mdates  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

# The dashboard's tokens (GUIDE.md §3.1).
BRAND = "#4F46E5"
BRAND_SOFT = "#D9D6FB"
INK = "#171827"
MUTED = "#85889B"
HAIRLINE = "#E9E9F3"
SURFACE = "#FFFFFF"

DPI = 110


def _new_figure(width_in: float, height_in: float) -> tuple[Figure, "matplotlib.axes.Axes"]:
    """A figure styled like the rest of the product."""
    figure = Figure(figsize=(width_in, height_in), dpi=DPI, facecolor=SURFACE)
    FigureCanvasAgg(figure)
    axes = figure.add_subplot(111)
    axes.set_facecolor(SURFACE)

    # Recessive chrome: the data should be the only thing with weight.
    for side in ("top", "right"):
        axes.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        axes.spines[side].set_color(HAIRLINE)

    axes.tick_params(colors=MUTED, labelsize=9, length=0)
    axes.grid(axis="y", color=HAIRLINE, linestyle="--", linewidth=0.8, alpha=0.9)
    axes.set_axisbelow(True)
    return figure, axes


def _render(figure: Figure) -> bytes:
    buffer = io.BytesIO()
    figure.savefig(buffer, format="png", bbox_inches="tight", facecolor=figure.get_facecolor())
    # Release the figure's canvas memory immediately; nothing holds a reference.
    figure.clear()
    return buffer.getvalue()


def _empty_chart(title: str, message: str) -> bytes:
    """A chart with no data still has to say so, rather than render blank axes."""
    figure, axes = _new_figure(9, 4.2)
    axes.set_title(title, color=INK, fontsize=13, fontweight="bold", loc="left", pad=14)
    axes.text(
        0.5,
        0.5,
        message,
        transform=axes.transAxes,
        ha="center",
        va="center",
        color=MUTED,
        fontsize=10,
    )
    axes.set_xticks([])
    axes.set_yticks([])
    axes.grid(False)
    for spine in axes.spines.values():
        spine.set_visible(False)
    return _render(figure)


def _vnd_formatter() -> FuncFormatter:
    """Axis ticks in the units Vietnamese hotels quote: `Tr` = million, `T` = billion."""

    def format_value(value: float, _position: int) -> str:
        if abs(value) >= 1_000_000_000:
            return f"{value / 1_000_000_000:,.1f}T".replace(".0T", "T")
        if abs(value) >= 1_000_000:
            return f"{value / 1_000_000:,.0f}Tr"
        if abs(value) >= 1_000:
            return f"{value / 1_000:,.0f}N"
        return f"{value:,.0f}"

    return FuncFormatter(format_value)


def occupancy_chart(frame: pd.DataFrame, title: str = "Occupancy by day") -> bytes:
    """Line chart of daily occupancy with its 7-day trailing average.

    Expects the output of `pandas_metrics.daily_frame`.
    """
    if frame.empty:
        return _empty_chart(title, "No rentable room nights in this period.")

    figure, axes = _new_figure(9, 4.2)
    days = frame["day"]
    occupancy = frame["occupancy_rate"].to_numpy(dtype=float)

    axes.fill_between(days, occupancy, color=BRAND, alpha=0.07, linewidth=0)
    axes.plot(days, occupancy, color=BRAND, linewidth=2, label="Daily occupancy", zorder=3)

    # The trailing average is the line a manager actually reads a trend from.
    if "occupancy_rolling" in frame and len(frame) > 2:
        axes.plot(
            days,
            frame["occupancy_rolling"].to_numpy(dtype=float),
            color=INK,
            linewidth=1.4,
            linestyle="--",
            alpha=0.65,
            label="7-day average",
            zorder=4,
        )

    # Mark the extremes rather than labelling every point.
    best = int(np.argmax(occupancy))
    worst = int(np.argmin(occupancy))
    for index, colour in ((best, "#10B981"), (worst, "#EF4444")):
        axes.scatter(days.iloc[index], occupancy[index], s=42, color=colour, zorder=5)
        axes.annotate(
            f"{occupancy[index]:.0f}%",
            (days.iloc[index], occupancy[index]),
            textcoords="offset points",
            xytext=(0, 10 if index == best else -18),
            ha="center",
            fontsize=9,
            fontweight="bold",
            color=colour,
        )

    axes.set_title(title, color=INK, fontsize=13, fontweight="bold", loc="left", pad=16)
    axes.set_ylabel("Occupancy", color=MUTED, fontsize=9)
    axes.yaxis.set_major_formatter(FuncFormatter(lambda value, _: f"{value:.0f}%"))
    axes.set_ylim(0, 108)

    # Let Matplotlib thin the date ticks out; a long window would otherwise
    # print a label per day and they would overlap into mush.
    locator = mdates.AutoDateLocator(minticks=4, maxticks=8)
    axes.xaxis.set_major_locator(locator)
    axes.xaxis.set_major_formatter(mdates.ConciseDateFormatter(locator))

    # Legend below the plot: a long title can then never collide with it,
    # whatever date range the caller puts in there.
    legend = axes.legend(
        frameon=False,
        loc="upper center",
        bbox_to_anchor=(0.5, -0.12),
        ncol=2,
        fontsize=9,
    )
    for text in legend.get_texts():
        text.set_color(MUTED)

    return _render(figure)


def revenue_chart(frame: pd.DataFrame, title: str = "Room revenue by type") -> bytes:
    """Bar chart of recognised revenue per room type.

    Expects the output of `pandas_metrics.room_type_frame`. One measure across
    four categories, so one hue with the leader accented — not four colours
    competing for meaning they do not carry.
    """
    if frame.empty or frame["revenue_vnd"].sum() == 0:
        return _empty_chart(title, "No room revenue was recognised in this period.")

    figure, axes = _new_figure(7.5, 4.2)
    labels = frame["room_type"].astype(str).tolist()
    values = frame["revenue_vnd"].to_numpy(dtype=float)

    leader = int(np.argmax(values))
    colours = [BRAND if index == leader else BRAND_SOFT for index in range(len(values))]

    bars = axes.bar(labels, values, color=colours, width=0.58, zorder=3)

    headroom = values.max() * 1.18 if values.max() else 1
    axes.set_ylim(0, headroom)

    for index, bar in enumerate(bars):
        axes.annotate(
            _vnd_formatter().func(values[index], 0),
            (bar.get_x() + bar.get_width() / 2, bar.get_height()),
            textcoords="offset points",
            xytext=(0, 6),
            ha="center",
            fontsize=9.5,
            fontweight="bold",
            color=INK,
        )

    axes.set_title(title, color=INK, fontsize=13, fontweight="bold", loc="left", pad=14)
    axes.set_ylabel("Revenue (VND)", color=MUTED, fontsize=9)
    axes.yaxis.set_major_formatter(_vnd_formatter())
    axes.grid(axis="x", visible=False)

    return _render(figure)
