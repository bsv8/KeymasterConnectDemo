import { sha256 } from "@noble/hashes/sha2.js";
import type { BinaryField, IdentityGetResult, IntentSignResult } from "keymaster-connect";
import { decodeConnectEnvelope, verifyConnectEnvelopeSignature } from "keymaster-connect/signing";
import { binaryFieldToBytes } from "./binary";
import { decodeCborBytes, prettyCborValue } from "./cbor";
import { bytesToHex } from "./encoding";

export function sha256Bytes(bytes: Uint8Array): Uint8Array {
  return sha256(bytes);
}

export interface IdentityInspection {
  ok: boolean;
  reason?: string;
  decodedEnvelope?: unknown;
  decodedEnvelopePretty?: string;
  signatureOk?: boolean;
  envelopeBytesHex?: string;
  signatureHex?: string;
  publicKeyHex?: string;
  resolvedClaims?: Record<string, unknown>;
  claimsProjection?: unknown;
}

/** 只接受当前通用信封（12 项 identity）；签名与主体绑定必须核验。 */
export function inspectIdentityResult(result: IdentityGetResult): IdentityInspection {
  const envelopeBytes = binaryFieldToBytes(result.identityEnvelope);
  const signatureBytes = binaryFieldToBytes(result.signature);
  const publicKeyBytes = binaryFieldToBytes(result.subject.publicKey);
  const publicKeyHex = bytesToHex(publicKeyBytes);
  const decodedRaw = decodeCborBytes(envelopeBytes);
  const parsed = decodeConnectEnvelope(envelopeBytes);
  if (!parsed || parsed.purpose !== "identity" || parsed.walletPublicKeyHex !== publicKeyHex) {
    return {
      ok: false,
      reason: "Identity envelope is not the current connect envelope",
      decodedEnvelope: decodedRaw,
      decodedEnvelopePretty: prettyCborValue(decodedRaw),
      envelopeBytesHex: bytesToHex(envelopeBytes),
      signatureHex: bytesToHex(signatureBytes),
      publicKeyHex,
      resolvedClaims: result.resolvedClaims
    };
  }
  const signatureOk = verifyConnectEnvelopeSignature(envelopeBytes, signatureBytes, publicKeyHex);
  return {
    ok: signatureOk,
    decodedEnvelope: decodedRaw,
    decodedEnvelopePretty: prettyCborValue(decodedRaw),
    signatureOk,
    envelopeBytesHex: bytesToHex(envelopeBytes),
    signatureHex: bytesToHex(signatureBytes),
    publicKeyHex,
    resolvedClaims: result.resolvedClaims,
    claimsProjection: parsed.fields[1]
  };
}

export interface IntentInspection {
  ok: boolean;
  reason?: string;
  decodedEnvelope?: unknown;
  decodedEnvelopePretty?: string;
  signatureOk?: boolean;
  contentSha256Ok?: boolean;
  computedContentSha256Hex?: string;
  envelopeContentSha256Hex?: string;
  envelopeBytesHex?: string;
  signatureHex?: string;
  publicKeyHex?: string;
}

/** 只接受当前通用信封（13 项 intent）；内容摘要与作者签名都必须验证。 */
export function inspectIntentResult(result: IntentSignResult, contentBytes: Uint8Array): IntentInspection {
  const envelopeBytes = binaryFieldToBytes(result.signedEnvelope);
  const signatureBytes = binaryFieldToBytes(result.signature);
  const decodedRaw = decodeCborBytes(envelopeBytes);
  const parsed = decodeConnectEnvelope(envelopeBytes);
  if (!parsed || parsed.purpose !== "intent") {
    return {
      ok: false,
      reason: "Signed envelope is not the current connect envelope",
      decodedEnvelope: decodedRaw,
      decodedEnvelopePretty: prettyCborValue(decodedRaw),
      envelopeBytesHex: bytesToHex(envelopeBytes),
      signatureHex: bytesToHex(signatureBytes),
      publicKeyHex: "n/a"
    };
  }
  const contentSha256 = sha256Bytes(contentBytes);
  const envelopeContentSha256 = parsed.fields[1] instanceof Uint8Array ? parsed.fields[1] as Uint8Array : null;
  const contentSha256Ok =
    envelopeContentSha256 instanceof Uint8Array &&
    bytesToHex(envelopeContentSha256) === bytesToHex(contentSha256);
  const signatureOk = verifyConnectEnvelopeSignature(envelopeBytes, signatureBytes, parsed.walletPublicKeyHex);

  return {
    ok: signatureOk && contentSha256Ok,
    decodedEnvelope: decodedRaw,
    decodedEnvelopePretty: prettyCborValue(decodedRaw),
    signatureOk,
    contentSha256Ok,
    computedContentSha256Hex: bytesToHex(contentSha256),
    envelopeContentSha256Hex: envelopeContentSha256 ? bytesToHex(envelopeContentSha256) : undefined,
    envelopeBytesHex: bytesToHex(envelopeBytes),
    signatureHex: bytesToHex(signatureBytes),
    publicKeyHex: parsed.walletPublicKeyHex
  };
}
