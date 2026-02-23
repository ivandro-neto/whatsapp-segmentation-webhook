import { MetaClient } from "../adapters/MetaClient";

export class MetaWhatsAppService {
  private client: MetaClient;

  constructor() {
    this.client = new MetaClient();
  }

  /**
   * Forwards a message from GoContact to Meta WhatsApp
   */
  async forwardToMeta(targetPhone: string, text: string): Promise<void> {
    try {
      console.log(`[MetaWhatsAppService] Forwarding message to ${targetPhone}: ${text}`);
      await this.client.sendMessageToMeta(targetPhone, text);
      console.log(`[MetaWhatsAppService] Message forwarded to Meta successfully.`);
    } catch (error: any) {
      console.error(`[MetaWhatsAppService] Error forwarding to Meta:`, error.response?.data || error.message);
      throw error;
    }
  }
}
