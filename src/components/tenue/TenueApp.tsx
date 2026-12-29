import { useEffect, useState } from "react"
import { Ledger } from "@/components/tenue/Ledger"
import { Reading } from "@/components/tenue/Reading"
import { primaryBtn, quietBtn } from "@/components/tenue/controls"
import { BOOKS } from "@/lib/finance/catalog"
import { capitalize, monthLabel, shiftMonth } from "@/lib/finance/dates"
import { formatCents } from "@/lib/finance/money"
import { analyze } from "@/lib/finance/analyze"
import { forgetSharedCopy, useBook } from "@/lib/finance/store"
import type { BookId } from "@/lib/finance/types"

export function TenueApp() {
  useEffect(() => {
    forgetSharedCopy()
    void useBook.persist.rehydrate()
  }, [])
  return <Book />
}

function Book() {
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
              ? "Ces lignes restent dans cet onglet. Fermer l'onglet les efface. Une autre personne qui ouvre le lien part d'un livre vide."
              : "Ce livre est vide. Ce que vous ajoutez reste dans cet onglet, et disparaît quand vous le fermez. Rien n'est envoyé."}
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
            <button type="button" className={`${quietBtn} mt-2`} onClick={() => setConfirmClear(true)}>
              Vider ce livre
            </button>
          )}
        </footer>
      </div>
    </main>
  )
}
