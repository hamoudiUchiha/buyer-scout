"""Loaders for the weekly SAA Buyer Scout inputs (v2, 2026-10-14).
Inventory comes in two layouts: the Oct 7 .xlsx stores an HTML table inside cells; the Oct 13 .xls is a raw
HTML file (UTF-8 with BOM) with 30 columns incl. full VIN. Both parse to the same <td> grid.
A plain .csv with the same column names (like the synthetic sample) is also accepted."""
import pandas as pd, openpyxl, re, html

def _cells(fragment):
    return [html.unescape(re.sub(r'<[^>]+>', '', x)).replace('\xa0', ' ').strip()
            for x in re.findall(r'<td[^>]*>(.*?)</td>', fragment, re.S)]

def load_inv_raw(path):
    """Returns all parsed rows (vehicles + Total/Average rows) as strings."""
    if path.lower().endswith('.csv'):
        return pd.read_csv(path, dtype=str, keep_default_na=False)
    if path.lower().endswith('.xlsx'):
        ws = openpyxl.load_workbook(path).active
        rows = [_cells(c) for r in ws.iter_rows(values_only=True) for c in r if isinstance(c, str) and '<td' in c]
    else:
        t = open(path, encoding='utf-8-sig', errors='replace').read()
        rows = [_cells(tr) for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S)]
    return pd.DataFrame(rows[1:], columns=rows[0])

def load_hist(path): return pd.read_csv(path, dtype={'Vin': str})
def load_run(path): return pd.read_csv(path, dtype={'VIN': str, 'Notes': str})
