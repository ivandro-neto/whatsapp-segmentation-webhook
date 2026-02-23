import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoContactService } from "./services/GoContactService";
import { GoContactWebhookController } from "./controllers/GoContactWebhookController";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5612;
const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN || "e2fd23tv4uy531y2v3";

const goContactService = new GoContactService();
const goContactWebhookController = new GoContactWebhookController();

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.send("Hello, World!");
});

/**
 * Meta WhatsApp Webhook Verification
 */
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("WEBHOOK_VERIFIED");
    res.status(200).send(challenge);
  } else {
    res.status(403).send("Forbidden");
  }
});

/**
 * Meta WhatsApp Webhook Event Handler (Meta -> GoContact)
 */
app.post("/webhook", async (req, res) => {
  try {
    const body = req.body;

    if (body.object === "whatsapp_business_account") {
      for (const entry of body.entry) {
        for (const change of entry.changes) {
          if (change.field === "messages") {
            const value = change.value;
            if (value.messages) {
              for (const message of value.messages) {
                if (message.type === "text") {
                  const from = message.from;
                  const name = value.contacts?.[0]?.profile?.name || from;
                  const text = message.text.body;

                  console.log(`[Webhook] Forwarding Meta message from ${name} (${from}): ${text}`);
                  await goContactService.handleIncomingMetaMessage(from, name, text);
                }
              }
            }
          }
        }
      }
      res.status(200).send("EVENT_RECEIVED");
    } else {
      res.sendStatus(404);
    }
  } catch (error: any) {
    console.error("[Webhook] Error processing Meta webhook:", error.message);
    res.status(200).send("ERROR_BUT_ACK"); // Ack to avoid retry loops if logic error
  }
});

/**
 * GoContact Webhook Endpoint (GoContact -> Meta)
 */
app.post("/gocontact-webhook", goContactWebhookController.handleGoContactWebhook);

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  
  // Start polling for agent replies every 10 seconds
  setInterval(async () => {
    try {
      await goContactService.pollAgentReplies();
    } catch (error: any) {
      console.error("[Polling] Error in agent reply poll:", error.message);
    }
  }, 10000); 
});
