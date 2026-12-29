import { useEffect, useId, useState, type FormEvent } from "react"
import { Ledger } from "@/components/tenue/Ledger"
import { Reading } from "@/components/tenue/Reading"
import { Field, fieldClass, primaryBtn, quietBtn } from "@/components/tenue/controls"
import { BOOKS } from "@/lib/finance/catalog"
import { capitalize, monthLabel, shiftMonth } from "@/lib/finance/dates"
import { formatCents } from "@/lib/finance/money"
import { analyze } from "@/lib/finance/analyze"
import { initialBook, useBook } from "@/lib/finance/store"
import {
  createVault,
  lockVault,
  openVault,
  scrubPlaintext,
  vaultExists,
} from "@/lib/finance/vault"
import type { BookId } from "@/lib/finance/types"

type Phase = "boot" | "create" | "unlock" | "open"

export function TenueApp() {
  const [phase, setPhase] = useState<Phase>("boot")

  useEffect(() => {
    scrubPlaintext()
    setPhase(vaultExists() ? "unlock" : "create")
  }, [])

  function closeBook() {
    lockVault()
    useBook.setState({ ...initialBook, notice: "" })
    setPhase(vaultExists() ? "unlock" : "create")
  }

  if (phase !== "open") {
    return <Gate phase={phase} onOpen={() => setPhase("open")} />
  }

  return <Book onLock={closeBook} />
}

function Gate({ phase, onOpen }: { phase: Phase; onOpen: () => void }) {
  const nameId = useId()
  const passwordId = useId()
  const confirmId = useId()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const creating = phase !== "unlock"

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const name = username.trim()
    const secret = password.trim()
    if (!name) {
      setError("Indiquez un nom d'utilisateur.")
      return
    }
    if (secret.length < 8) {
      setError("Huit caractères au minimum pour le mot de passe.")
      return
    }
    if (creating && secret !== confirm.trim()) {
      setError("Les deux mots de passe diffèrent.")
      return
    }
    setBusy(true)
    setError("")
    await new Promise((resolve) => setTimeout(resolve, 0))
    try {
      if (creating) {
        await createVault(name, secret, initialBook)
        useBook.setState({ ...initialBook, notice: "" })
      } else {
        const snapshot = await openVault(name, secret)
        useBook.getState().replaceBook(snapshot)
      }
      setUsername("")
      setPassword("")
      setConfirm("")
      onOpen()
    } catch {
      setError(
        creating
          ? "Le livre n'a pas pu être chiffré."
          : "Ce nom ou ce mot de passe n'ouvre pas le livre.",
      )
      setBusy(false)
    }
  }

  return (
    <main className="min-h-dvh bg-paper px-4 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto max-w-xl">
        <h1 className="text-lg font-medium">Tenue des comptes</h1>
        <p className="mt-4 max-w-prose">
          {phase === "boot"
            ? "Ouverture…"
            : creating
              ? "Choisissez un nom d'utilisateur et un mot de passe pour chiffrer ce livre. Ils ne sont pas enregistrés. Sans eux, les lignes restent illisibles."
              : "Ce livre est chiffré dans cet onglet. Le nom et le mot de passe ne sont pas enregistrés ici."}
        </p>
        {phase === "boot" ? null : (
          <form className="mt-8 flex max-w-sm flex-col gap-4" onSubmit={submit}>
            <Field id={nameId} label="Nom d'utilisateur">
              <input
                id={nameId}
                className={fieldClass}
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                disabled={busy}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
            <Field id={passwordId} label="Mot de passe">
              <input
                id={passwordId}
                className={fieldClass}
                type="password"
                autoComplete={creating ? "new-password" : "current-password"}
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            {creating ? (
              <Field id={confirmId} label="Même mot de passe">
                <input
                  id={confirmId}
                  className={fieldClass}
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  disabled={busy}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </Field>
            ) : null}
            {error ? <p>{error}</p> : null}
            <button type="submit" className={primaryBtn} disabled={busy}>
              {busy ? "Chiffrement…" : creating ? "Chiffrer le livre" : "Ouvrir"}
            </button>
            <p className="text-sm text-muted">
              {creating
                ? "Une autre personne qui ouvre le lien ne voit pas ce livre. Mot de passe perdu: les lignes de cet onglet sont perdues."
                : "Fermer l'onglet efface le livre chiffré. Mot de passe perdu: il ne se rouvre pas."}
            </p>
          </form>
        )}
      </div>
    </main>
  )
}

function Book({ onLock }: { onLock: () => void }) {
  const book = useBook((state) => state.book)
  const month = useBook((state) => state.month)
  const entries = useBook((state) => state.entries)
  const decisions = useBook((state) => state.decisions)
  const setBook = useBook((state) => state.setBook)
  const setMonth = useBook((state) => state.setMonth)
  const clearBook = useBook((state) => state.clearBook)

  const [confirmClear, setConfirmClear] = useState(false)

  const analysis = analyze({ entries, book, month, decisions })
  const hasLines = entries.some((entry) => entry.book === book)

  function chooseBook(next: BookId) {
    setConfirmClear(false)
    setBook(next)
  }

  return (
    <main className="min-h-dvh bg-paper px-4 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header>
          <h1 className="text-lg font-medium">Tenue des comptes</h1>
          <p className="mt-2 text-muted">{BOOKS[book].blurb}</p>
          <div className="mt-4 flex flex-wrap gap-x-6" role="group" aria-label="Livre">
            {(Object.keys(BOOKS) as BookId[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={book === id}
                className={
                  book === id
                    ? "min-h-11 border-b-2 border-ink text-ink"
                    : "min-h-11 border-b-2 border-transparent text-muted"
                }
                onClick={() => chooseBook(id)}
              >
                {BOOKS[id].label}
              </button>
            ))}
          </div>
        </header>

        <div className="mt-10 flex items-baseline justify-between gap-3">
          <button
            type="button"
            className="min-h-11 shrink-0 text-muted"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            {capitalize(monthLabel(shiftMonth(month, -1)).split(" ")[0])}
          </button>
          <p className="min-w-0 text-center text-lg font-medium">{capitalize(monthLabel(month))}</p>
          <button
            type="button"
            className="min-h-11 shrink-0 text-muted"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            {capitalize(monthLabel(shiftMonth(month, 1)).split(" ")[0])}
          </button>
        </div>

        <div className="mt-8">
          <p className="text-lg">{analysis.headline}</p>
          {analysis.count > 0 ? (
            <p className="mt-2 font-medium text-hero tabular-nums">{formatCents(Math.abs(analysis.balanceCents))}</p>
          ) : null}
          <p className="mt-4 max-w-prose">{analysis.support}</p>
          {analysis.comparison ? (
            <p className="mt-2 max-w-prose text-muted">{analysis.comparison}</p>
          ) : null}
        </div>

        <Ledger key={`ledger-${book}`} />
        <Reading key={`reading-${book}`} />

        <footer className="mt-16 max-w-prose border-t border-line pt-6">
          <p className="text-sm text-muted">
            {hasLines
              ? "Ces lignes sont chiffrées dans cet onglet. Fermer l'onglet les efface. Une autre personne qui ouvre le lien part d'un livre vide."
              : "Ce livre est vide et chiffré dans cet onglet. Il disparaît quand vous le fermez. Rien n'est envoyé."}
          </p>
          {confirmClear ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
              <p>Effacer les lignes de ce livre dans cet onglet ?</p>
              <button
                type="button"
                className={primaryBtn}
                onClick={() => {
                  clearBook()
                  setConfirmClear(false)
                }}
              >
                Effacer
              </button>
              <button type="button" className={quietBtn} onClick={() => setConfirmClear(false)}>
                Annuler
              </button>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap gap-x-6">
              <button type="button" className={quietBtn} onClick={() => setConfirmClear(true)}>
                Vider ce livre
              </button>
              <button type="button" className={quietBtn} onClick={onLock}>
                Fermer le livre
              </button>
            </div>
          )}
        </footer>
      </div>
    </main>
  )
}
