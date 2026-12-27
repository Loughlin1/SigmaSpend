"""Made-up payslip PDFs for the tests. Every name and figure here is invented.

`make_pdf` writes a small PDF by hand (so the tests need no PDF-writing library) from
(x, y from the top, text) items; amounts are placed by their right edge with `right`.
"""
import hashlib

WIDTH, HEIGHT = 595, 842
_PAD = bytes.fromhex("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A")


def right(x, y, text, size=9):
    """Text ending at x, in Courier so its width is known."""
    return (x - 0.6 * size * len(text), y, text)


def _rc4(key: bytes, data: bytes) -> bytes:
    s, j, out = list(range(256)), 0, bytearray()
    for i in range(256):
        j = (j + s[i] + key[i % len(key)]) % 256
        s[i], s[j] = s[j], s[i]
    i = j = 0
    for byte in data:
        i = (i + 1) % 256
        j = (j + s[i]) % 256
        s[i], s[j] = s[j], s[i]
        out.append(byte ^ s[(s[i] + s[j]) % 256])
    return bytes(out)


def make_pdf(items, password=None, size=9) -> bytes:
    def esc(t):
        return t.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    ops = "\n".join(f"BT /F1 {size} Tf {x:.2f} {HEIGHT - y:.2f} Td ({esc(t)}) Tj ET" for x, y, t in items)
    stream = ops.encode("cp1252")
    encrypt, file_id = b"", b"0123456789abcdef"
    if password:
        padded = (password.encode() + _PAD)[:32]
        owner = _rc4(hashlib.md5(padded).digest()[:5], padded)
        key = hashlib.md5(padded + owner + (-4).to_bytes(4, "little", signed=True) + file_id).digest()[:5]
        user = _rc4(key, _PAD)
        stream = _rc4(hashlib.md5(key + (4).to_bytes(3, "little") + b"\0\0").digest()[:10], stream)
        encrypt = (b"<< /Filter /Standard /V 1 /R 2 /P -4 /O <" + owner.hex().encode() + b"> /U <"
                   + user.hex().encode() + b"> >>")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {WIDTH} {HEIGHT}] /Contents 4 0 R "
        "/Resources << /Font << /F1 5 0 R >> >> >>".encode(),
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    ]
    if encrypt:
        objects.append(encrypt)
    out, offsets = bytearray(b"%PDF-1.4\n"), []
    for n, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % n + body + b"\nendobj\n"
    start = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer << /Size %d /Root 1 0 R /ID [<%s> <%s>]" % (
        len(objects) + 1, file_id.hex().encode(), file_id.hex().encode())
    if encrypt:
        out += b" /Encrypt 6 0 R"
    out += b" >>\nstartxref\n%d\n%%%%EOF" % start
    return bytes(out)


def rows(x, amounts_x, y, entries, step=14):
    """A table: each entry is (label, amount, amount…), amounts right-aligned at amounts_x."""
    items = []
    for i, (label, *amounts) in enumerate(entries):
        items.append((x, y + i * step, label))
        items += [right(ax, y + i * step, a) for ax, a in zip(amounts_x, amounts) if a]
    return items


def side_by_side(pay_date="28/08/2026", net="2,652.40", tax="458.40"):
    """Payments and deductions next to each other, with year-to-date and employer boxes."""
    return [
        (40, 40, "Made Up Widgets Ltd"),
        (40, 70, "Employee Name: A Sample"), (330, 70, f"Pay Date: {pay_date}"),
        (40, 84, "NI Number: QQ123456C"), (330, 84, "Tax Period: 5"),
        (40, 98, "Tax Code: 1257L"),
        (40, 130, "Payments"), right(150, 130, "Units"), right(205, 130, "Rate"), right(285, 130, "Amount"),
        (320, 130, "Deductions"), right(540, 130, "Amount"),
        *rows(40, (150, 205, 285), 148, [("Basic Pay", "150.00", "24.00", "3,600.00")]),
        *rows(320, (540,), 148, [("PAYE Tax", tax), ("National Insurance", "204.16"), ("Pension", "180.00"),
                                 ("Student Loan Plan 2", "105.04")]),
        (40, 260, "This Period"), (320, 260, "Year to Date"),
        *rows(40, (285,), 276, [("Total Gross Pay", "3,600.00"), ("Gross for Tax", "3,420.00"),
                                ("Earnings for NI", "3,600.00")]),
        *rows(320, (540,), 276, [("Total Gross Pay", "18,000.00"), ("Tax Paid", "2,292.00"),
                                 ("National Insurance", "1,020.80"), ("Pension", "900.00")]),
        (40, 340, "Employer Contributions"),
        *rows(40, (285,), 356, [("National Insurance", "477.45"), ("Pension", "108.00")]),
        (320, 430, "Net Pay"), right(540, 430, net),
    ]


def period_and_ytd_columns():
    """One table with this-period and year-to-date columns; the pension is salary sacrifice."""
    return [
        (40, 40, "Employer"), (220, 40, "Payment date"), (400, 40, "Pay period"),
        (40, 54, "Imaginary Foods PLC"), (220, 54, "30 September 2026"), (400, 54, "September 2026"),
        (40, 90, "Description"), right(330, 90, "This period"), right(480, 90, "Year to date"),
        (40, 110, "Earnings"),
        *rows(40, (330, 480), 126, [("Salary", "4,000.00", "24,000.00"),
                                    ("Pension salary sacrifice", "-200.00", "-1,200.00"),
                                    ("Gross pay", "3,800.00", "22,800.00")]),
        (40, 180, "Deductions"),
        *rows(40, (330, 480), 196, [("Income tax", "550.10", "3,300.60"), ("Employee NI", "220.12", "1,320.72"),
                                    ("Cycle to work", "40.00", "240.00"), ("Total deductions", "810.22", "4,861.32")]),
        *rows(40, (330, 480), 262, [("Net pay", "2,989.78", "17,938.68")]),
        *rows(40, (330, 480), 290, [("Employer pension", "240.00", "1,440.00")]),
    ]


def values_under_labels():
    """A summary strip whose amounts sit under their labels."""
    return [
        (40, 40, "Company: Pretend Partners LLP"),
        (40, 60, "Date"), (150, 60, "Gross Pay"), (260, 60, "Income Tax"), (370, 60, "NI"), (460, 60, "Net Pay"),
        (40, 76, "31-Jul-2026"), (150, 76, "£2,000.00"), (260, 76, "£190.50"), (370, 76, "£76.10"),
        (460, 76, "£1,733.40"),
    ]
