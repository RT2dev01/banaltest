import { argon2idAsync } from "@noble/hashes/argon2.js"
import type { BookId, Decision, Entry } from "./types.ts"

export type BookSnapshot = {
  book: BookId
  month: string
  entries: Entry[]
  decisions: Decision[]
}

const STORAGE_KEY = "tenue-session"
const AAD = new TextEncoder().encode("tenue-v1")
const KDF = { t: 2, m: 19456, p: 1, dkLen: 32 }

type Envelope = {
  v: 1
  kdf: "argon2id"
  m: number
  t: number
  p: number
  salt: string
  iv: string
  ct: string
}

let key: CryptoKey | null = null
let salt: Uint8Array | null = null
let writeGen = 0

export function scrubPlaintext() {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem("tenue-livre")
  } catch {
    // Navigateur privé.
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (raw && !isEnvelope(raw)) window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Rien à effacer.
  }
}

export function vaultExists() {
  if (typeof window === "undefined") return false
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    return raw !== null && isEnvelope(raw)
  } catch {
    return false
  }
}

export function isUnlocked() {
  return key !== null
}

export function lockVault() {
  key = null
  salt = null
  writeGen += 1
}

export async function createVault(username: string, password: string, snapshot: BookSnapshot) {
  const nextSalt = crypto.getRandomValues(new Uint8Array(16))
  const nextKey = await derive(password, username, nextSalt, KDF)
  key = nextKey
  salt = nextSalt
  await writeSnapshot(snapshot)
}

export async function openVault(username: string, password: string): Promise<BookSnapshot> {
  const raw = readRaw()
  if (!raw || !isEnvelope(raw)) throw new Error("absent")
  const envelope = JSON.parse(raw) as Envelope
  if (envelope.m > 65536 || envelope.t > 5 || envelope.p !== 1) throw new Error("params")
  const nextSalt = fromB64(envelope.salt)
  const nextKey = await derive(password, username, nextSalt, envelope)
  const json = await decrypt(envelope, nextKey)
  const snapshot = parseSnapshot(json)
  key = nextKey
  salt = nextSalt
  return snapshot
}

export async function writeSnapshot(snapshot: BookSnapshot) {
  if (!key || !salt) return
  const gen = ++writeGen
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(JSON.stringify(snapshot))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, key, encoded),
  )
  if (gen !== writeGen || !key || !salt) return
  const envelope: Envelope = {
    v: 1,
    kdf: "argon2id",
    m: KDF.m,
    t: KDF.t,
    p: KDF.p,
    salt: toB64(salt),
    iv: toB64(iv),
    ct: toB64(cipher),
  }
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(envelope))
}

async function derive(
  password: string,
  username: string,
  nextSalt: Uint8Array,
  cost: { t: number; m: number; p: number },
) {
  const raw = await argon2idAsync(password, nextSalt, {
    t: cost.t,
    m: cost.m,
    p: cost.p,
    dkLen: 32,
    asyncTick: 50,
    personalization: username,
  })
  try {
    return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, [
      "encrypt",
      "decrypt",
    ])
  } finally {
    raw.fill(0)
  }
}

async function decrypt(envelope: Envelope, nextKey: CryptoKey) {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(envelope.iv), additionalData: AAD },
    nextKey,
    fromB64(envelope.ct),
  )
  return new TextDecoder().decode(plain)
}

function parseSnapshot(json: string): BookSnapshot {
  const value = JSON.parse(json) as BookSnapshot
  if (!value || !Array.isArray(value.entries) || !Array.isArray(value.decisions)) {
    throw new Error("shape")
  }
  return value
}

function readRaw() {
  if (typeof window === "undefined") return null
  return window.sessionStorage.getItem(STORAGE_KEY)
}

function isEnvelope(raw: string) {
  try {
    const value = JSON.parse(raw) as Partial<Envelope>
    return value.v === 1 && value.kdf === "argon2id" && typeof value.ct === "string"
  } catch {
    return false
  }
}

function toB64(bytes: Uint8Array) {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

function fromB64(value: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}
