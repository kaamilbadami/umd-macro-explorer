import unittest
from refresh_nutrition import coverage_issues
from umd_structured import HALLS

class CoverageTests(unittest.TestCase):
    def test_orphan_stations(self):
        for hall in HALLS:
            rows = [{"hall":hall,"meal":"Lunch","station":s} for s in ["Terp Comfort Sides","Joe's Grill Sides","Woks"]]
            self.assertEqual(len(coverage_issues(rows)[(hall,"Lunch")]),2)
            rows.extend({"hall":hall,"meal":"Lunch","station":s} for s in ["Terp Comfort","Joe's Grill"])
            self.assertEqual(coverage_issues(rows),{})
    def test_small_menu(self):
        hall = next(iter(HALLS))
        self.assertEqual(coverage_issues([{"hall":hall,"meal":"Lunch","station":"Grill"}]),{})

if __name__ == "__main__":
    unittest.main()
