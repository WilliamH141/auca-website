"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Chessboard } from "react-chessboard";
import { Chess } from "chess.js";
import type { Move, Square } from "chess.js";
import { PromotionPicker, promotionName } from "./puzzle/PromotionPicker";
import type { PromotionPiece } from "./puzzle/PromotionPicker";
import {
  puzzleDay,
  readStreak,
  recordRevealed,
  recordSolved,
} from "./puzzle/streak";

type PuzzleData = {
  title: string;
  url: string;
  fen: string;
  pgn: string;
  publish_time: number;
};

type Phase = "playing" | "opponent" | "wrong" | "revealing" | "done";

const OPPONENT_DELAY_MS = 500;
const REVEAL_DELAY_MS = 1000;

const LAST_MOVE_COLOR = "rgba(155, 199, 0, 0.4)";
const WRONG_MOVE_COLOR = "rgba(255, 0, 0, 0.4)";
const SELECTED_COLOR = "rgba(255, 255, 0, 0.5)";
const HINT_COLOR = "rgba(115, 210, 210, 0.75)";
const HINT_ARROW_COLOR = "#1f8a8a";
const MOVE_DOT =
  "radial-gradient(circle, rgba(0,0,0,.18) 24%, transparent 25%)";
const CAPTURE_RING =
  "radial-gradient(circle closest-side, transparent 80%, rgba(0,0,0,.22) 82%, rgba(0,0,0,.22) 98%, transparent 100%)";
const CHECK_GLOW =
  "radial-gradient(circle, rgba(255,0,0,.9) 0%, rgba(230,0,0,.65) 40%, transparent 72%)";

const SECONDARY_BUTTON =
  "cursor-pointer rounded-full border thin-border bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50";
const ICON_BUTTON =
  "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border thin-border bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-40";

/** Labels each move like a scoresheet: "1.", "1…" when Black starts, or nothing. */
function moveLabel(move: Move, index: number) {
  const number = move.before.split(" ")[5];
  if (move.color === "w") return `${number}.`;
  return index === 0 ? `${number}…` : null;
}

export function PuzzleWidget() {
  const [puzzle, setPuzzle] = useState<PuzzleData | null>(null);
  const [solution, setSolution] = useState<Move[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("playing");
  /** How many solution moves have been played, counting both sides. */
  const [ply, setPly] = useState(0);
  /** Earlier position being looked back at, or null for the live one. */
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [wrongMove, setWrongMove] = useState<Move | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);
  /** 0: none, 1: piece to move highlighted, 2: full move shown. */
  const [hintLevel, setHintLevel] = useState(0);

  const [streak, setStreak] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const loadPuzzle = useCallback(async () => {
    try {
      const res = await fetch("/api/puzzle");
      if (!res.ok) throw new Error("Failed to fetch puzzle");
      const data: PuzzleData = await res.json();

      const game = new Chess();
      game.loadPgn(data.pgn);
      const moves = game.history({ verbose: true });
      if (moves.length === 0) throw new Error("Puzzle has no solution moves");

      setPuzzle(data);
      setSolution(moves);
      setStreak(readStreak(puzzleDay(data.publish_time)));
      setError(null);
    } catch {
      setError("Failed to load puzzle. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPuzzle();
    return () => clearTimeout(timer.current);
  }, [loadPuzzle]);

  const cancelPromotion = useCallback(() => setPromotion(null), []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border thin-border bg-white/80 p-12 shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-accent"></div>
          <p className="text-sm text-slate-600">Loading puzzle...</p>
        </div>
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border thin-border bg-white/80 p-12 shadow-sm">
        <p className="text-sm text-slate-600">
          {error || "No puzzle available"}
        </p>
        <button
          onClick={() => {
            setLoading(true);
            void loadPuzzle();
          }}
          className="cursor-pointer rounded-full accent-bg px-6 py-2 text-sm font-semibold text-white! shadow-sm transition hover:-translate-y-0.5 hover:bg-(--accent-strong)"
        >
          Try Again
        </button>
      </div>
    );
  }

  const fenAt = (index: number) =>
    index === 0 ? solution[0].before : solution[index - 1].after;

  const playerColor = solution[0].color === "w" ? "white" : "black";
  const shownPly = viewPly ?? ply;
  const isLive = shownPly === ply;
  const canMove = phase === "playing" && isLive && !promotion;
  const canBrowse = (phase === "playing" || phase === "done") && !promotion;

  const shownMove =
    isLive && wrongMove
      ? wrongMove
      : shownPly > 0
        ? solution[shownPly - 1]
        : null;
  const position = new Chess(shownMove ? shownMove.after : fenAt(0));
  const legalMoves =
    canMove && selected
      ? position.moves({ square: selected as Square, verbose: true })
      : [];
  const hintMove = canMove && hintLevel > 0 ? solution[ply] : null;

  // While choosing a piece, show the pawn already on its promotion square.
  let boardFen = position.fen();
  if (promotion) {
    const preview = new Chess(boardFen);
    preview.remove(promotion.from as Square);
    preview.put(
      { type: "p", color: solution[0].color },
      promotion.to as Square,
    );
    boardFen = preview.fen();
  }

  const screenColumn = (square: string) => {
    const file = square.charCodeAt(0) - 97;
    return playerColor === "white" ? file : 7 - file;
  };
  const screenRow = (square: string) => {
    const rank = Number(square[1]);
    return playerColor === "white" ? 8 - rank : rank - 1;
  };

  const clearMarks = () => {
    setSelected(null);
    setPromotion(null);
    setHintLevel(0);
    setViewPly(null);
  };

  const finish = () => {
    setPhase("done");
    setStreak(recordSolved(puzzleDay(puzzle.publish_time)));
  };

  const playMove = (from: string, to: string, piece?: PromotionPiece) => {
    const move = new Chess(fenAt(ply)).move({ from, to, promotion: piece });
    const expected = solution[ply];
    clearMarks();

    if (
      move.from !== expected.from ||
      move.to !== expected.to ||
      move.promotion !== expected.promotion
    ) {
      setWrongMove(move);
      setPhase("wrong");
      return;
    }

    const next = ply + 1;
    setPly(next);
    if (next >= solution.length) {
      finish();
      return;
    }

    setPhase("opponent");
    timer.current = setTimeout(() => {
      setPly(next + 1);
      if (next + 1 >= solution.length) finish();
      else setPhase("playing");
    }, OPPONENT_DELAY_MS);
  };

  /** Plays the move, or asks for a piece first if it promotes. False if illegal. */
  const tryMove = (from: string, to: string) => {
    if (!canMove) return false;
    const candidate = position
      .moves({ square: from as Square, verbose: true })
      .find((move) => move.to === to);
    if (!candidate) return false;

    if (candidate.promotion) {
      setSelected(null);
      setPromotion({ from, to });
    } else {
      playMove(from, to);
    }
    return true;
  };

  const isOwnPiece = (square: string) =>
    position.get(square as Square)?.color === solution[0].color;

  const handleSquareClick = ({ square }: { square: string }) => {
    if (!canMove) return;
    if (selected && square !== selected && tryMove(selected, square)) return;
    setSelected(square !== selected && isOwnPiece(square) ? square : null);
  };

  const handleReset = () => {
    clearTimeout(timer.current);
    clearMarks();
    setPly(0);
    setWrongMove(null);
    setRevealed(false);
    setPhase("playing");
  };

  const handleTryAgain = () => {
    clearMarks();
    setWrongMove(null);
    setPhase("playing");
  };

  const handleReveal = () => {
    clearMarks();
    setWrongMove(null);
    setRevealed(true);
    setPly(0);
    setPhase("revealing");
    recordRevealed(puzzleDay(puzzle.publish_time));

    const playNext = (index: number) => {
      timer.current = setTimeout(() => {
        setPly(index + 1);
        if (index + 1 < solution.length) playNext(index + 1);
        else setPhase("done");
      }, REVEAL_DELAY_MS);
    };
    playNext(0);
  };

  const browseTo = (index: number) => {
    setSelected(null);
    setViewPly(index === ply ? null : index);
  };

  // Later entries win, so hints and selection stay visible over the last move.
  const squareStyles: Record<string, CSSProperties> = {};
  const mark = (square: string, style: CSSProperties) => {
    squareStyles[square] = { ...squareStyles[square], ...style };
  };
  if (shownMove && !promotion) {
    const backgroundColor =
      shownMove === wrongMove ? WRONG_MOVE_COLOR : LAST_MOVE_COLOR;
    mark(shownMove.from, { backgroundColor });
    mark(shownMove.to, { backgroundColor });
  }
  if (position.isCheck()) {
    const [king] = position.findPiece({ type: "k", color: position.turn() });
    if (king) mark(king, { backgroundImage: CHECK_GLOW });
  }
  if (canMove && selected) mark(selected, { backgroundColor: SELECTED_COLOR });
  for (const move of legalMoves) {
    mark(move.to, {
      backgroundImage: position.get(move.to) ? CAPTURE_RING : MOVE_DOT,
    });
  }
  if (hintMove) {
    mark(hintMove.from, { backgroundColor: HINT_COLOR });
    if (hintLevel > 1) mark(hintMove.to, { backgroundColor: HINT_COLOR });
  }

  const playerMovedLast = shownMove?.color === solution[0].color;
  const badge =
    !shownMove || !isLive || promotion
      ? null
      : phase === "wrong"
        ? "wrong"
        : playerMovedLast &&
            (phase === "opponent" || (phase === "done" && !revealed))
          ? "correct"
          : null;

  return (
    <div className="flex flex-col items-center gap-6 rounded-2xl border thin-border bg-white/80 p-6 shadow-sm shadow-black/10 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-black/20 lg:flex-row lg:items-start lg:gap-8 lg:p-8">
      {/* Chess board */}
      <div className="w-full max-w-md mx-auto">
        <div className="relative overflow-hidden rounded-lg shadow-md shadow-black/20">
          <Chessboard
            options={{
              position: boardFen,
              boardOrientation: playerColor,
              darkSquareStyle: { backgroundColor: "#b58863" },
              lightSquareStyle: { backgroundColor: "#f0d9b5" },
              allowDragging: canMove,
              canDragPiece: ({ piece }) =>
                piece.pieceType[0] === solution[0].color,
              onPieceDrag: ({ square }) => setSelected(square),
              onPieceDrop: ({ sourceSquare, targetSquare }) =>
                targetSquare !== null && tryMove(sourceSquare, targetSquare),
              onSquareClick: handleSquareClick,
              squareStyles,
              arrows:
                hintMove && hintLevel > 1
                  ? [
                      {
                        startSquare: hintMove.from,
                        endSquare: hintMove.to,
                        color: HINT_ARROW_COLOR,
                      },
                    ]
                  : [],
            }}
          />
          {badge && shownMove && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-20 flex h-[12.5%] w-[12.5%] items-start justify-end"
              style={{
                left: `${screenColumn(shownMove.to) * 12.5}%`,
                top: `${screenRow(shownMove.to) * 12.5}%`,
              }}
            >
              <svg
                viewBox="0 0 20 20"
                className={`h-[42%] w-[42%] rounded-full shadow shadow-black/40 ${badge === "correct" ? "bg-green-600" : "bg-red-600"}`}
                fill="none"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d={
                    badge === "correct"
                      ? "M5.5 10.5l3 3 6-7"
                      : "M6.5 6.5l7 7m0-7l-7 7"
                  }
                />
              </svg>
            </div>
          )}
          {promotion && (
            <PromotionPicker
              color={playerColor}
              column={screenColumn(promotion.to)}
              onPick={(piece) => playMove(promotion.from, promotion.to, piece)}
              onCancel={cancelPromotion}
            />
          )}
        </div>
      </div>

      {/* Puzzle info and controls */}
      <div className="flex w-full flex-col gap-4 lg:max-w-sm">
        <div>
          <h3 className="text-xl font-bold text-slate-900 font-serif">
            Daily Chess Puzzle
          </h3>
          <p className="mt-1 text-sm font-semibold text-slate-700">
            {puzzle.title}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Find the best move for {playerColor === "white" ? "White" : "Black"}
          </p>
        </div>

        {streak > 0 && (
          <p className="self-start rounded-full accent-bg-soft px-3 py-1 text-xs font-semibold accent-text-strong">
            {streak}-day streak
          </p>
        )}

        {/* Status */}
        <div role="status" className="empty:hidden">
          {phase === "done" && (
            <StatusCard
              title={revealed ? "That's the solution" : "Nice work!"}
              body={
                revealed
                  ? "Step back through the moves below, or try it yourself."
                  : "You nailed it. Come back tomorrow for another puzzle."
              }
            />
          )}
          {phase === "wrong" && (
            <StatusCard
              title="Incorrect"
              body="That's not the best move. Try again or view the solution."
            />
          )}
          {hintMove && hintLevel > 1 && hintMove.promotion && (
            <StatusCard
              title="Hint"
              body={`Promote to a ${promotionName(hintMove.promotion)}.`}
            />
          )}
        </div>

        {/* Moves played so far */}
        {ply > 0 && (
          <div className="flex items-start justify-between gap-3">
            <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-slate-700">
              {solution.slice(0, ply).map((move, index) => {
                const label = moveLabel(move, index);
                const isShown = shownPly === index + 1 && !wrongMove;
                return (
                  <li key={index} className="flex items-center gap-1">
                    {label && <span className="text-slate-500">{label}</span>}
                    <button
                      type="button"
                      disabled={!canBrowse}
                      aria-current={isShown ? "step" : undefined}
                      onClick={() => browseTo(index + 1)}
                      className={`rounded px-1.5 py-0.5 font-semibold enabled:cursor-pointer enabled:hover:bg-(--accent-soft) ${isShown ? "bg-(--accent-soft)" : ""}`}
                    >
                      {move.san}
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                aria-label="Previous move"
                disabled={!canBrowse || shownPly === 0}
                onClick={() => browseTo(shownPly - 1)}
                className={ICON_BUTTON}
              >
                <Chevron d="M12 5l-5 5 5 5" />
              </button>
              <button
                type="button"
                aria-label="Next move"
                disabled={!canBrowse || isLive}
                onClick={() => browseTo(shownPly + 1)}
                className={ICON_BUTTON}
              >
                <Chevron d="M8 5l5 5-5 5" />
              </button>
            </div>
          </div>
        )}

        {/* Buttons */}
        {phase === "wrong" && (
          <div className="flex flex-wrap gap-2">
            <button onClick={handleTryAgain} className={SECONDARY_BUTTON}>
              Try Again
            </button>
            <button onClick={handleReveal} className={SECONDARY_BUTTON}>
              Show Solution
            </button>
          </div>
        )}
        {(phase === "playing" || phase === "opponent") && (
          <div className="flex flex-wrap gap-2">
            {isLive ? (
              <button
                onClick={() => setHintLevel((level) => Math.min(level + 1, 2))}
                disabled={!canMove || hintLevel === 2}
                className={`${SECONDARY_BUTTON} disabled:pointer-events-none disabled:opacity-50`}
              >
                {hintLevel === 0 ? "Hint" : "Show Move"}
              </button>
            ) : (
              <button
                onClick={() => browseTo(ply)}
                className={SECONDARY_BUTTON}
              >
                Back to Puzzle
              </button>
            )}
          </div>
        )}
        {phase === "done" && (
          <button
            onClick={handleReset}
            className="cursor-pointer flex items-center gap-2 rounded-full accent-bg px-6 py-2 text-sm font-semibold text-white! shadow-sm transition hover:-translate-y-0.5 hover:bg-(--accent-strong)"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z"
                clipRule="evenodd"
              />
            </svg>
            Solve Again
          </button>
        )}

        {/* Link to chess.com */}
        <div className="mt-2 pt-4 border-t thin-border">
          <a
            href={puzzle.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold accent-text-strong underline decoration-(--accent-soft) underline-offset-4"
          >
            View on Chess.com →
          </a>
        </div>
      </div>
    </div>
  );
}

function StatusCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg bg-slate-50 border thin-border px-4 py-3">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-600 mt-1">{body}</p>
    </div>
  );
}

function Chevron({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
