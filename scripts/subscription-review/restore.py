"""Restore an authorized D1 SQL export into a NEW local verification database.

The production source is never opened for writes. Requires Python 3.12+.
"""
import argparse
import collections
import hashlib
import json
import pathlib
import sqlite3
import sys
import time


def restore(sql_file: pathlib.Path, database: pathlib.Path):
    if database.exists():
        raise ValueError("Refusing to overwrite an existing restored database")
    started = time.monotonic()
    statements = 0
    digest = hashlib.sha256()
    connection = sqlite3.connect(database, autocommit=True)
    try:
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.execute("PRAGMA journal_mode=OFF")
        connection.execute("PRAGMA synchronous=OFF")
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, False)
        pending = ""
        with sql_file.open("rb") as source:
            for raw in source:
                digest.update(raw)
                pending += raw.decode("utf-8")
                if sqlite3.complete_statement(pending):
                    connection.executescript(pending)
                    pending = ""
                    statements += 1
        if pending.strip() and not pending.lstrip().startswith("--"):
            raise ValueError("The export ends with incomplete SQL")
        if connection.in_transaction:
            raise ValueError("The export left an unfinished transaction")
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_TRIGGER, True)
        connection.execute("PRAGMA journal_mode=DELETE")
        connection.execute("PRAGMA synchronous=FULL")
        integrity = [row[0] for row in connection.execute("PRAGMA integrity_check")]
        if integrity != ["ok"]:
            raise ValueError("Restored database failed integrity_check")
        foreign_keys = collections.Counter(
            row[0] for row in connection.execute("PRAGMA foreign_key_check")
        )
        tables = [
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' "
                "AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name"
            )
        ]
        counts = {
            table: connection.execute(
                'SELECT count(*) FROM "' + table.replace('"', '""') + '"'
            ).fetchone()[0]
            for table in tables
        }
        migrations = connection.execute(
            "SELECT migration_name FROM schema_migrations ORDER BY id"
        ).fetchall()
        if not any(row[0] == "150_standard_package_entitlement_operations.sql" for row in migrations):
            raise ValueError("The backup is missing the deployed subscription operation schema")
        return {
            "verified": True,
            "integrityCheck": "ok",
            "foreignKeyViolationCounts": dict(foreign_keys),
            "sqlSha256": digest.hexdigest(),
            "restoredBytes": database.stat().st_size,
            "sqliteVersion": sqlite3.sqlite_version,
            "statements": statements,
            "tableCounts": counts,
            "schemaMigrationCount": len(migrations),
            "elapsedSeconds": round(time.monotonic() - started, 3),
        }
    finally:
        connection.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("sql")
    parser.add_argument("database")
    parser.add_argument("result")
    options = parser.parse_args()
    try:
        result = restore(pathlib.Path(options.sql), pathlib.Path(options.database))
        pathlib.Path(options.result).write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(json.dumps({"restored": True, "integrityCheck": "ok", "tables": len(result["tableCounts"]), "foreignKeyViolationCounts": result["foreignKeyViolationCounts"]}))
    except Exception as error:
        pathlib.Path(options.result).write_text(json.dumps({"verified": False, "errorType": type(error).__name__}), encoding="utf-8")
        print("Backup restore verification failed; inspect the private verification artifacts.", file=sys.stderr)
        raise SystemExit(1)
