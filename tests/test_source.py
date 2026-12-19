from decimal import Decimal
from hashlib import sha256
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from check_source import check


class SourceChecks(unittest.TestCase):
    def setUp(self):
        self.raw = (
            "VECTOR,REF_DATE,GEO,Products,UOM,SCALAR_FACTOR,DECIMALS,VALUE,STATUS\n"
            "v3,2026-10,Canada,Peas,Dollars,units,2,,x\n"
            "v3,2026-09,Canada,Peas,Dollars,units,2,1.25,\n"
        ).encode()
        self.data = {"integrity": {"csvSha256": sha256(self.raw).hexdigest(), "observedRows": 1,
                                   "sourceRows": 2, "unavailableRows": 1, "seriesCount": 1},
                     "groups": {"CA": "Canada"}, "months": ["2026-09", "2026-10"],
                     "products": [{"vectors": {"CA": "v3"}, "name": "Peas",
                                   "regions": {"CA": [Decimal("1.25"), None]}}]}

    def test_row_order_and_suppression(self):
        self.assertIn("2 source rows matched", check(self.data, self.raw))

    def test_suppression_is_not_free(self):
        self.data["products"][0]["regions"]["CA"][1] = 0
        with self.assertRaisesRegex(ValueError, "Price mismatch"):
            check(self.data, self.raw)

    def test_source_edition_and_identity(self):
        with self.assertRaisesRegex(ValueError, "edition"):
            check(self.data, self.raw + b"\n")
        self.data["groups"]["CA"] = "Other"
        with self.assertRaisesRegex(ValueError, "identity"):
            check(self.data, self.raw)

    def test_refuses_extra_amounts(self):
        self.data["months"].append("2026-11")
        self.data["products"][0]["regions"]["CA"].append(4)
        with self.assertRaisesRegex(ValueError, "without a source"):
            check(self.data, self.raw)
