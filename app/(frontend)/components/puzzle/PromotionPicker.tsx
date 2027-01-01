"use client";

import { useEffect } from "react";
import { defaultPieces } from "react-chessboard";

const CHOICES = [
  { type: "q", name: "queen" },
  { type: "n", name: "knight" },
  { type: "r", name: "rook" },
  { type: "b", name: "bishop" },
] as const;

export type PromotionPiece = (typeof CHOICES)[number]["type"];

export function promotionName(piece: string) {
  return CHOICES.find(({ type }) => type === piece)?.name ?? piece;
}

/**
 * Covers the board and drops down from the promotion square. The solver's
 * pieces are always at the bottom, so they always promote on the top row.
 */
export function PromotionPicker({
  color,
  column,
  onPick,
  onCancel,
}: {
  color: "white" | "black";
  /** Column on screen, counted from the left. */
  column: number;
  onPick: (piece: PromotionPiece) => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-label="Choose a piece to promote to"
      className="absolute inset-0 z-30 bg-black/30"
      onClick={onCancel}
    >
      <div
        className="absolute top-0 w-[12.5%] overflow-hidden rounded-b-md bg-white shadow-lg shadow-black/40"
        style={{ left: `${column * 12.5}%` }}
        onClick={(event) => event.stopPropagation()}
      >
        {CHOICES.map(({ type, name }, index) => (
          <button
            key={type}
            type="button"
            autoFocus={index === 0}
            aria-label={`Promote to ${name}`}
            title={`Promote to ${name}`}
            onClick={() => onPick(type)}
            className="block aspect-square w-full cursor-pointer transition-colors hover:bg-(--accent-soft) focus-visible:bg-(--accent-soft) focus-visible:outline-none"
          >
            {defaultPieces[
              `${color === "white" ? "w" : "b"}${type.toUpperCase()}`
            ]()}
          </button>
        ))}
      </div>
    </div>
  );
}
