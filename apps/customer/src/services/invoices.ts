import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { api } from "@/api/client";

export async function shareOrderInvoice(orderId: string, invoiceNumber: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is not available on this device.");
  const bytes = await api.downloadOrderInvoice(orderId);
  const name = invoiceNumber.replace(/[^A-Za-z0-9-]/g, "") || "FitBazar-invoice";
  const file = new File(Paths.cache, `${name}.pdf`);
  try {
    file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Save or share invoice" });
  } finally {
    if (file.exists) file.delete();
  }
}
