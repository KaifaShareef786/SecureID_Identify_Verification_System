
# ARTIFACT 06
## Public-Key Authentication & Identity Verification

An advanced educational cryptography project demonstrating public-key
authentication, digital signatures, challenge-response protocols,
identity verification concepts and security analytics.

---

## Project Team

| Team Member | Registration Number |
|---|---|
| Kaifa Shareef | BSM-23-26 |
| Hadisa Mariyum | BSM-23-18 |
| Kainat Aslam | BSM-23-36 |

---

## Project Overview

Artifact 06 is a browser-based educational simulator designed to
demonstrate how public-key authentication works.

The application uses the Web Crypto API to generate Ed25519 key pairs,
sign authentication challenges and verify signatures using registered
public keys.

The private key is never transmitted to a remote server.

## Core Features

- Public and private key pair generation
- Ed25519 digital signatures
- SHA-256 public key fingerprints
- Challenge-response authentication
- Random challenge generation
- Context-bound signing
- Challenge expiration
- One-time challenge consumption
- Replay attack detection
- Wrong-key rejection
- Altered-signature rejection
- Public-key revocation simulation
- Security testing laboratory
- Authentication analytics
- Non-sensitive audit logs
- CSV audit export
- Responsive dashboard
- Three fictional team identities

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Interface and responsive design |
| JavaScript | Application logic |
| Web Crypto API | Cryptographic operations |
| Ed25519 | Digital signatures |
| SHA-256 | Public-key fingerprints |
| Chart.js | Security analytics |
| Vercel | Static website hosting |
| GitHub | Source code management |

## Repository Structure

```text
Artifact-6-Cryptography/
│
├── index.html
├── style.css
├── script.js
├── vercel.json
└── README.md
```

## Run Locally

1. Download or clone this repository.
2. Open the project folder.
3. Start a local development server.

For example:

```bash
python -m http.server 8000
```

4. Open:

```text
http://localhost:8000
```

Use a modern browser supporting Ed25519 in the Web Crypto API.

## Deployment on Vercel

1. Upload the project files to GitHub.
2. Open https://vercel.com/
3. Sign in with GitHub.
4. Select Add New Project.
5. Import the Artifact-6-Cryptography repository.
6. Keep Framework Preset as Other.
7. Leave Build Command empty.
8. Leave Output Directory as the project root (`.`).
9. Click Deploy.

No build command or package installation is required.

## Security Demonstrations

| Test | Expected Result |
|---|---|
| Valid signature | Accept |
| Wrong signing key | Reject |
| Modified signature | Reject |
| Replayed challenge | Reject |
| Expired challenge | Reject |
| Revoked public key | Reject |
| Context mismatch | Reject |

## Mathematical Model

Let:

- pk = Public key
- sk = Private key
- r = Random challenge
- ctx = Service, account and session context
- σ = Digital signature

Key Generation:

```text
(pk, sk) ← KeyGen
```

Message Encoding:

```text
m = Encode(domain, account, session, r)
```

Signing:

```text
σ = Sign(sk, m)
```

Verification:

```text
Verify(pk, m, σ) → valid / invalid
```

## Security & Privacy

- Synthetic educational accounts only.
- No real identity documents.
- No real passwords or biometric information.
- Private keys are non-extractable and remain in browser memory.
- No private-key material is recorded in audit events.
- The prototype does not independently establish real-world identity.
- Browser-session data is temporary.
- No production authentication backend is provided.

## Limitations

This project is an educational simulator, not a production
authentication service.

It does not provide:

- Secure server-side enrollment
- Persistent challenge storage
- Production rate limiting
- Secure account recovery
- Production identity proofing
- Hardened endpoint security
- Distributed authentication infrastructure

## Future Enhancements

- WebAuthn and passkey integration
- Secure multi-device enrollment
- Key rotation
- Persistent challenge storage
- Role-based authorization
- Automated security testing
- Production backend integration

---

## Academic Project

**ADVANCED SYSTEM DESIGN & SECURITY ANALYTICS**

Artifact 06

Public-Key Authentication & Identity Verification

Educational Prototype | Synthetic Data | Security-by-Design
