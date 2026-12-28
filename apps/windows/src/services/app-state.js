"use strict";

const { isAllowedForRefresh } = require("./safe-refresh");
const {
  accountIDFromToken,
  completeOAuthCallback,
  planNameFromToken,
  subscriptionRenewalAtFromToken
} = require("./oauth");
const { parseManualResetDetails, parseUsagePayload } = require("./usage-parser");

const USAGE_ENDPOINT = "https://chatgpt.com/backend-api/wham/usage";

class ReadyCheckState {
  constructor(prefs, options = {}) {
    this.prefs = prefs;
    this.tokenStore = options.tokenStore || null;
    this.oauthClient = options.oauthClient || null;
    this.usageClient = options.usageClient || null;
    this.appServerClient = options.appServerClient || null;
    this.historyStore = options.historyStore || null;
    this.oauthSession = null;
    this.connected = false;
    this.accountEmail = null;
    this.lastRefreshAt = null;
    this.isRefreshing = false;
    this.status = "notConnected";
    this.quota = buildUnavailableQuota();
    this.owner = null;
    this.quotaHistory = [];
    this.lastSupplementalRefreshAt = null;
    this.supplementalRefreshIntervalMs = 15 * 60 * 1000;
  }

  snapshot() {
    return {
      prefs: this.prefs,
      connected: this.connected,
      accountEmail: this.accountEmail,
      authorizing:Boolean(this.oauthSession), lastAttemptAt:this.lastAttemptAt,
      lastRefreshAt: this.lastRefreshAt,
      isRefreshing: this.isRefreshing,
      status: this.status,
      quota: this.quota,
      quotaHistory: this.quotaHistory,
      recoveryAction: recoveryActionForStatus(this.status, this.connected),
      safeRefresh: {
        endpoint: USAGE_ENDPOINT,
        allowed: isAllowedForRefresh(USAGE_ENDPOINT)
      }
    };
  }

  async reloadConnectionStatus() {
    if (!this.tokenStore) {
      this.applyToken(null);
      this.status = "notConnected";
      return this.snapshot();
    }

    try {
      const token = await this.tokenStore.loadToken();
      this.applyToken(token);
      this.status = this.oauthSession?"authorizing":token ? "connected" : "notConnected";
    } catch (_error) {
      this.applyToken(null);
      this.status = "tokenStorageUnavailable";
    }

    return this.snapshot();
  }

  updatePrefs(prefs) {
    this.prefs = prefs;
    return this.snapshot();
  }

  beginOAuth() {
    if (!this.oauthClient) {
      throw new Error("OAuth client is not configured.");
    }

    this.oauthSession = this.oauthClient.makeAuthorizationSession();
    this.status = "authorizing";
    return {
      authorizationURL: this.oauthSession.authorizationURL,
      snapshot: this.snapshot()
    };
  }

  async completeOAuth(callbackURL) {
    if (!this.tokenStore || !this.oauthClient) {
      throw new Error("OAuth storage is not configured.");
    }
    if (!this.oauthSession) {
      throw new Error("OAuth session is not active.");
    }

    const session=this.oauthSession;
    if(this.exchanging)throw Error("Busy");
    this.exchanging=true;
    let token;
    try {token=await completeOAuthCallback(callbackURL,session,this.oauthClient);}
    finally {this.exchanging=false;}
    if(session!==this.oauthSession)throw Error("Cancelled");
    await this.tokenStore.saveToken(token);
    this.oauthSession = null;
    this.applyToken(token);
    this.status = "connected";
    return this.snapshot();
  }

  async disconnect() {
    if (this.tokenStore) {
      await this.tokenStore.removeToken();
    }
    this.oauthSession = null;
    this.applyToken(null);
    this.status = "notConnected";
    this.quota = buildUnavailableQuota();
    return this.snapshot();
  }

  async refresh(options = {}) {
    this.isRefreshing = true;

    if (!isAllowedForRefresh(USAGE_ENDPOINT)) {
      this.status = "unsafeEndpoint";
      this.isRefreshing = false;
      return this.snapshot();
    }

    await this.reloadConnectionStatus();
    this.lastAttemptAt = new Date().toISOString();
    if (this.connected) {
      await this.refreshConnectedQuota(
        new Date(this.lastAttemptAt),
        Boolean(options.forceSupplemental)
      );
    } else {
      this.quota = buildUnavailableQuota();
    }
    this.isRefreshing = false;
    return this.snapshot();
  }

  applyToken(token) {
    this.resetAccount=token && (token.accountID || accountIDFromToken(token.accessToken));
    const identity = this.resetAccount || token?.email;
    const owner = identity ? require("node:crypto").createHash("sha256").update(identity).digest("hex") : null;
    if (owner !== this.owner) {
      this.owner = owner;
      this.quota = buildUnavailableQuota();
      this.lastRefreshAt = this.lastSupplementalRefreshAt = this.lastAttemptAt = null;
      this.historyStore?.setAccount(owner);
      this.quotaHistory = owner && this.historyStore ? this.historyStore.load() : [];
    }
    this.connected = Boolean(token);
    this.accountEmail = token ? token.email || null : null;
  }

  preserveKnownManualResetExpirations(expirations, now = new Date()) {
    const verifiedFutureExpirations = (Array.isArray(expirations) ? expirations : [])
      .filter((value) => new Date(value).getTime() > now.getTime())
      .sort();
    if (this.status !== "available" || verifiedFutureExpirations.length === 0) {
      return this.snapshot();
    }
    this.quota = preserveManualResetDetails(this.quota, {
      manualResetCount: verifiedFutureExpirations.length,
      manualResetExpiresAt: verifiedFutureExpirations[0],
      manualResetExpirations: verifiedFutureExpirations,
      tokenUsage: null
    }, now);
    return this.snapshot();
  }

  async refreshConnectedQuota(refreshedAt, forceSupplemental) {
    if (!this.tokenStore || !this.oauthClient) {
      this.status = "usageUnavailable";
      this.quota = buildUnavailableQuota();
      return;
    }

    let owner = this.owner;
    let token = await this.tokenStore.loadToken();
    if (owner!==this.owner) return;
    if (!token) {
      this.status = "notConnected";
      this.quota = buildUnavailableQuota();
      return;
    }

    if (new Date(token.expiresAt).getTime() <= refreshedAt.getTime()) {
      try {
        token = await this.oauthClient.refreshToken(token.refreshToken);
        if (owner!==this.owner) return;
        await this.tokenStore.saveToken(token);
        if (owner!==this.owner) return;
        this.applyToken(token);
        owner = this.owner;
      } catch (_error) {
        if(owner!==this.owner)return;
        this.connected=false;
        this.status = "tokenRefreshFailed";
        this.quota = buildUnavailableQuota();
        return;
      }
    }

    const shouldRefreshSupplemental = this.shouldRefreshSupplemental(
      refreshedAt,
      forceSupplemental
    );
    const officialQuota = await this.fetchOfficialQuota(token, refreshedAt);
    if (owner!==this.owner) return;
    if (officialQuota?.windows?.length && !this.usageClient) {
      this.lastRefreshAt=refreshedAt.toISOString();
      this.status = "available";
      this.quota = preserveManualResetDetails(officialQuota, this.quota, refreshedAt);
      if (this.historyStore && this.owner) {
        this.quotaHistory = this.historyStore.record(this.quota, refreshedAt);
      }
      return;
    }

    if (!this.usageClient) {
      this.status = "usageUnavailable";
      this.quota = buildUnavailableQuota();
      return;
    }

    const accountID = token.accountID || accountIDFromToken(token.accessToken);
    if (!accountID) {
      this.status = "accountIdUnavailable";
      this.quota = buildUnavailableQuota();
      return;
    }

    try {
      const payload = await this.usageClient.fetchUsage(token.accessToken, accountID);
      const windows = parseUsagePayload(payload, refreshedAt);
      for(const extra of officialQuota?.windows||[]){
        if(!["codex-primary","codex-secondary"].includes(extra.id)&&!windows.some(w=>w.id===extra.id))windows.push(extra);
      }
      const resetDetails = parseManualResetDetails(payload);
      const resetCreditDetails = shouldRefreshSupplemental
        ? await this.fetchResetCreditDetails(token.accessToken, accountID)
        : { manualResetCount: null, manualResetExpirations: [] };
      if (owner!==this.owner) return;
      const manualResetExpirations = resetCreditDetails.manualResetExpirations.length > 0
        ? resetCreditDetails.manualResetExpirations
        : resetDetails.manualResetExpirations.length ? resetDetails.manualResetExpirations : officialQuota?.manualResetExpirations || [];
      this.status = "available";
      this.lastRefreshAt=refreshedAt.toISOString();
      this.quota = preserveManualResetDetails({
        provider: "Codex",
        plan: planNameFromToken(token.idToken),
        subscriptionRenewalAt: subscriptionRenewalAtFromToken(token.idToken),
        manualResetCount: resetCreditDetails.manualResetCount ?? resetDetails.manualResetCount ?? officialQuota?.manualResetCount ?? null,
        manualResetExpiresAt: manualResetExpirations[0] || null,
        manualResetExpirations,
        creditBalance: resetDetails.creditBalance,
        creditsUnlimited: resetDetails.creditsUnlimited,
        source:"OAuth", allowed:payload.rate_limit?.allowed,
        tokenUsage: officialQuota?.tokenUsage ?? null,
        windows
      }, this.quota, refreshedAt);
      if (this.historyStore && this.owner) {
        this.quotaHistory = this.historyStore.record(this.quota, refreshedAt);
      }
    } catch (error) {
      if (owner!==this.owner) return;
      this.status = statusForUsageError(error);
      if(this.status==="usageUnavailable"&&officialQuota?.windows?.length){
        this.status="available";
        this.lastRefreshAt=refreshedAt.toISOString();
        this.quota=preserveManualResetDetails(officialQuota,this.quota,refreshedAt);
        if(this.historyStore&&this.owner)this.quotaHistory=this.historyStore.record(this.quota,refreshedAt);
      }else if(this.status!=="usageUnavailable"){
        this.quota=buildUnavailableQuota();
        if(this.status==="authorizationRejected")this.connected=false;
      }
    }
  }

  async fetchOfficialQuota(token, refreshedAt) {
    if (!this.appServerClient
      || (typeof this.appServerClient.readAccountSnapshot !== "function"
        && typeof this.appServerClient.readAccountSnapshots !== "function")) {
      return null;
    }

    try {
      const snapshots = typeof this.appServerClient.readAccountSnapshots === "function"
        ? await this.appServerClient.readAccountSnapshots()
        : [await this.appServerClient.readAccountSnapshot()];
      const id=token.accountID || accountIDFromToken(token.accessToken);
      const matchingSnapshots=snapshots.filter(s=>id && !s.conflictingIdentity && s.accountID===id);
      const usage=snapshots.find(s=>s.tokenUsage && !s.conflictingIdentity &&
        (id && s.accountID===id || (!id || !s.accountID) && sameAccountEmail(token.email,s.email)))?.tokenUsage;
      const snapshot = mergeAppServerSnapshots(matchingSnapshots);
      if (!snapshot) {
        return usage ? {tokenUsage:usage} : null;
      }
      const allWindows = matchingSnapshots.flatMap(s=>s.rateLimits||[]).flatMap((limit) => [
        makeOfficialWindow(limit.primary, `${limit.limitID}-primary`, "quota.window.codex.primary", limit),
        makeOfficialWindow(limit.secondary, `${limit.limitID}-secondary`, "quota.window.codex.secondary", limit)
      ].filter(Boolean));
      const windows=allWindows.filter((w,i)=>allWindows.findIndex(item=>item.id===w.id)===i);
      if (windows.length === 0) {
        return usage?{tokenUsage:usage}:null;
      }

      const defaultLimit = snapshot.rateLimits.find((limit) => limit.limitID === "codex")
        || snapshot.rateLimits[0];
      const manualResetExpirations = (snapshot.resetCredits || [])
        .filter((credit) => !credit.status || credit.status === "available")
        .map((credit) => credit.expiresAt)
        .filter(Boolean)
        .sort();
      return {
        provider: "Codex",
        plan: defaultLimit.planName || snapshot.planName || planNameFromToken(token.idToken),
        subscriptionRenewalAt: subscriptionRenewalAtFromToken(token.idToken),
        manualResetCount: snapshot.manualResetCount,
        manualResetExpiresAt: manualResetExpirations[0] || null,
        manualResetExpirations,
        creditBalance: defaultLimit.hasCredits === false ? null : defaultLimit.creditBalance,
        creditsUnlimited: defaultLimit.creditsUnlimited,
        source:"CLI", tokenUsage: usage || null,
        windows
      };
    } catch {
      return null;
    }
  }

  async fetchResetCreditDetails(accessToken, accountID) {
    if (!this.usageClient || typeof this.usageClient.fetchResetCredits !== "function") {
      return { manualResetCount: null, manualResetExpirations: [] };
    }

    try {
      return parseManualResetDetails(await this.usageClient.fetchResetCredits(accessToken, accountID));
    } catch (_error) {
      return { manualResetCount: null, manualResetExpirations: [] };
    }
  }

  shouldRefreshSupplemental(refreshedAt, force) {
    if (force || this.lastSupplementalRefreshAt === null) {
      this.lastSupplementalRefreshAt = refreshedAt.getTime();
      return true;
    }
    if (refreshedAt.getTime() - this.lastSupplementalRefreshAt < this.supplementalRefreshIntervalMs) {
      return false;
    }
    this.lastSupplementalRefreshAt = refreshedAt.getTime();
    return true;
  }
}

function preserveManualResetDetails(current, previous, refreshedAt) {
  const now = refreshedAt.getTime();
  const previousExpirations = Array.isArray(previous && previous.manualResetExpirations)
    ? previous.manualResetExpirations.filter((value) => new Date(value).getTime() > now).sort()
    : [];

  if (current.manualResetCount === 0) {
    return { ...current, tokenUsage: current.tokenUsage || previous.tokenUsage || null, manualResetExpiresAt: null, manualResetExpirations: [] };
  }
  if (current.manualResetExpirations.length > 0) {
    return { ...current, tokenUsage: current.tokenUsage || previous.tokenUsage || null };
  }
  if (Number.isInteger(current.manualResetCount) && current.manualResetCount > 0) {
    const expirations = previousExpirations.slice(0, current.manualResetCount);
    return { ...current, tokenUsage: current.tokenUsage || previous.tokenUsage || null, manualResetExpiresAt: expirations[0] || null, manualResetExpirations: expirations };
  }
  if (previousExpirations.length > 0) {
    return {
      ...current,
      tokenUsage: current.tokenUsage || previous.tokenUsage || null,
      manualResetCount: Number.isInteger(previous.manualResetCount) ? previous.manualResetCount : previousExpirations.length,
      manualResetExpiresAt: previousExpirations[0],
      manualResetExpirations: previousExpirations
    };
  }
  if (previous && previous.manualResetCount === 0) {
    return { ...current, tokenUsage: current.tokenUsage || previous.tokenUsage || null, manualResetCount: 0, manualResetExpiresAt: null, manualResetExpirations: [] };
  }
  return { ...current, tokenUsage: current.tokenUsage || previous.tokenUsage || null };
}

function mergeAppServerSnapshots(snapshots) {
  if (!Array.isArray(snapshots) || snapshots.length === 0) {
    return null;
  }
  return snapshots.slice(1).reduce((merged, candidate) => {
    const preserveExplicitZero = merged.manualResetCount === 0;
    return {
      ...merged,
      planName: merged.planName || candidate.planName || null,
      rateLimits: Array.isArray(merged.rateLimits) && merged.rateLimits.length > 0
        ? merged.rateLimits
        : candidate.rateLimits,
      manualResetCount: Number.isInteger(merged.manualResetCount)
        ? merged.manualResetCount
        : candidate.manualResetCount,
      resetCredits: preserveExplicitZero || (Array.isArray(merged.resetCredits) && merged.resetCredits.length > 0)
        ? merged.resetCredits
        : candidate.resetCredits,
      tokenUsage: merged.tokenUsage || candidate.tokenUsage || null
    };
  }, snapshots[0]);
}

function statusForUsageError(error) {
  if (error && error.code === "authorizationRejected") {
    return "authorizationRejected";
  }
  if (error && error.code === "parserUnavailable") {
    return "parserUnavailable";
  }
  return "usageUnavailable";
}

function recoveryActionForStatus(status, connected) {
  if (status === "authorizationFailed") {
    return connected ? "reconnect" : "connect";
  }
  if (status === "tokenRefreshFailed" || status === "accountIdUnavailable" || status === "authorizationRejected") {
    return "reconnect";
  }
  if (status === "parserUnavailable") {
    return "checkForUpdates";
  }
  if (!connected || status === "notConnected") {
    return "connect";
  }
  if (status === "usageUnavailable") {
    return "retry";
  }
  return "none";
}

function buildUnavailableQuota() {
  return {
    provider: "Codex",
    plan: null,
    subscriptionRenewalAt: null,
    manualResetCount: null,
    manualResetExpiresAt: null,
    manualResetExpirations: [],
    creditBalance: null,
    creditsUnlimited: null,
    tokenUsage: null,
    windows: []
  };
}

function sameAccountEmail(readyCheckEmail, appServerEmail) {
  const expected = String(readyCheckEmail || "").trim().toLowerCase();
  const actual = String(appServerEmail || "").trim().toLowerCase();
  return Boolean(expected && actual && expected === actual);
}

function makeOfficialWindow(window, id, fallbackLabelKey, limit = {}) {
  if (!window || !Number.isFinite(Number(window.usedPercent))) {
    return null;
  }
  const used = Math.min(Math.max(Number(window.usedPercent), 0), 100);
  const labelKey = officialWindowLabel(window.durationMinutes, fallbackLabelKey);
  const limitName = typeof limit.limitName === "string" ? limit.limitName.trim() : "";
  const displayLabel = labelKey === fallbackLabelKey
    && limitName
    && limitName.toLowerCase() !== String(limit.limitID || "").toLowerCase()
    ? limitName
    : null;
  return {
    id,
    labelKey,
    displayLabel,
    limitStateCode: limit.reachedStateCode || null,
    kind: "rolling",
    used,
    limit: 100,
    remaining: 100 - used,
    remainingRatio: (100 - used) / 100,
    unit: "percent",
    resetAt: window.resetsAt || null,
    confidence: "verified",
    status: "available"
  };
}

function officialWindowLabel(durationMinutes, fallback) {
  if (Number(durationMinutes) === 300) {
    return "quota.window.codex.5h";
  }
  if (Number(durationMinutes) === 10_080) {
    return "quota.window.codex.7d";
  }
  return fallback;
}

module.exports = {
  ReadyCheckState,
  makeOfficialWindow,
  mergeAppServerSnapshots,
  preserveManualResetDetails,
  recoveryActionForStatus,
  sameAccountEmail,
  statusForUsageError
};
