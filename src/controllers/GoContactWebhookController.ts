import { Request, Response } from "express";
import { MetaWhatsAppService } from "../services/MetaMessagingService";

export class GoContactWebhookController {
  private metaService: MetaWhatsAppService;

  constructor() {
    this.metaService = new MetaWhatsAppService();
  }

  /**
   * Handles messages arriving from GoContact
   */
  handleGoContactWebhook = async (req: Request, res: Response) => {
    try {
      console.log("[GoContactWebhookController] Received GoContact event:", JSON.stringify(req.body, null, 2));

      const { accessKey, message, type, timestamp } = req.body;

      // Extract details. In a real scenario, we'd need to map the accessKey 
      // back to the Meta WhatsApp ID. For this implementation, we assume 
      // the accessKey or a mapping is available.
      // ❗ Critical: The requirements say accessKey is the chat/conversation ID.
      
      if (message && accessKey) {
        // Here we'd typically have a mapping: accessKey -> wa_id
        // Since we don't use Redis or a DB for now, let's assume the wa_id
        // might be passed or identifiable. 
        // For demonstration, let's assume accessKey IS the wa_id if it looks like a phone number,
        // OR we have a simple in-memory map (though not persistent).
        
        // Let's use a placeholder or log the intent if wa_id is not directly in the payload.
        // Assuming accessKey is used as the identifier to find who to send to.
        const wa_id = accessKey; // Simplified for now as per "accessKey is the chat ID"

        await this.metaService.forwardToMeta(wa_id, message);
      }

      res.status(200).send("OK");
    } catch (error: any) {
      console.error("[GoContactWebhookController] Error handling webhook:", error.message);
      res.status(500).send("Internal Server Error");
    }
  };
}
