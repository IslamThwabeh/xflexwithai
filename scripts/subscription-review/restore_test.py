import pathlib
import sqlite3
import tempfile
import unittest
from contextlib import closing
from restore import restore


class RestoreTests(unittest.TestCase):
    def test_full_restore_keeps_rows_without_replaying_triggers(self):
        with tempfile.TemporaryDirectory(prefix="subscription-restore-") as directory:
            root = pathlib.Path(directory)
            source, target = root / "database.sql", root / "verified.sqlite3"
            source.write_text("""PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE schema_migrations(id INTEGER PRIMARY KEY,migration_name TEXT);
INSERT INTO schema_migrations VALUES(150,'150_standard_package_entitlement_operations.sql');
CREATE TABLE example(id INTEGER PRIMARY KEY,value TEXT);
CREATE TABLE history(id INTEGER PRIMARY KEY,value TEXT);
CREATE TRIGGER copied AFTER INSERT ON example BEGIN
INSERT INTO history VALUES(new.id,new.value);
END;
INSERT INTO example VALUES(1,'quoted; semicolon and
multiline ''value''');
INSERT INTO history VALUES(1,'already exported once');
COMMIT;
""", encoding="utf-8")
            result = restore(source, target)
            self.assertTrue(result["verified"])
            self.assertEqual(result["tableCounts"]["history"], 1)
            self.assertEqual(result["foreignKeyViolationCounts"], {})
            with closing(sqlite3.connect(target)) as db:
                self.assertIn("quoted; semicolon", db.execute("SELECT value FROM example").fetchone()[0])
                db.execute("INSERT INTO example VALUES(2,'future trigger')")
                self.assertEqual(db.execute("SELECT count(*) FROM history").fetchone()[0], 2)
            with self.assertRaisesRegex(ValueError, "overwrite"):
                restore(source, target)


if __name__ == "__main__":
    unittest.main()
