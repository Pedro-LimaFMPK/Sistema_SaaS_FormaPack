/**
 * QR Code gerado no próprio navegador (no S1 vinha de api.qrserver.com, um
 * serviço externo que recebia o link da ficha). Devolve uma data URL PNG.
 */
import QRCode from "qrcode";

export async function qrDataUrl(texto: string, tamanho = 220): Promise<string> {
  return QRCode.toDataURL(texto, { width: tamanho, margin: 1, errorCorrectionLevel: "M" });
}
