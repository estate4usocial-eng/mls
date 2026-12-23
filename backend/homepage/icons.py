"""Icon library values Studio may store (mirrors lib/icons/library.ts).

An icon is either a built-in key the section draws itself ("buy", "savings",
"facebook" …) or a library icon "lucide:<kebab-name>" from https://lucide.dev.
"""

import re

LIBRARY_ICON = re.compile(r"^lucide:[a-z0-9]+(?:-[a-z0-9]+)*$")
LIBRARY_ICON_MAX = 67  # "lucide:" + a 60-character name


def is_library_icon(value) -> bool:
    return isinstance(value, str) and len(value) <= LIBRARY_ICON_MAX and bool(LIBRARY_ICON.match(value))
