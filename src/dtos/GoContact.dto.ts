export interface AccessKeyResponse {
  accessKey: string;
}

export interface AuthTokenResponse {
  success: boolean;
  message: string;
  token: string;
  expire_timestamp: number;
  expire_in: number;
  refreshToken: string;
}

export interface DialogGroupPayload {
  originPath: string;
  loginFields: {
    name: string;
    phone: string;
    email: string;
  };
  language: string;
}

export interface DialogGroupResponse {
  success: boolean;
  dialogGroupUuid: string;
  dialogGroupId: string;
  contactId: number;
}

export interface DialogGroupStatusResponse {
  success: boolean;
  html: string;
}

export interface Episode {
  usertype: "CLIENT" | "AGENT";
  displayname: string;
  msgtype: string;
  msg: string;
  timestamp: string;
  uuid: string;
  ispublic: boolean;
  user_id?: string;
}

export interface DialogsResponse {
  success: boolean;
  data: {
    info: {
      status: "OPEN" | "CLOSED";
      webchat_dialog: Episode;
    };
    episodes: Episode[];
  };
}

export interface SessionInfo {
  accessKey: string;
  dialogGroupUuid: string;
  dialogGroupId: string;
  lastInteraction: number;
  lastDeliveredUuid?: string;
  lastDeliveredTimestamp?: string;
}

export interface ClientMessagePayload {
  "episodeObj[usertype]": "CLIENT";
  "episodeObj[msgtype]": "JOIN" | "MSG";
  "episodeObj[msg]": string;
  "episodeObj[options]": string;
  "episodeObj[optionstype]": string;
  "episodeObj[rating]": string;
  "episodeObj[file]": string;
  "episodeObj[timestamp]": number;
  "episodeObj[uuid]": string;
  "episodeObj[status]": string;
  "episodeObj[displayname]"?: string;
}

export interface GoContactWebhookPayload {
  accessKey: string;
  message?: string;
  type?: string;
  timestamp: number;
  // Add other fields as discovered from scraping if necessary
}
