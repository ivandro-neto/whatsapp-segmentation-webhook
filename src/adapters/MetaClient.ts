import axios, { type AxiosInstance } from "axios";
import { MetaMessagePayload } from "../dtos/Meta.dto";

export class MetaClient {
  private client: AxiosInstance;
  private phoneNumberId: string;
  private accessToken: string;

  constructor() {
    this.phoneNumberId = process.env.META_WA_PHONE_NUMBER_ID || "";
    this.accessToken = process.env.META_WA_ACCESS_TOKEN || "";
    const baseURL = "https://graph.facebook.com/v21.0"; // Updated to a recent version

    this.client = axios.create({
      baseURL,
      headers: {
        "Authorization": `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
    });
  }

  /**
   * Send message to Meta WhatsApp Cloud API
   */
  async sendMessageToMeta(to: string, text: string): Promise<void> {
    const payload: MetaMessagePayload = {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: {
        body: text,
      },
    };

    await this.client.post(
      `/${this.phoneNumberId}/messages`,
      payload
    );
  }
}
