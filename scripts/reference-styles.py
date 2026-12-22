"""Rank pre-screened stylesheet paths for manual review. Never fetch or follow a URL."""
import re


def shortlist(paths):
    """Prefer layout candidates to plug-ins, with deterministic ties and a four-file cap.

    Rank only after same-origin and URL checks. This is not an access decision.
    Query parameters can identify distinct styles but must not influence priority.
    """
    def priority(path):
        name = path.partition('?')[0].lower()
        layout = re.search(r'layout|themes?/|main[.-]|bootstrap|global|base[.-]|site[.-]|responsive|css_', name)
        utility = re.search(r'icon|plugin|cookie|banner|font|slick|lightbox', name)
        return not layout, bool(utility), path

    return sorted(set(paths), key=priority)[:4]
