import { GoContactClient } from "../adapters/GoContactClient";
import { DialogGroupPayload, SessionInfo, DialogsResponse, Episode } from "../dtos/GoContact.dto";
import { MetaWhatsAppService } from "./MetaMessagingService";

export class GoContactService {
  private client: GoContactClient;
  private metaService: MetaWhatsAppService;
  private sessions: Record<string, SessionInfo> = {};

  constructor() {
    this.client = new GoContactClient();
    this.metaService = new MetaWhatsAppService();
  }

  /**
   * Orchestrates the GoContact flow to send a client message
   * 1. Check for existing session
   * 2. If session exists, check if conversation is closed
   * 3. If not closed, reuse session info
   * 4. Otherwise, perform full creation flow
   */
  async handleIncomingMetaMessage(
    senderPhone: string, 
    senderName: string, 
    messageText: string
  ): Promise<void> {
    try {
      let session = this.sessions[senderPhone];
      let shouldCreateNew = true;

      if (session) {
        console.log(`[GoContactService] Existing session found for ${senderPhone}. Checking status...`);
        const isClosed = await this.client.isConversationClosed(session.dialogGroupId);
        
        if (!isClosed) {
          console.log(`[GoContactService] Session ${session.dialogGroupId} is still OPEN. Reusing it.`);
          shouldCreateNew = false;
        } else {
          console.log(`[GoContactService] Session ${session.dialogGroupId} is CLOSED. Creating new.`);
        }
      }

      let accessKey = session?.accessKey;
      let dialogGroupId = session?.dialogGroupId;

      if (shouldCreateNew) {
        // 1. Get Access Key
        accessKey = await this.client.getAccessKey();
        console.log(`[GoContactService] Obtained new accessKey: ${accessKey}`);

        // 2. Create Dialog Group
        const dialogData: DialogGroupPayload = {
          originPath: "/",
          loginFields: {
            name: senderName,
            phone: senderPhone,
            email: `${senderPhone}@whatsapp.example.com`,
          },
          language: "pt",
        };
        
        const dialogRes = await this.client.createDialogGroup(accessKey, dialogData);
        dialogGroupId = dialogRes.dialogGroupId;
        console.log(`[GoContactService] New dialog group created: ${dialogGroupId}`);

        // 3. Join Conversation
        await this.client.joinConversation(accessKey);
        console.log(`[GoContactService] Joined new conversation ${accessKey}`);

        // Update session
        this.sessions[senderPhone] = {
          accessKey,
          dialogGroupUuid: dialogRes.dialogGroupUuid,
          dialogGroupId,
          lastInteraction: Date.now(),
          // Initialize tracking to current state to avoid sending historical messages
          lastDeliveredUuid: undefined, 
          lastDeliveredTimestamp: undefined,
        };
      }

      // 4. Send Message
      await this.client.sendMessage(accessKey, senderName, messageText);
      console.log(`[GoContactService] Message sent to GoContact for ${accessKey}`);

      // Refresh last interaction timestamp
      if (this.sessions[senderPhone]) {
        this.sessions[senderPhone].lastInteraction = Date.now();
      }

    } catch (error: any) {
      const errorData = error.response?.data;
      console.error(`[GoContactService] Error in flow:`, JSON.stringify(errorData || error.message, null, 2));
      throw error;
    }
  }

  /**
   * Polls GoContact for agent replies for all active sessions
   */
  async pollAgentReplies(): Promise<void> {
    const phones = Object.keys(this.sessions);
    if (phones.length === 0) return;

    console.log(`[GoContactService] Polling agent replies for ${phones.length} active sessions...`);

    for (const phone of phones) {
      const session = this.sessions[phone];
      try {
        const dialogs: DialogsResponse = await this.client.getDialogs(session.dialogGroupUuid);
        console.log(`[GoContactService] Polling ${phone} success: ${dialogs.success}, status: ${dialogs.data?.info?.status}`);
        
        if (!dialogs.data) {
          console.log(`[GoContactService] No data for ${phone}`);
          continue;
        }

        const { info, episodes } = dialogs.data;

        // Log the status for debugging
        if (info.status !== "OPEN") {
          console.log(`[GoContactService] Session for ${phone} status is: ${info.status}. Proceeding with message check.`);
        }

        // Logic to find the latest agent message
        let latestAgentMsg: Episode | undefined;

        const latestInInfo = info.webchat_dialog;
        if (
          latestInInfo && 
          latestInInfo.usertype === "AGENT" && 
          latestInInfo.msgtype === "MSG" && 
          latestInInfo.ispublic === true && 
          latestInInfo.msg
        ) {
          latestAgentMsg = latestInInfo;
        } else {
          // Fallback scan
          for (let i = episodes.length - 1; i >= 0; i--) {
            const ep = episodes[i];
            if (
              ep.usertype === "AGENT" && 
              ep.msgtype === "MSG" && 
              ep.ispublic === true && 
              ep.msg
            ) {
              latestAgentMsg = ep;
              break;
            }
          }
        }

        if (latestAgentMsg) {
          const isUuidDiff = latestAgentMsg.uuid !== session.lastDeliveredUuid;
          const isTimeDiff = latestAgentMsg.timestamp !== session.lastDeliveredTimestamp;
          const isNew = isUuidDiff && isTimeDiff;
          
          console.log(`[GoContactService] Latest agent msg for ${phone}: "${latestAgentMsg.msg}" (UUID: ${latestAgentMsg.uuid}, Time: ${latestAgentMsg.timestamp})`);
          console.log(`[GoContactService] Session tracking: lastUuid=${session.lastDeliveredUuid}, lastTime=${session.lastDeliveredTimestamp}`);
          console.log(`[GoContactService] Deduplication: isUuidDiff=${isUuidDiff}, isTimeDiff=${isTimeDiff} => isNew=${isNew}`);

          if (isNew) {
            console.log(`[GoContactService] FORWARDING to Meta: ${latestAgentMsg.msg}`);
            await this.metaService.forwardToMeta(phone, latestAgentMsg.msg);
            
            // Update tracking
            session.lastDeliveredUuid = latestAgentMsg.uuid;
            session.lastDeliveredTimestamp = latestAgentMsg.timestamp;
            session.lastInteraction = Date.now();
          } else {
            console.log(`[GoContactService] Message already delivered, skipping.`);
          }
        } else {
          console.log(`[GoContactService] No agent message found in dialogs for ${phone}.`);
        }
        
      } catch (error: any) {
        console.error(`[GoContactService] Error polling replies for ${phone}:`, error.message);
      }
    }
  }
}
