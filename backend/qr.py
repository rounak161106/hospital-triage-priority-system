"""Pure-Python ISO/IEC 18004 Byte-mode QR Code SVG encoder (100% offline-safe)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class _QrSpec:
    version: int
    ecc_level: str  # "M" or "L"
    ecc_bits: int   # 0 for M, 1 for L
    num_blocks: int
    data_per_block: int
    ecc_per_block: int
    remainder_bits: int

    @property
    def total_data_bytes(self) -> int:
        return self.num_blocks * self.data_per_block


# Byte-mode specifications for Versions 1-6 (zero version-info block overhead).
# Capacity covers URLs up to 134 UTF-8 bytes cleanly.
_QR_SPECS: tuple[_QrSpec, ...] = (
    _QrSpec(version=1, ecc_level="M", ecc_bits=0b00, num_blocks=1, data_per_block=16, ecc_per_block=10, remainder_bits=0),
    _QrSpec(version=2, ecc_level="M", ecc_bits=0b00, num_blocks=1, data_per_block=28, ecc_per_block=16, remainder_bits=7),
    _QrSpec(version=3, ecc_level="M", ecc_bits=0b00, num_blocks=1, data_per_block=44, ecc_per_block=26, remainder_bits=7),
    _QrSpec(version=4, ecc_level="M", ecc_bits=0b00, num_blocks=2, data_per_block=32, ecc_per_block=18, remainder_bits=7),
    _QrSpec(version=5, ecc_level="M", ecc_bits=0b00, num_blocks=2, data_per_block=43, ecc_per_block=24, remainder_bits=7),
    _QrSpec(version=6, ecc_level="M", ecc_bits=0b00, num_blocks=4, data_per_block=27, ecc_per_block=16, remainder_bits=7),
    _QrSpec(version=6, ecc_level="L", ecc_bits=0b01, num_blocks=2, data_per_block=68, ecc_per_block=18, remainder_bits=7),
)


def _gf_mul(x: int, y: int) -> int:
    res = 0
    for i in range(7, -1, -1):
        res = (res << 1) ^ ((res >> 7) * 0x11D)
        if (y >> i) & 1:
            res ^= x
    return res


def _rs_divisor(degree: int) -> list[int]:
    result = [0] * (degree - 1) + [1]
    root = 1
    for _ in range(degree):
        for j in range(degree):
            result[j] = _gf_mul(result[j], root)
            if j + 1 < degree:
                result[j] ^= result[j + 1]
        root = _gf_mul(root, 0x02)
    return result


def _rs_remainder(data: list[int], divisor: list[int]) -> list[int]:
    result = [0] * len(divisor)
    for byte in data:
        factor = byte ^ result[0]
        result = result[1:] + [0]
        for i, coef in enumerate(divisor):
            result[i] ^= _gf_mul(coef, factor)
    return result


def _append_bits(bits: list[int], value: int, length: int) -> None:
    for shift in range(length - 1, -1, -1):
        bits.append((value >> shift) & 1)


def _select_spec(byte_len: int) -> _QrSpec:
    for spec in _QR_SPECS:
        # 4 bits mode + 8 bits byte-count = 12 bits overhead -> >= 2 bytes
        needed_bytes = (12 + byte_len * 8 + 7) // 8
        if needed_bytes <= spec.total_data_bytes:
            return spec
    raise ValueError(f"QR payload too long ({byte_len} bytes; max 134 bytes supported)")


def _encode_data_codewords(payload: bytes, spec: _QrSpec) -> list[int]:
    bits: list[int] = []
    # Byte mode indicator (0100) + 8-bit character count (valid for Versions 1..9)
    _append_bits(bits, 0b0100, 4)
    _append_bits(bits, len(payload), 8)
    for b in payload:
        _append_bits(bits, b, 8)

    cap_bits = spec.total_data_bytes * 8
    terminator_len = min(4, cap_bits - len(bits))
    _append_bits(bits, 0, terminator_len)
    while len(bits) % 8 != 0:
        bits.append(0)

    codewords: list[int] = []
    for i in range(0, len(bits), 8):
        val = 0
        for bit in bits[i : i + 8]:
            val = (val << 1) | bit
        codewords.append(val)

    pad_bytes = (0xEC, 0x11)
    pad_idx = 0
    while len(codewords) < spec.total_data_bytes:
        codewords.append(pad_bytes[pad_idx % 2])
        pad_idx += 1

    return codewords


def _interleave_codewords(data_codewords: list[int], spec: _QrSpec) -> list[int]:
    divisor = _rs_divisor(spec.ecc_per_block)
    data_blocks: list[list[int]] = []
    ecc_blocks: list[list[int]] = []

    offset = 0
    for _ in range(spec.num_blocks):
        block = data_codewords[offset : offset + spec.data_per_block]
        offset += spec.data_per_block
        data_blocks.append(block)
        ecc_blocks.append(_rs_remainder(block, divisor))

    interleaved: list[int] = []
    for i in range(spec.data_per_block):
        for blk in data_blocks:
            interleaved.append(blk[i])
    for i in range(spec.ecc_per_block):
        for ecc in ecc_blocks:
            interleaved.append(ecc[i])
    return interleaved


def _set_func_module(
    modules: list[list[bool]],
    is_func: list[list[bool]],
    r: int,
    c: int,
    dark: bool,
) -> None:
    modules[r][c] = dark
    is_func[r][c] = True


def _draw_finder_pattern(
    modules: list[list[bool]],
    is_func: list[list[bool]],
    size: int,
    top_r: int,
    left_c: int,
) -> None:
    for dr in range(-1, 8):
        for dc in range(-1, 8):
            r = top_r + dr
            c = left_c + dc
            if not (0 <= r < size and 0 <= c < size):
                continue
            dist = max(abs(dr - 3), abs(dc - 3))
            dark = dist in (0, 1, 3)
            _set_func_module(modules, is_func, r, c, dark)


def _draw_alignment_pattern(
    modules: list[list[bool]],
    is_func: list[list[bool]],
    center_r: int,
    center_c: int,
) -> None:
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            dist = max(abs(dr), abs(dc))
            dark = dist in (0, 2)
            _set_func_module(modules, is_func, center_r + dr, center_c + dc, dark)


def _write_format_bits(
    modules: list[list[bool]],
    is_func: list[list[bool]],
    size: int,
    ecc_bits: int,
    mask_id: int,
) -> None:
    data = (ecc_bits << 3) | mask_id
    rem = data
    for _ in range(10):
        rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    bits = ((data << 10) | rem) ^ 0x5412

    # First copy around top-left finder: bits 0..14 go from (0,8) down to (8,8) then left to (8,0)
    for i in range(6):
        _set_func_module(modules, is_func, i, 8, bool((bits >> i) & 1))
    _set_func_module(modules, is_func, 7, 8, bool((bits >> 6) & 1))
    _set_func_module(modules, is_func, 8, 8, bool((bits >> 7) & 1))
    _set_func_module(modules, is_func, 8, 7, bool((bits >> 8) & 1))
    for i in range(9, 15):
        _set_func_module(modules, is_func, 8, 14 - i, bool((bits >> i) & 1))

    # Second copy around top-right and bottom-left finders:
    # bits 0..7 along row 8 from (8, size-1) left to (8, size-8);
    # bits 8..14 along col 8 from (size-7, 8) down to (size-1, 8).
    for i in range(8):
        _set_func_module(modules, is_func, 8, size - 1 - i, bool((bits >> i) & 1))
    for i in range(8, 15):
        _set_func_module(modules, is_func, size - 15 + i, 8, bool((bits >> i) & 1))
    _set_func_module(modules, is_func, size - 8, 8, True)


def _mask_bit(mask_id: int, r: int, c: int) -> bool:
    if mask_id == 0:
        return (r + c) % 2 == 0
    if mask_id == 1:
        return r % 2 == 0
    if mask_id == 2:
        return c % 3 == 0
    if mask_id == 3:
        return (r + c) % 3 == 0
    if mask_id == 4:
        return (r // 2 + c // 3) % 2 == 0
    if mask_id == 5:
        return (r * c) % 2 + (r * c) % 3 == 0
    if mask_id == 6:
        return ((r * c) % 2 + (r * c) % 3) % 2 == 0
    return ((r + c) % 2 + (r * c) % 3) % 2 == 0


def _penalty_score(modules: list[list[bool]], size: int) -> int:
    score = 0

    # Rule 1: horizontal and vertical runs of >= 5 same-color modules
    for r in range(size):
        run_color = modules[r][0]
        run_len = 1
        for c in range(1, size):
            if modules[r][c] == run_color:
                run_len += 1
            else:
                if run_len >= 5:
                    score += 3 + (run_len - 5)
                run_color = modules[r][c]
                run_len = 1
        if run_len >= 5:
            score += 3 + (run_len - 5)

    for c in range(size):
        run_color = modules[0][c]
        run_len = 1
        for r in range(1, size):
            if modules[r][c] == run_color:
                run_len += 1
            else:
                if run_len >= 5:
                    score += 3 + (run_len - 5)
                run_color = modules[r][c]
                run_len = 1
        if run_len >= 5:
            score += 3 + (run_len - 5)

    # Rule 2: 2x2 blocks of same color
    for r in range(size - 1):
        for c in range(size - 1):
            v = modules[r][c]
            if modules[r][c + 1] == v and modules[r + 1][c] == v and modules[r + 1][c + 1] == v:
                score += 3

    # Rule 3: finder-like 1:1:3:1:1 patterns
    p1 = (True, False, True, True, True, False, True, False, False, False, False)
    p2 = (False, False, False, False, True, False, True, True, True, False, True)
    for r in range(size):
        row = modules[r]
        for c in range(size - 10):
            seg = tuple(row[c : c + 11])
            if seg == p1 or seg == p2:
                score += 40
    for c in range(size):
        for r in range(size - 10):
            seg = tuple(modules[r + k][c] for k in range(11))
            if seg == p1 or seg == p2:
                score += 40

    # Rule 4: dark module ratio balance
    dark_count = sum(1 for r in range(size) for c in range(size) if modules[r][c])
    total = size * size
    k = abs(dark_count * 20 - total * 10) // total
    score += k * 10
    return score


def encode_qr_matrix(text: str) -> list[list[bool]]:
    """Encode UTF-8 text into a QR module matrix (True = dark module)."""
    payload = text.encode("utf-8")
    spec = _select_spec(len(payload))
    size = 17 + 4 * spec.version

    data_cw = _encode_data_codewords(payload, spec)
    all_cw = _interleave_codewords(data_cw, spec)

    modules = [[False] * size for _ in range(size)]
    is_func = [[False] * size for _ in range(size)]

    # Timing patterns
    for i in range(size):
        dark = i % 2 == 0
        _set_func_module(modules, is_func, 6, i, dark)
        _set_func_module(modules, is_func, i, 6, dark)

    # Finder patterns + separators
    _draw_finder_pattern(modules, is_func, size, 0, 0)
    _draw_finder_pattern(modules, is_func, size, 0, size - 7)
    _draw_finder_pattern(modules, is_func, size, size - 7, 0)

    # Alignment pattern for Versions 2..6
    if spec.version >= 2:
        _draw_alignment_pattern(modules, is_func, size - 7, size - 7)

    # Reserve format modules before placing data
    _write_format_bits(modules, is_func, size, spec.ecc_bits, 0)

    # Build final bitstream with remainder bits
    bitstream: list[int] = []
    for cw in all_cw:
        _append_bits(bitstream, cw, 8)
    _append_bits(bitstream, 0, spec.remainder_bits)

    # Zigzag placement from bottom-right
    bit_idx = 0
    upward = True
    col = size - 1
    while col >= 1:
        if col == 6:
            col -= 1
            continue
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not is_func[r][c]:
                    bit = bitstream[bit_idx] if bit_idx < len(bitstream) else 0
                    modules[r][c] = bool(bit)
                    bit_idx += 1
        upward = not upward
        col -= 2

    # Evaluate all 8 masks and keep the best one
    best_mask = 0
    best_score = 10**9
    for mask_id in range(8):
        candidate = [list(row) for row in modules]
        for r in range(size):
            for c in range(size):
                if not is_func[r][c] and _mask_bit(mask_id, r, c):
                    candidate[r][c] = not candidate[r][c]
        _write_format_bits(candidate, is_func, size, spec.ecc_bits, mask_id)
        sc = _penalty_score(candidate, size)
        if sc < best_score:
            best_score = sc
            best_mask = mask_id

    for r in range(size):
        for c in range(size):
            if not is_func[r][c] and _mask_bit(best_mask, r, c):
                modules[r][c] = not modules[r][c]
    _write_format_bits(modules, is_func, size, spec.ecc_bits, best_mask)
    return modules


def render_qr_svg(text: str, fg: str = "#181A18", bg: str = "#FAF8F3") -> str:
    """Render a crisp, quiet-zoned inline SVG QR code for the given text."""
    matrix = encode_qr_matrix(text)
    size = len(matrix)
    border = 4
    total = size + border * 2

    path_parts: list[str] = []
    for r, row in enumerate(matrix):
        c = 0
        while c < size:
            if row[c]:
                start_c = c
                while c < size and row[c]:
                    c += 1
                width = c - start_c
                path_parts.append(f"M{start_c + border},{r + border}h{width}v1h-{width}z")
            else:
                c += 1

    d = "".join(path_parts)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges" role="img" aria-label="QR code to open GridSpan Wi-Fi Remote">'
        f'<rect width="{total}" height="{total}" fill="{bg}"/>'
        f'<path d="{d}" fill="{fg}"/>'
        f"</svg>"
    )
