"""Configuration for the Take Care of Chiikawa! API.

Everything can be overridden with environment variables, so the same code
works on a local MySQL80 install and on a different machine/database user.
"""

import os

DB_HOST = os.getenv("CHIIKAWA_DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("CHIIKAWA_DB_PORT", "3306"))
DB_USER = os.getenv("CHIIKAWA_DB_USER", "root")
DB_PASSWORD = os.getenv("CHIIKAWA_DB_PASSWORD", "")
DB_NAME = os.getenv("CHIIKAWA_DB_NAME", "take_care_of_chiikawa")

SESSION_DAYS = int(os.getenv("CHIIKAWA_SESSION_DAYS", "30"))
