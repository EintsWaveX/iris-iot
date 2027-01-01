import qrcode from "qrcode-generator";

/** A QR as an <svg> without a quiet zone: give it white room around it. */
export function qrSvg(text: string): string {
    const q = qrcode(0, "M");
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
}
