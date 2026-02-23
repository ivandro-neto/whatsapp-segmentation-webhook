import axios, { type AxiosInstance } from "axios";
import qs from "qs";
import { 
  AccessKeyResponse, 
  AuthTokenResponse,
  ClientMessagePayload, 
  DialogGroupPayload 
} from "../dtos/GoContact.dto";

export class GoContactClient {
  private client!: AxiosInstance;
  private domainUuid!: string;
  private hashKey!: string;
  private login!: string;
  private pwd!: string;
  private authToken: string | null = null;
  private phpSessId: string | null = null;
  private refreshPromise: Promise<void> | null = null;

  constructor() {
    this.domainUuid = process.env.GOCONTACT_DOMAIN_UUID || "";
    this.hashKey = process.env.GOCONTACT_HASH_KEY || "";
    this.login = process.env.GOCONTACT_LOGIN || "";
    this.pwd = process.env.GOCONTACT_PWD || "";
    const baseURL = process.env.GOCONTACT_BASE_URL || "https://gotaag.ucall.co.ao";

    this.client = axios.create({
      baseURL,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Referer": "https://gotaag.ucall.co.ao/index.php",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0"
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request Interceptor: Add token to Cookie header
    this.client.interceptors.request.use(async (config) => {
      // Avoid adding token to the auth request itself
      if (config.url === "/poll/auth/token") return config;

      if (!this.authToken) {
        if (!this.refreshPromise) {
          this.refreshPromise = this.authenticate();
        }
        await this.refreshPromise;
      }

      const cookies: string[] = [];
      if (this.phpSessId) cookies.push(`PHPSESSID=${this.phpSessId}`);
      if (this.authToken) cookies.push(`token=${this.authToken}`);
      
      if (cookies.length > 0) {
        config.headers["Cookie"] = cookies.join("; ");
      }
      
      console.log(`[GoContactClient] Request: ${config.method?.toUpperCase()} ${config.url}`);
      
      return config;
    });

    // Response Interceptor: Handle 401 errors
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;

        if (error.response?.status === 401 && !originalRequest._retry) {
          console.log("[GoContactClient] Received 401. Attempting token refresh...");
          originalRequest._retry = true;
          this.authToken = null; // Clear invalid token
          
          if (!this.refreshPromise) {
            this.refreshPromise = this.authenticate();
          }
          
          try {
            await this.refreshPromise;
            if (this.authToken) {
              const cookies: string[] = [];
              if (this.phpSessId) cookies.push(`PHPSESSID=${this.phpSessId}`);
              cookies.push(`token=${this.authToken}`);
              originalRequest.headers["Cookie"] = cookies.join("; ");
              return this.client(originalRequest);
            }
          } catch (authError) {
            console.error("[GoContactClient] Token refresh failed:", authError);
            return Promise.reject(authError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * 0️⃣ Authenticate to get Token
   */
  async authenticate(): Promise<void> {
    try {
      console.log("[GoContactClient] Fetching new auth token...");
      const auth = Buffer.from(`${this.login}:${this.pwd}`).toString("base64");
      
      const response = await axios.post<AuthTokenResponse>(
        `${this.client.defaults.baseURL}/poll/auth/token`,
        {},
        {
          headers: {
            "Authorization": `Basic ${auth}`,
            "Accept": "application/json",
          },
        }
      );

      // Extract PHPSESSID if present
      const setCookies = response.headers["set-cookie"];
      if (setCookies) {
        const phpSessMatch = setCookies.find(c => c.includes("PHPSESSID="));
        if (phpSessMatch) {
          this.phpSessId = phpSessMatch.split(";")[0].split("=")[1];
          console.log("[GoContactClient] Captured PHPSESSID.");
        }
      }

      this.authToken = response.data.token;
      console.log("[GoContactClient] Authenticated successfully. Token obtained.");
    } catch (error: any) {
      console.error("[GoContactClient] Authentication failed:", error.response?.data || error.message);
      this.authToken = null;
      throw error;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * 1️⃣ Get Access Key
   */
  async getAccessKey(): Promise<string> {
    const payload = qs.stringify({
      domainUuid: this.domainUuid,
      hashKey: this.hashKey,
    });

    const response = await this.client.post<AccessKeyResponse>(
      "/poll/new-webchat-service/plugin/access-key",
      payload
    );

    return response.data.accessKey;
  }

  /**
   * 2️⃣ Create Dialog Group
   */
  async createDialogGroup(accessKey: string, data: DialogGroupPayload): Promise<any> {
    const payloadData = {
      originPath: "/",
      "loginFields[0][label]": "Nome",
      "loginFields[0][field]": "contact",
      "loginFields[0][searchable]": "false",
      "loginFields[0][require]": "true",
      "loginFields[0][extrafieldlabel]": "Contact Name",
      "loginFields[0][isExtraField]": "false",
      "loginFields[0][value]": data.loginFields.name,
      
      "loginFields[1][label]": "Telemóvel",
      "loginFields[1][field]": "first_phone",
      "loginFields[1][searchable]": "true",
      "loginFields[1][require]": "true",
      "loginFields[1][extrafieldlabel]": "1st phone",
      "loginFields[1][isExtraField]": "false",
      "loginFields[1][value]": data.loginFields.phone,
      
      "loginFields[2][label]": "Email",
      "loginFields[2][field]": "email",
      "loginFields[2][searchable]": "false",
      "loginFields[2][require]": "true",
      "loginFields[2][extrafieldlabel]": "Email",
      "loginFields[2][isExtraField]": "false",
      "loginFields[2][value]": data.loginFields.email,
      
      language: data.language,
    };

    const payload = qs.stringify(payloadData, { encode: false });
    

    const res = await this.client.post(
      `/poll/new-webchat-service/plugin/${accessKey}/new-dialog-group`,
      payload
    );

    console.log("[GoContactClient] Dialog group created response:", res.data);
    return res.data;
  }

  /**
   * 3️⃣ Join Conversation (JOIN)
   */
  async joinConversation(accessKey: string): Promise<any> {
    const payload: ClientMessagePayload = {
      "episodeObj[usertype]": "CLIENT",
      "episodeObj[msgtype]": "JOIN",
      "episodeObj[msg]": "",
      "episodeObj[options]": "",
      "episodeObj[optionstype]": "",
      "episodeObj[rating]": "",
      "episodeObj[file]": "",
      "episodeObj[timestamp]": Date.now(),
      "episodeObj[uuid]": "",
      "episodeObj[status]": "",
    };

    return await this.client.post(
      `/poll/new-webchat-service/plugin/${accessKey}/client-message`,
      qs.stringify(payload)
    );
  }

  /**
   * 4️⃣ Send Message (MSG)
   */
  async sendMessage(accessKey: string, displayName: string, message: string): Promise<any> {
    const payload: ClientMessagePayload = {
      "episodeObj[usertype]": "CLIENT",
      "episodeObj[displayname]": displayName,
      "episodeObj[msgtype]": "MSG",
      "episodeObj[msg]": message,
      "episodeObj[options]": "",
      "episodeObj[optionstype]": "",
      "episodeObj[rating]": "",
      "episodeObj[file]": "",
      "episodeObj[timestamp]": Date.now(),
      "episodeObj[uuid]": "",
      "episodeObj[status]": "",
    };

    return await this.client.post(
      `/poll/new-webchat-service/plugin/${accessKey}/client-message`,
      qs.stringify(payload)
    );
  }

  /**
   * 5️⃣ Check if conversation is closed
   */
  async isConversationClosed(dialogGroupId: string): Promise<boolean> {
    try {
      const response = await this.client.get(
        `/poll/new-webchat-service/dialogGroupToHTML/${this.domainUuid}/${dialogGroupId}/en`
      );

      const html = response.data?.html || "";
      return html.includes("Chat Status - CLOSED");
    } catch (error: any) {
      console.error(`[GoContactClient] Error checking conversation status:`, error.message);
      // If we can't check, assume it's NOT closed to avoid creating duplicate chats in edge cases
      return false;
    }
  }

  /**
   * 6️⃣ Get Conversation Dialogs
   */
  async getDialogs(dialogGroupId: string): Promise<any> {
    try {
      const response = await this.client.get(
        `/poll/new-webchat-service/dialogs/${dialogGroupId}`,
        {
          params: {
            userId: "7315", // Restored userId as it's present in user's successful request
            numEpisodes: 50,
          },
        },
      );

      return response.data;
    } catch (error: any) {
      console.error(`[GoContactClient] Error fetching dialogs for ${dialogGroupId}:`, {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      throw error;
    }
  }
}
