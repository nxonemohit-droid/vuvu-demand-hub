import type { WhatsAppReceipt } from "@/lib/whatsapp-receipts";

/** Provider acceptance and manual confirmation are not recipient delivery receipts. */
export function whatsappSendLabel(
  status: string,
  providerMessageId?: string | null,
  receiptStatus?: WhatsAppReceipt["status"] | null,
): string {
  if (status === "sent") {
    if (receiptStatus === "read") return "Read";
    if (receiptStatus === "delivered") return "Delivered";
    if (receiptStatus === "failed") return "Delivery failed";
    if (receiptStatus === "sent") return "Sent · delivery not confirmed";
    return providerMessageId ? "Accepted · delivery unknown" : "Manually marked sent · delivery unknown";
  }
  if (status === "pending") return "Queued";
  if (status === "failed") return "Failed";
  return "Skipped";
}