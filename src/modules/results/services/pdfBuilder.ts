/**
 * Lightweight, zero-dependency PDF 1.4 generator for browser & Node.
 * Uses standard Type 1 Helvetica fonts with WinAnsiEncoding and exact byte-offset xref tables.
 */

const WIN_ANSI_EXTRAS: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x0192: 0x83, // ƒ
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x02c6: 0x88, // ˆ
  0x2030: 0x89, // ‰
  0x0160: 0x8a, // Š
  0x2039: 0x8b, // ‹
  0x0152: 0x8c, // Œ
  0x017d: 0x8e, // Ž
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x02dc: 0x98, // ˜
  0x2122: 0x99, // ™
  0x0161: 0x9a, // š
  0x203a: 0x9b, // ›
  0x0153: 0x9c, // œ
  0x017e: 0x9e, // ž
  0x0178: 0x9f, // Ÿ
};

export type RgbColor = readonly [number, number, number];

export function rgb(r: number, g: number, b: number): RgbColor {
  return [r / 255, g / 255, b / 255] as const;
}

function encodeWinAnsiBytes(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      bytes.push(code);
    } else if (code >= 0xa0 && code <= 0xff) {
      bytes.push(code);
    } else if (code in WIN_ANSI_EXTRAS) {
      bytes.push(WIN_ANSI_EXTRAS[code]);
    } else if (code === 0x0a || code === 0x0d || code === 0x09) {
      bytes.push(0x20);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return bytes;
}

function formatPdfStringLiteral(text: string): string {
  const bytes = encodeWinAnsiBytes(text);
  let out = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out += '\\' + String.fromCharCode(b);
    } else {
      out += String.fromCharCode(b);
    }
  }
  out += ')';
  return out;
}

function stringToLatin1Bytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export class PdfDocumentBuilder {
  // A4 in points (595.28 x 841.89)
  readonly pageWidth = 595.28;
  readonly pageHeight = 841.89;

  private pages: string[][] = [];
  private currentPageIdx = -1;

  constructor() {
    this.addPage();
  }

  addPage(): number {
    this.pages.push([]);
    this.currentPageIdx = this.pages.length - 1;
    return this.currentPageIdx;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  get currentPageNumber(): number {
    return this.currentPageIdx + 1;
  }

  setPage(index: number): void {
    if (index >= 0 && index < this.pages.length) {
      this.currentPageIdx = index;
    }
  }

  private pushOp(op: string): void {
    this.pages[this.currentPageIdx].push(op);
  }

  private toPdfY(topY: number): number {
    return this.pageHeight - topY;
  }

  drawRect(
    x: number,
    topY: number,
    width: number,
    height: number,
    options: { fill?: RgbColor; stroke?: RgbColor; lineWidth?: number } = {},
  ): void {
    const y = this.pageHeight - topY - height;
    const ops: string[] = ['q'];
    if (options.fill) {
      ops.push(`${options.fill[0].toFixed(3)} ${options.fill[1].toFixed(3)} ${options.fill[2].toFixed(3)} rg`);
    }
    if (options.stroke) {
      ops.push(`${options.stroke[0].toFixed(3)} ${options.stroke[1].toFixed(3)} ${options.stroke[2].toFixed(3)} RG`);
      ops.push(`${(options.lineWidth ?? 0.75).toFixed(2)} w`);
    }
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re`);
    if (options.fill && options.stroke) {
      ops.push('B');
    } else if (options.fill) {
      ops.push('f');
    } else if (options.stroke) {
      ops.push('S');
    }
    ops.push('Q');
    this.pushOp(ops.join('\n'));
  }

  drawLine(
    x1: number,
    topY1: number,
    x2: number,
    topY2: number,
    color: RgbColor,
    lineWidth = 0.75,
  ): void {
    const y1 = this.toPdfY(topY1);
    const y2 = this.toPdfY(topY2);
    this.pushOp(
      `q\n${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} RG\n${lineWidth.toFixed(2)} w\n${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S\nQ`,
    );
  }

  drawText(
    text: string,
    x: number,
    topBaselineY: number,
    options: {
      size?: number;
      bold?: boolean;
      color?: RgbColor;
      align?: 'left' | 'right' | 'center';
    } = {},
  ): void {
    const size = options.size ?? 10;
    const fontKey = options.bold ? '/F2' : '/F1';
    const color = options.color ?? rgb(20, 26, 34);
    const align = options.align ?? 'left';

    let drawX = x;
    if (align !== 'left') {
      const approxWidth = this.estimateTextWidth(text, size, Boolean(options.bold));
      if (align === 'right') drawX = x - approxWidth;
      if (align === 'center') drawX = x - approxWidth / 2;
    }

    const pdfY = this.toPdfY(topBaselineY);
    this.pushOp(
      `BT\n${fontKey} ${size.toFixed(1)} Tf\n${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} rg\n1 0 0 1 ${drawX.toFixed(2)} ${pdfY.toFixed(2)} Tm\n${formatPdfStringLiteral(text)} Tj\nET`,
    );
  }

  /**
   * Conservative average character width estimation for Helvetica / Helvetica-Bold.
   */
  estimateTextWidth(text: string, size: number, bold = false): number {
    const factor = bold ? 0.56 : 0.51;
    let units = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if ('ilI.,:;|! '.includes(ch)) {
        units += 0.28;
      } else if ('mwMW@'.includes(ch)) {
        units += 0.82;
      } else {
        units += factor;
      }
    }
    return units * size;
  }

  wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
    const paragraphs = text.split(/\r?\n/);
    const lines: string[] = [];

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        lines.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (this.estimateTextWidth(candidate, size, bold) <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }

    return lines;
  }

  build(): Uint8Array {
    // Object IDs:
    // 1: Catalog
    // 2: Pages
    // 3: Helvetica (/F1)
    // 4: Helvetica-Bold (/F2)
    // 5..4+2N: pairs of (Page object, Content stream)
    const totalObjects = 4 + this.pages.length * 2;
    const objects: string[] = Array.from({ length: totalObjects + 1 }, () => '');

    objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';

    const pageRefs: string[] = [];
    for (let i = 0; i < this.pages.length; i++) {
      const pageObjId = 5 + i * 2;
      const contentObjId = pageObjId + 1;
      pageRefs.push(`${pageObjId} 0 R`);

      const streamBody = this.pages[i].join('\n');
      objects[pageObjId] =
        `${pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth.toFixed(2)} ${this.pageHeight.toFixed(2)}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\n` +
        `endobj\n`;

      objects[contentObjId] =
        `${contentObjId} 0 obj\n` +
        `<< /Length ${streamBody.length} >>\n` +
        `stream\n${streamBody}\nendstream\nendobj\n`;
    }

    objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${this.pages.length} >>\nendobj\n`;
    objects[3] =
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n';
    objects[4] =
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n';

    const chunks: Uint8Array[] = [];
    const offsets: number[] = Array.from({ length: totalObjects + 1 }, () => 0);
    let byteOffset = 0;

    const pushString = (s: string) => {
      const bytes = stringToLatin1Bytes(s);
      chunks.push(bytes);
      byteOffset += bytes.length;
    };

    pushString('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    for (let id = 1; id <= totalObjects; id++) {
      offsets[id] = byteOffset;
      pushString(objects[id]);
    }

    const xrefOffset = byteOffset;
    pushString(`xref\n0 ${totalObjects + 1}\n`);
    pushString('0000000000 65535 f \n');
    for (let id = 1; id <= totalObjects; id++) {
      pushString(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    }

    pushString(
      `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
    );

    const totalBytes = chunks.reduce((acc, c) => acc + c.length, 0);
    const result = new Uint8Array(totalBytes);
    let cursor = 0;
    for (const chunk of chunks) {
      result.set(chunk, cursor);
      cursor += chunk.length;
    }
    return result;
  }
}
