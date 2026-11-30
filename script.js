
"use strict";

/* =========================================================
   ARTIFACT 06
   PUBLIC-KEY AUTHENTICATION & IDENTITY VERIFICATION
   Educational browser-based cryptography simulator
   ========================================================= */

const $ = (id) => document.getElementById(id);

const TEAM = [
  { id: "A6-001", name: "Kaifa Shareef", roll: "BSM-23-26", initials: "KS" },
  { id: "A6-002", name: "Hadisa Mariyum", roll: "BSM-23-18", initials: "HM" },
  { id: "A6-003", name: "Kainat Aslam", roll: "BSM-23-36", initials: "KA" }
];

const CHALLENGE_LIFETIME = 90000;

const state = {
  users: [],
  challenges: new Map(),
  audit: [],
  challengeCount: 0,
  verifiedCount: 0,
  rejectedCount: 0,
  currentChallenge: null,
  labKey: null,
  labSignature: null,
  activityChart: null,
  outcomeChart: null,
  sessionId: createId("SESSION")
};

function createId(prefix = "ID") {
  return prefix + "-" + crypto.randomUUID().slice(0, 12).toUpperCase();
}

function timestamp() {
  return new Date().toLocaleString();
}

function base64(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function randomChallenge() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return hex(bytes);
}

async function fingerprint(publicKey) {
  const raw = await crypto.subtle.exportKey("raw", publicKey);
  const digest = await crypto.subtle.digest("SHA-256", raw);
  return hex(digest);
}

function canonicalMessage(challenge) {
  return JSON.stringify({
    domain: challenge.domain,
    account: challenge.accountId,
    session: challenge.sessionId,
    challenge: challenge.randomValue
  });
}

function notify(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3200);
}

function updateStep(step) {
  for (let i = 1; i <= 4; i++) {
    $("step" + i).classList.toggle("active", i <= step);
  }
}

function showResult(type, title, message) {
  const box = $("verificationResult");

  box.className = "verification-result " + type;

  box.innerHTML = `
    <div class="result-symbol">${type === "success" ? "✓" : type === "error" ? "✕" : "⌑"}</div>
    <div>
      <strong>${title}</strong>
      <p>${message}</p>
    </div>
  `;
}

/* =========================================================
   CRYPTOGRAPHIC KEY MANAGEMENT
   ========================================================= */

async function createKeyPair() {
  if (!crypto.subtle) {
    throw new Error("Web Crypto API is unavailable. Use HTTPS or localhost.");
  }

  if (!crypto.subtle.generateKey) {
    throw new Error("Cryptographic key generation is unsupported.");
  }

  return crypto.subtle.generateKey(
    { name: "Ed25519" },
    false,
    ["sign", "verify"]
  );
}

async function initializeUsers() {
  const select = $("accountSelect");
  select.innerHTML = '<option value="">Generating cryptographic identities...</option>';

  try {
    for (const member of TEAM) {
      const pair = await createKeyPair();

      const user = {
        ...member,
        keyId: createId("KEY"),
        keyPair: pair,
        fingerprint: await fingerprint(pair.publicKey),
        status: "ACTIVE",
        createdAt: timestamp()
      };

      state.users.push(user);
    }

    populateAccountSelect();
    renderRegistry();
    updateDashboard();

    addAudit(
      "SYSTEM",
      "INITIALIZATION",
      "SUCCESS",
      "TEAM_KEYS_CREATED"
    );

    notify("Three cryptographic identities initialized.");

  } catch (error) {
    console.error(error);

    showResult(
      "error",
      "Cryptography unavailable",
      error.message
    );

    notify("Unable to initialize cryptographic keys.");
  }
}

function populateAccountSelect() {
  const select = $("accountSelect");
  const selected = select.value;

  select.innerHTML = "";

  state.users.forEach(user => {
    const option = document.createElement("option");
    option.value = user.id;
    option.textContent = `${user.name} · ${user.roll} (${user.status})`;
    option.disabled = user.status !== "ACTIVE";
    select.appendChild(option);
  });

  if (state.users.some(user => user.id === selected && user.status === "ACTIVE")) {
    select.value = selected;
  }
}

function selectedUser() {
  return state.users.find(
    user => user.id === $("accountSelect").value
  );
}

/* =========================================================
   AUDIT SYSTEM
   ========================================================= */

function addAudit(account, event, outcome, reason) {
  const record = {
    id: createId("EVT"),
    timestamp: timestamp(),
    account,
    event,
    outcome,
    reason
  };

  state.audit.unshift(record);

  if (state.audit.length > 300) {
    state.audit.length = 300;
  }

  renderAudit();
  renderRecentEvents();
  updateDashboard();
}

function recordAttempt(account, success, event, reason) {
  if (success) {
    state.verifiedCount++;
  } else {
    state.rejectedCount++;
  }

  addAudit(
    account,
    event,
    success ? "SUCCESS" : "REJECTED",
    reason
  );
}

/* =========================================================
   CHALLENGE GENERATION
   ========================================================= */

function resetAuthentication() {
  state.currentChallenge = null;

  $("challengeValue").textContent = "No challenge generated";
  $("challengeState").textContent = "WAITING";
  $("challengeStatus").textContent = "NOT ISSUED";
  $("challengeExpiry").textContent = "--";
  $("signatureOutput").value = "";
  $("signBtn").disabled = true;
  $("verifyBtn").disabled = true;
  $("sessionContext").value = createId("SESSION");

  $("expiryProgress").style.width = "100%";

  updateStep(1);

  showResult(
    "",
    "Awaiting verification",
    "Generate and sign a challenge to begin."
  );
}

function issueChallenge() {
  const user = selectedUser();

  if (!user) {
    notify("Select a valid account first.");
    return;
  }

  if (user.status !== "ACTIVE") {
    notify("This public key has been revoked.");
    return;
  }

  const domain = $("serviceContext").value.trim();

  if (!domain || domain.length > 80) {
    notify("Enter a valid service context.");
    return;
  }

  const challenge = {
    id: createId("CH"),
    accountId: user.id,
    sessionId: $("sessionContext").value,
    domain,
    randomValue: randomChallenge(),
    issuedAt: Date.now(),
    expiresAt: Date.now() + CHALLENGE_LIFETIME,
    consumed: false,
    status: "ISSUED"
  };

  state.challenges.set(challenge.id, challenge);
  state.currentChallenge = challenge;
  state.challengeCount++;

  $("challengeValue").textContent = challenge.randomValue;
  $("challengeState").textContent = "ISSUED";
  $("challengeStatus").textContent = "ACTIVE";
  $("challengeExpiry").textContent = "90 seconds";
  $("signatureOutput").value = "";

  $("signBtn").disabled = false;
  $("verifyBtn").disabled = true;

  updateStep(2);
  showResult(
    "",
    "Challenge generated",
    "A fresh challenge is bound to the selected account and session."
  );

  addAudit(user.name, "CHALLENGE_ISSUED", "SUCCESS", "FRESH_CHALLENGE");

  notify("Fresh challenge successfully generated.");
  updateDashboard();
}

function updateExpiry() {
  const challenge = state.currentChallenge;

  if (!challenge) return;

  const remaining = challenge.expiresAt - Date.now();
  const percent = Math.max(0, Math.min(100, remaining / CHALLENGE_LIFETIME * 100));

  $("expiryProgress").style.width = percent + "%";

  if (remaining <= 0 && !challenge.consumed) {
    challenge.status = "EXPIRED";

    $("challengeState").textContent = "EXPIRED";
    $("challengeStatus").textContent = "EXPIRED";
    $("challengeExpiry").textContent = "Time elapsed";
    $("signBtn").disabled = true;
    $("verifyBtn").disabled = true;

    showResult(
      "error",
      "Challenge expired",
      "Generate a new challenge before attempting authentication."
    );
  } else if (remaining > 0) {
    $("challengeExpiry").textContent =
      Math.ceil(remaining / 1000) + " seconds";
  }
}

/* =========================================================
   CLIENT-SIDE DIGITAL SIGNING
   ========================================================= */

async function signChallenge() {
  const challenge = state.currentChallenge;

  if (!challenge) {
    notify("Generate a challenge first.");
    return;
  }

  if (challenge.consumed || Date.now() >= challenge.expiresAt) {
    notify("Challenge is no longer valid.");
    return;
  }

  const user = state.users.find(
    item => item.id === challenge.accountId
  );

  if (!user || user.status !== "ACTIVE") {
    notify("Signing key is not active.");
    return;
  }

  try {
    const message = canonicalMessage(challenge);
    const encoded = new TextEncoder().encode(message);

    const signature = await crypto.subtle.sign(
      { name: "Ed25519" },
      user.keyPair.privateKey,
      encoded
    );

    challenge.signature = new Uint8Array(signature);
    challenge.signed = true;

    $("signatureOutput").value = base64(signature);
    $("signBtn").disabled = true;
    $("verifyBtn").disabled = false;

    challenge.status = "SIGNED";

    $("challengeState").textContent = "SIGNED";
    $("challengeStatus").textContent = "SIGNED";

    updateStep(3);

    showResult(
      "",
      "Digital signature generated",
      "The message was signed locally using the enrolled private key."
    );

    addAudit(user.name, "MESSAGE_SIGNED", "SUCCESS", "LOCAL_SIGNING");

    notify("Signature generated successfully.");

  } catch (error) {
    console.error(error);
    notify("Signing operation failed.");
  }
}

/* =========================================================
   VERIFICATION ENGINE
   ========================================================= */

async function verifyChallenge(challenge, options = {}) {
  const user = state.users.find(
    item => item.id === challenge.accountId
  );

  if (!user) {
    return { valid: false, reason: "UNKNOWN_ACCOUNT" };
  }

  if (user.status !== "ACTIVE") {
    return { valid: false, reason: "KEY_REVOKED" };
  }

  if (challenge.consumed) {
    return { valid: false, reason: "CHALLENGE_ALREADY_CONSUMED" };
  }

  if (Date.now() >= challenge.expiresAt) {
    challenge.status = "EXPIRED";
    return { valid: false, reason: "CHALLENGE_EXPIRED" };
  }

  if (!challenge.signed || !challenge.signature) {
    return { valid: false, reason: "SIGNATURE_MISSING" };
  }

  const domain = options.domain ?? challenge.domain;

  const message = JSON.stringify({
    domain,
    account: challenge.accountId,
    session: challenge.sessionId,
    challenge: challenge.randomValue
  });

  const publicKey = options.publicKey ?? user.keyPair.publicKey;
  const signature = options.signature ?? challenge.signature;

  try {
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      signature,
      new TextEncoder().encode(message)
    );

    if (!valid) {
      return { valid: false, reason: "INVALID_SIGNATURE" };
    }

    challenge.consumed = true;
    challenge.status = "CONSUMED";
    challenge.consumedAt = Date.now();

    return { valid: true, reason: "SIGNATURE_VALID" };

  } catch {
    return { valid: false, reason: "MALFORMED_SIGNATURE" };
  }
}

async function verifyCurrentChallenge() {
  const challenge = state.currentChallenge;

  if (!challenge || !challenge.signature) {
    notify("A signed challenge is required.");
    return;
  }

  $("verifyBtn").disabled = true;

  const user = state.users.find(
    item => item.id === challenge.accountId
  );

  const result = await verifyChallenge(challenge);

  if (result.valid) {
    $("challengeState").textContent = "VERIFIED";
    $("challengeStatus").textContent = "CONSUMED";

    updateStep(4);

    showResult(
      "success",
      "Authentication successful",
      "Digital signature verified. Challenge consumed after one successful use."
    );

    recordAttempt(user.name, true, "AUTHENTICATION", result.reason);

    notify("Identity key possession successfully verified.");

  } else {
    showResult(
      "error",
      "Authentication rejected",
      "Verification failed: " + result.reason
    );

    recordAttempt(user.name, false, "AUTHENTICATION", result.reason);

    $("challengeStatus").textContent = challenge.status;
    notify("Verification rejected: " + result.reason);
  }

  $("verifyBtn").disabled = true;
  $("signBtn").disabled = true;
}

/* =========================================================
   CRYPTOGRAPHY LAB
   ========================================================= */

async function generateLabKey() {
  try {
    $("generateKeyBtn").disabled = true;

    const pair = await createKeyPair();
    const rawPublicKey = await crypto.subtle.exportKey(
      "raw",
      pair.publicKey
    );

    state.labKey = pair;
    state.labSignature = null;

    $("labPublicKey").value = base64(rawPublicKey);
    $("labFingerprint").value = await fingerprint(pair.publicKey);

    $("labSignBtn").disabled = false;
    $("labVerifyBtn").disabled = true;
    $("labSignature").value = "";
    $("labResult").textContent = "New key pair generated successfully.";

    notify("New Ed25519 key pair created.");

  } catch (error) {
    console.error(error);
    notify("Key generation failed: " + error.message);
  } finally {
    $("generateKeyBtn").disabled = false;
  }
}

async function signLabMessage() {
  if (!state.labKey) return;

  const message = $("labMessage").value;

  if (!message.trim()) {
    notify("Enter a message to sign.");
    return;
  }

  try {
    const signature = await crypto.subtle.sign(
      { name: "Ed25519" },
      state.labKey.privateKey,
      new TextEncoder().encode(message)
    );

    state.labSignature = new Uint8Array(signature);

    $("labSignature").value = base64(signature);
    $("labVerifyBtn").disabled = false;
    $("labResult").textContent = "Message successfully signed.";
    notify("Message signing completed.");

  } catch (error) {
    console.error(error);
    notify("Signing failed.");
  }
}

async function verifyLabMessage() {
  if (!state.labKey || !state.labSignature) return;

  try {
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      state.labKey.publicKey,
      state.labSignature,
      new TextEncoder().encode($("labMessage").value)
    );

    $("labResult").textContent = valid
      ? "✓ VALID: Signature matches the original message."
      : "✕ INVALID: Signature verification failed.";

    $("labResult").style.color = valid ? "var(--green)" : "var(--red)";

  } catch {
    $("labResult").textContent = "✕ Verification failed.";
    $("labResult").style.color = "var(--red)";
  }
}

/* =========================================================
   SECURITY TESTING LAB
   ========================================================= */

async function makeTestChallenge(user) {
  const challenge = {
    id: createId("TEST"),
    accountId: user.id,
    sessionId: createId("SESSION"),
    domain: "artifact6.security-test",
    randomValue: randomChallenge(),
    issuedAt: Date.now(),
    expiresAt: Date.now() + CHALLENGE_LIFETIME,
    consumed: false,
    signed: true,
    status: "SIGNED"
  };

  const message = canonicalMessage(challenge);

  challenge.signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "Ed25519" },
      user.keyPair.privateKey,
      new TextEncoder().encode(message)
    )
  );

  return challenge;
}

async function runSecurityTest(type) {
  const user = state.users[0];

  if (!user) {
    notify("Cryptographic system is not initialized.");
    return;
  }

  const output = $("test-" + type);
  output.textContent = "RUNNING...";
  output.className = "test-result";

  try {
    const challenge = await makeTestChallenge(user);
    let result;

    switch (type) {

      case "wrong": {
        const wrongPair = await createKeyPair();

        result = await verifyChallenge(challenge, {
          publicKey: wrongPair.publicKey
        });
        break;
      }

      case "altered": {
        const altered = new Uint8Array(challenge.signature);
        altered[0] ^= 0x01;

        result = await verifyChallenge(challenge, {
          signature: altered
        });
        break;
      }

      case "replay": {
        const first = await verifyChallenge(challenge);
        const second = await verifyChallenge(challenge);

        result = {
          valid: first.valid && !second.valid,
          reason: second.reason
        };
        break;
      }

      case "expired": {
        challenge.expiresAt = Date.now() - 1000;
        result = await verifyChallenge(challenge);
        break;
      }

      case "revoked": {
        const originalStatus = user.status;
        user.status = "REVOKED";

        try {
          result = await verifyChallenge(challenge);
        } finally {
          user.status = originalStatus;
        }
        break;
      }

      case "context": {
        result = await verifyChallenge(challenge, {
          domain: "different.service.context"
        });
        break;
      }

      default:
        throw new Error("Unknown test.");
    }

    // Each test is expected to produce a rejection.
    const passed = !result.valid;

    output.textContent = passed
      ? "✓ PASSED · ATTACK REJECTED"
      : "✕ FAILED · UNEXPECTED ACCEPTANCE";

    output.className = "test-result " + (passed ? "pass" : "fail");

    recordAttempt(
      "SECURITY TEST",
      !passed,
      "TEST_" + type.toUpperCase(),
      result.reason
    );

    notify(passed ? "Security test passed." : "Security test failed.");

  } catch (error) {
    console.error(error);
    output.textContent = "ERROR · TEST INCOMPLETE";
    output.className = "test-result fail";
    notify("Security test could not complete.");
  }
}

function resetTests() {
  ["wrong", "altered", "replay", "expired", "revoked", "context"]
    .forEach(type => {
      const output = $("test-" + type);
      output.textContent = "NOT RUN";
      output.className = "test-result";
    });

  notify("Test results reset.");
}

/* =========================================================
   PUBLIC KEY REGISTRY
   ========================================================= */

function renderRegistry() {
  const body = $("registryBody");
  const search = $("registrySearch").value.toLowerCase();

  const filtered = state.users.filter(user =>
    [user.name, user.id, user.keyId, user.fingerprint]
      .some(value => value.toLowerCase().includes(search))
  );

  if (!filtered.length) {
    body.innerHTML = '<tr><td colspan="6">No matching records found.</td></tr>';
    return;
  }

  body.innerHTML = filtered.map(user => `
    <tr>
      <td><strong>${escapeHTML(user.name)}</strong><br>${escapeHTML(user.roll)}</td>
      <td>${escapeHTML(user.id)}</td>
      <td>${escapeHTML(user.keyId)}</td>
      <td title="${escapeHTML(user.fingerprint)}">${escapeHTML(user.fingerprint.slice(0, 20))}...</td>
      <td><span class="status-pill ${user.status === "REVOKED" ? "revoked" : ""}">${user.status}</span></td>
      <td>
        ${user.status === "ACTIVE"
          ? `<button class="action-btn" data-revoke="${escapeHTML(user.id)}">Revoke Key</button>`
          : `<span style="color:var(--red)">Disabled</span>`
        }
      </td>
    </tr>
  `).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function revokeKey(id) {
  const user = state.users.find(item => item.id === id);
  if (!user || user.status !== "ACTIVE") return;

  const confirmed = window.confirm(
    `Revoke the public key for ${user.name}? This cannot be undone in this session.`
  );

  if (!confirmed) return;

  user.status = "REVOKED";

  if (state.currentChallenge &&
      state.currentChallenge.accountId === id &&
      !state.currentChallenge.consumed) {
    $("signBtn").disabled = true;
    $("verifyBtn").disabled = true;
    showResult("error", "Key revoked", "This account can no longer authenticate.");
  }

  populateAccountSelect();
  renderRegistry();

  addAudit(user.name, "KEY_REVOCATION", "SUCCESS", "KEY_REVOKED");

  notify("Public key revoked successfully.");
}

/* =========================================================
   DASHBOARD & ANALYTICS
   ========================================================= */

function updateDashboard() {
  const total = state.verifiedCount + state.rejectedCount;

  $("userCount").textContent = String(state.users.length).padStart(2, "0");
  $("challengeCount").textContent = String(state.challengeCount).padStart(2, "0");
  $("verifiedCount").textContent = String(state.verifiedCount).padStart(2, "0");
  $("rejectedCount").textContent = String(state.rejectedCount).padStart(2, "0");

  $("analyticsTotal").textContent = String(total).padStart(2, "0");

  $("acceptRate").textContent =
    (total ? Math.round(state.verifiedCount / total * 100) : 0) + "%";

  $("rejectRate").textContent =
    (total ? Math.round(state.rejectedCount / total * 100) : 0) + "%";

  $("activeKeys").textContent = String(
    state.users.filter(user => user.status === "ACTIVE").length
  ).padStart(2, "0");

  updateCharts();
}

function initializeCharts() {
  if (typeof Chart === "undefined") {
    console.warn("Chart.js not available.");
    return;
  }

  const common = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: "#9ab0c2",
          font: { size: 10 }
        }
      }
    }
  };

  state.activityChart = new Chart($("activityChart"), {
    type: "line",
    data: {
      labels: ["Start", "10", "20", "30", "40", "50"],
      datasets: [
        {
          label: "Verified",
          data: [0, 0, 0, 0, 0, 0],
          borderColor: "#35d6c1",
          backgroundColor: "#35d6c122",
          fill: true,
          tension: .4
        },
        {
          label: "Rejected",
          data: [0, 0, 0, 0, 0, 0],
          borderColor: "#fa7777",
          tension: .4
        }
      ]
    },
    options: {
      ...common,
      scales: {
        x: { ticks: { color: "#8198aa" }, grid: { color: "#ffffff0a" } },
        y: { beginAtZero: true, ticks: { color: "#8198aa", precision: 0 }, grid: { color: "#ffffff0a" } }
      }
    }
  });

  state.outcomeChart = new Chart($("outcomeChart"), {
    type: "doughnut",
    data: {
      labels: ["Verified", "Rejected"],
      datasets: [{
        data: [0, 0],
        backgroundColor: ["#35d6c1", "#fa7777"],
        borderColor: "#101f30",
        borderWidth: 5
      }]
    },
    options: {
      ...common,
      cutout: "70%"
    }
  });

  updateCharts();
}

function updateCharts() {
  if (!state.activityChart || !state.outcomeChart) return;

  const recent = state.audit.filter(
    item => item.event === "AUTHENTICATION" ||
            item.event.startsWith("TEST_")
  ).slice(0, 12).reverse();

  const labels = recent.map((_, i) => "Event " + (i + 1));

  state.activityChart.data.labels = labels.length ? labels : ["No events"];
  state.activityChart.data.datasets[0].data = recent.map(
    item => item.outcome === "SUCCESS" ? 1 : 0
  );
  state.activityChart.data.datasets[1].data = recent.map(
    item => item.outcome === "REJECTED" ? 1 : 0
  );

  state.activityChart.update("none");

  state.outcomeChart.data.datasets[0].data = [
    state.verifiedCount,
    state.rejectedCount
  ];

  state.outcomeChart.update("none");
}

/* =========================================================
   AUDIT TABLE & EXPORT
   ========================================================= */

function renderAudit() {
  const body = $("auditBody");
  const filter = $("auditFilter").value;

  const rows = state.audit.filter(item => {
    if (filter === "success") return item.outcome === "SUCCESS";
    if (filter === "rejected") return item.outcome === "REJECTED";
    if (filter === "system") return item.event === "INITIALIZATION";
    return true;
  });

  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="5">No events recorded.</td></tr>';
    return;
  }

  body.innerHTML = rows.map(item => `
    <tr>
      <td>${escapeHTML(item.timestamp)}</td>
      <td>${escapeHTML(item.account)}</td>
      <td>${escapeHTML(item.event)}</td>
      <td><span class="status-pill ${item.outcome === "REJECTED" ? "revoked" : ""}">${item.outcome}</span></td>
      <td>${escapeHTML(item.reason)}</td>
    </tr>
  `).join("");
}

function renderRecentEvents() {
  const container = $("recentEvents");

  if (!state.audit.length) {
    container.innerHTML = '<p class="empty-state">No authentication events yet. Start a simulation.</p>';
    return;
  }

  container.innerHTML = state.audit.slice(0, 5).map(item => `
    <div class="event-row">
      <div>
        <div class="event-name">${escapeHTML(item.event)} · ${escapeHTML(item.account)}</div>
        <div class="event-time">${escapeHTML(item.timestamp)}</div>
      </div>
      <span class="status-pill ${item.outcome === "REJECTED" ? "revoked" : ""}">${item.outcome}</span>
    </div>
  `).join("");
}

function exportCSV() {
  if (!state.audit.length) {
    notify("No audit records available to export.");
    return;
  }

  const columns = ["Timestamp", "Account", "Event", "Outcome", "Reason Code"];

  const rows = state.audit.map(item => [
    item.timestamp,
    item.account,
    item.event,
    item.outcome,
    item.reason
  ]);

  const csv = [columns, ...rows].map(row =>
    row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",")
  ).join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "artifact6-audit-" + Date.now() + ".csv";
  link.click();

  URL.revokeObjectURL(url);

  notify("Audit CSV exported.");
}

/* =========================================================
   NAVIGATION & EVENT HANDLERS
   ========================================================= */

function initializeNavigation() {
  document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", () => {
      document.querySelectorAll(".nav-link").forEach(item =>
        item.classList.remove("active")
      );

      link.classList.add("active");

      $("pageName").textContent =
        link.getAttribute("href").replace("#", "").toUpperCase();

      $("sidebar").classList.remove("open");
    });
  });

  $("menuBtn").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });
}

function initializeEvents() {
  $("challengeBtn").addEventListener("click", issueChallenge);
  $("signBtn").addEventListener("click", signChallenge);
  $("verifyBtn").addEventListener("click", verifyCurrentChallenge);
  $("resetAuthBtn").addEventListener("click", resetAuthentication);

  $("generateKeyBtn").addEventListener("click", generateLabKey);
  $("labSignBtn").addEventListener("click", signLabMessage);
  $("labVerifyBtn").addEventListener("click", verifyLabMessage);

  document.querySelectorAll(".test-btn").forEach(button => {
    button.addEventListener("click", () => {
      runSecurityTest(button.dataset.test);
    });
  });

  $("resetTestsBtn").addEventListener("click", resetTests);

  $("registrySearch").addEventListener("input", renderRegistry);
  $("refreshRegistryBtn").addEventListener("click", renderRegistry);

  $("registryBody").addEventListener("click", event => {
    const button = event.target.closest("[data-revoke]");
    if (button) revokeKey(button.dataset.revoke);
  });

  $("auditFilter").addEventListener("change", renderAudit);
  $("exportAuditBtn").addEventListener("click", exportCSV);

  $("accountSelect").addEventListener("change", () => {
    resetAuthentication();
  });

  $("serviceContext").addEventListener("input", () => {
    if (state.currentChallenge && !state.currentChallenge.consumed) {
      resetAuthentication();
      notify("Context changed. Generate a new challenge.");
    }
  });

  $("labMessage").addEventListener("input", () => {
    $("labVerifyBtn").disabled = true;
    $("labResult").textContent = "Message changed. Sign it again before verification.";
    $("labResult").style.color = "var(--muted)";
  });
}

/* =========================================================
   APPLICATION STARTUP
   ========================================================= */

async function startApplication() {
  if (!window.isSecureContext || !crypto.subtle) {
    showResult(
      "error",
      "Secure browser context required",
      "Open through HTTPS on Vercel or use localhost."
    );
    return;
  }

  $("currentDate").textContent =
    new Date().toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric"
    });

  $("sessionContext").value = state.sessionId;

  initializeNavigation();
  initializeEvents();
  initializeCharts();

  await initializeUsers();

  setInterval(updateExpiry, 1000);
}

document.addEventListener("DOMContentLoaded", startApplication);
