"use client";

import {
  RefObject,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Kbd,
  List,
  Modal,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { IconPlus, IconShieldCheck, IconTrash } from "@tabler/icons-react";
import {
  Card,
  createCardDeck,
  isRedSuit,
  shuffleDeck,
  SuitNames,
} from "@/components/carddeck";
import useGameInProgress from "@/components/usegameinprogress";
import CardGameTitle from "@/components/cardgametitle";
import PlayingCard, { usePreloadCards } from "@/components/playingcard";
import {
  chooseSuit,
  currentPlayer,
  describeResult,
  initialSuitsState,
  isFinalTurn,
  isUnfinished,
  magicNumber,
  MAX_PLAYERS,
  MIN_PLAYERS,
  replay,
  reveal,
  startGame,
  SuitsState,
  TOTAL_TURNS,
} from "@/components/suitsgame";
import layout from "@/styles/cardgame.module.css";
import styles from "@/styles/playingcard.module.css";
import suits from "@/styles/suits.module.css";
import { trackEvent } from "@/components/analytics";

const suitSymbols: Record<string, string> = {
  Hearts: "♥",
  Diamonds: "♦",
  Clubs: "♣",
  Spades: "♠",
};

// Decks are shuffled in the click handlers so the reducer stays pure
type SuitsAction =
  | { type: "start"; players: string[]; deck: Card[] }
  | { type: "choose"; suit: string }
  | { type: "reveal" }
  | { type: "replay"; deck: Card[] }
  | { type: "changePlayers" };

function suitsReducer(state: SuitsState, action: SuitsAction): SuitsState {
  switch (action.type) {
    case "start":
      return startGame(action.players, action.deck);
    case "choose":
      return chooseSuit(state, action.suit);
    case "reveal":
      return reveal(state);
    case "replay":
      return replay(state, action.deck);
    case "changePlayers":
      return initialSuitsState;
  }
}

const newDeck = () => shuffleDeck(createCardDeck());

// The symbol is decoration, as screen readers would read "♥ Hearts" as "black
// heart suit Hearts"
function SuitLabel({ suit }: { suit: string }) {
  return (
    <>
      <span aria-hidden="true">{suitSymbols[suit]}</span> {suit}
    </>
  );
}

// The symbol sits above the name, so all four suits fit across a phone
function SuitOption({ suit }: { suit: string }) {
  return (
    <Stack gap={0} align="center">
      <Text
        span
        aria-hidden="true"
        fz="xl"
        lh={1.2}
        className={isRedSuit(suit) ? layout.redSuit : undefined}
      >
        {suitSymbols[suit]}
      </Text>
      <Text span size="sm">
        {suit}
      </Text>
    </Stack>
  );
}

// Each setup row has an id so React keeps the right input when one is removed
interface PlayerRow {
  id: number;
  name: string;
}

// The title, instructions and credit, which the page puts in its header
export function SuitsTitle() {
  return (
    <CardGameTitle title="Suits">
      <Text mb="sm">
        Another of Ben&apos;s games from university, for 2 to 13 players sharing
        one phone.
      </Text>
      <List variant="ordered" mb="md">
        <List.Item>on your turn, pick a suit and reveal four cards</List.Item>
        <List.Item>
          the magic number is the number of players minus one
        </List.Item>
        <List.Item>
          if any cards match your suit, hand out the magic number of drinks for
          each match
        </List.Item>
        <List.Item>if nothing matches, drink twice the magic number</List.Item>
        <List.Item>
          if the four cards are one of every suit, it&apos;s a safe round:
          nobody hands out drinks, and everyone except you drinks one
        </List.Item>
        <List.Item>
          the game lasts {TOTAL_TURNS} turns, using the whole deck
        </List.Item>
        <List.Item>the final turn counts double, safe rounds too</List.Item>
      </List>
      <Text>
        For example, with 4 players the magic number is 3, so matching 2 cards
        means handing out 6 drinks, and matching none means drinking 6.
      </Text>
    </CardGameTitle>
  );
}

export default function Suits() {
  usePreloadCards();
  const [state, dispatch] = useReducer(suitsReducer, initialSuitsState);
  // Kept through the game, so changing players shows the names as typed, with
  // blank ones still blank
  const [rows, setRows] = useState<PlayerRow[]>([
    { id: 0, name: "" },
    { id: 1, name: "" },
  ]);
  const [confirmOpened, setConfirmOpened] = useState(false);
  useGameInProgress(state.phase === "guessing");

  // Most buttons here disappear or disable once pressed, so focus moves on to
  // whatever comes next rather than dropping back to the top of the page
  const turnHeadingRef = useRef<HTMLHeadingElement>(null);
  const setupHeadingRef = useRef<HTMLHeadingElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const playAgainButtonRef = useRef<HTMLButtonElement>(null);
  const focusNextRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    focusNextRef.current?.();
    focusNextRef.current = null;
  }, [state]);

  const act = (action: SuitsAction, focus: () => void) => {
    focusNextRef.current = focus;
    dispatch(action);
  };
  const focusOn = (ref: RefObject<HTMLElement | null>) => () => {
    ref.current?.focus();
  };
  // The next player's suit picker, so they can choose with the arrow keys
  const focusPicker = () => {
    pickerRef.current?.querySelector("input")?.focus();
  };

  const changePlayers = () => {
    act({ type: "changePlayers" }, focusOn(setupHeadingRef));
    setConfirmOpened(false);
  };

  const revealCards = () => {
    act(
      { type: "reveal" },
      isFinalTurn(state) ? focusOn(playAgainButtonRef) : focusPicker,
    );
  };

  // Ctrl + Enter (or Cmd + Enter) reveals the cards once a suit is picked, but
  // not from behind an open dialog
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key !== "Enter") return;
    if (event.repeat || state.phase !== "guessing") return;
    if (state.chosenSuit === null || confirmOpened) return;
    if (
      event.target instanceof Element &&
      event.target.closest('[role="dialog"]')
    )
      return;
    event.preventDefault();
    revealCards();
  });
  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => {
      window.removeEventListener("keydown", onShortcut);
    };
  }, []);

  const lastTurn = state.lastTurn;

  return (
    <div className={layout.game}>
      {state.phase === "setup" ? (
        <div className={layout.board}>
          <PlayerSetup
            rows={rows}
            setRows={setRows}
            headingRef={setupHeadingRef}
            onStart={() => {
              trackEvent("game-start:suits");
              act(
                {
                  type: "start",
                  players: rows.map((row) => row.name),
                  deck: newDeck(),
                },
                focusOn(turnHeadingRef),
              );
            }}
          />
        </div>
      ) : (
        <div className={`${layout.board} ${layout.wideTable} ${suits.board}`}>
          <Group
            justify="space-between"
            align="flex-start"
            wrap="nowrap"
            className={suits.head}
          >
            {/* Long names wrap onto a second line at most, so the cards keep
                their space on small phones */}
            <div style={{ minWidth: 0 }}>
              <Title
                order={2}
                size="h3"
                id="suits_turn"
                ref={turnHeadingRef}
                tabIndex={-1}
                lineClamp={2}
                style={{ overflowWrap: "anywhere" }}
              >
                {state.phase === "complete"
                  ? "Game over"
                  : `${currentPlayer(state)}'s turn`}
              </Title>
              {/* Says when the deck has run out, in place of an alert, so the
                  cards keep their space on small phones */}
              <Text c="dimmed" id="suits_turn_count">
                {state.phase === "complete"
                  ? `All ${TOTAL_TURNS.toString()} turns played`
                  : `Turn ${(state.turn + 1).toString()} of ${TOTAL_TURNS.toString()}`}
              </Text>
            </div>
            <Paper
              withBorder
              px="sm"
              py={4}
              ta="center"
              id="suits_magic_number"
              style={{ flexShrink: 0 }}
            >
              <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
                Magic number
              </Text>
              <Text fz={28} fw={700} lh={1.1}>
                {magicNumber(state.players.length)}
              </Text>
            </Paper>
          </Group>

          {state.phase === "guessing" && isFinalTurn(state) && (
            <Alert
              color="orange"
              title="Final turn counts double"
              py={6}
              className={suits.alert}
            />
          )}

          {/* The last turn stays on show while the next player picks */}
          <Text id="suits_chosen" mih="1.5em" className={suits.chosen}>
            {lastTurn && (
              <>
                {lastTurn.player} picked <SuitLabel suit={lastTurn.suit} />
              </>
            )}
          </Text>

          <div className={`${layout.table} ${suits.table}`}>
            <div className={`${styles.row} ${suits.row}`}>
              {[0, 1, 2, 3].map((index) => (
                <PlayingCard
                  key={index}
                  card={lastTurn?.cards[index] ?? null}
                />
              ))}
            </div>
          </div>

          <div aria-live="polite" id="suits_result" className={suits.result}>
            {lastTurn?.result.kind === "safe" ? (
              <Alert
                color="green"
                py="xs"
                icon={<IconShieldCheck aria-hidden="true" />}
              >
                <Text span fw={700} inherit>
                  Safe round.
                </Text>{" "}
                {describeResult(lastTurn.player, lastTurn.result)}
              </Alert>
            ) : (
              <Text fw={500} ta="center" mih="1.5em">
                {lastTurn && describeResult(lastTurn.player, lastTurn.result)}
              </Text>
            )}
          </div>

          {/* Next to the buttons, so a thumb has less far to move */}
          {state.phase === "guessing" && (
            <div ref={pickerRef} className={suits.picker}>
              <Text
                id="suits_choose"
                fw={500}
                size="sm"
                className={suits.prompt}
              >
                {currentPlayer(state)}, choose a suit
              </Text>
              <SegmentedControl
                aria-labelledby="suits_choose"
                fullWidth
                mt={4}
                // The highlight would otherwise slide across from the last pick
                transitionDuration={0}
                color="orange"
                // No suit matches "", so nothing shows as picked until a guess
                value={state.chosenSuit ?? ""}
                onChange={(suit) => {
                  dispatch({ type: "choose", suit });
                }}
                data={SuitNames.map((suit) => ({
                  value: suit,
                  label: <SuitOption suit={suit} />,
                }))}
              />
            </div>
          )}

          {/* Stacked, except on short phones, where Reveal and Change players
              share a row so the cards keep their space */}
          <div className={`${layout.controls} ${suits.controls}`}>
            {state.phase === "guessing" && (
              <>
                <Button
                  disabled={state.chosenSuit === null}
                  aria-keyshortcuts="Control+Enter Meta+Enter"
                  onClick={revealCards}
                >
                  Reveal four cards
                </Button>
                <Text
                  size="xs"
                  c="dimmed"
                  ta="center"
                  visibleFrom="sm"
                  className={suits.hint}
                >
                  or press <Kbd size="xs">Ctrl</Kbd> +{" "}
                  <Kbd size="xs">Enter</Kbd>
                </Text>
              </>
            )}

            {state.phase === "complete" && (
              <Button
                className={suits.wide}
                ref={playAgainButtonRef}
                onClick={() => {
                  trackEvent("game-start:suits");
                  act(
                    { type: "replay", deck: newDeck() },
                    focusOn(turnHeadingRef),
                  );
                }}
              >
                Play again with same players
              </Button>
            )}

            <Button
              variant="default"
              onClick={() => {
                if (isUnfinished(state)) {
                  setConfirmOpened(true);
                } else {
                  changePlayers();
                }
              }}
            >
              Change players
            </Button>
          </div>
        </div>
      )}

      <Modal
        opened={confirmOpened}
        onClose={() => {
          setConfirmOpened(false);
        }}
        title="End this game?"
        closeButtonProps={{ "aria-label": "Close modal" }}
      >
        <Text mb="md">
          The game isn&apos;t finished. Changing players will start over.
        </Text>
        <Group justify="flex-end">
          <Button
            variant="default"
            onClick={() => {
              setConfirmOpened(false);
            }}
          >
            Keep playing
          </Button>
          <Button onClick={changePlayers}>End game</Button>
        </Group>
      </Modal>
    </div>
  );
}

interface PlayerSetupProps {
  rows: PlayerRow[];
  setRows: (rows: PlayerRow[]) => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onStart: () => void;
}

function PlayerSetup({ rows, setRows, headingRef, onStart }: PlayerSetupProps) {
  // Adding or removing a player moves focus to the name box in that place, as
  // the button pressed may have gone or been disabled
  const listRef = useRef<HTMLDivElement>(null);
  const focusRowRef = useRef<number | null>(null);
  useEffect(() => {
    if (focusRowRef.current === null) return;
    listRef.current?.querySelectorAll("input")[focusRowRef.current]?.focus();
    focusRowRef.current = null;
  }, [rows]);

  return (
    <Stack maw={420} w="100%" mx="auto" ref={listRef}>
      <Title order={2} size="h3" ref={headingRef} tabIndex={-1}>
        Who&apos;s playing?
      </Title>
      <Text c="dimmed">
        Players take turns in this order. Names are optional.
      </Text>

      {rows.map((row, index) => {
        const label = `Player ${(index + 1).toString()}`;
        return (
          <Group key={row.id} gap="xs" align="flex-end" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label={`${label} name`}
              placeholder={label}
              value={row.name}
              maxLength={30}
              onChange={(event) => {
                const name = event.currentTarget.value;
                setRows(
                  rows.map((r) => (r.id === row.id ? { ...r, name } : r)),
                );
              }}
            />
            <ActionIcon
              variant="default"
              size="lg"
              mb={2}
              aria-label={`Remove ${label}`}
              disabled={rows.length <= MIN_PLAYERS}
              onClick={() => {
                focusRowRef.current = Math.min(index, rows.length - 2);
                setRows(rows.filter((r) => r.id !== row.id));
              }}
            >
              <IconTrash size={18} />
            </ActionIcon>
          </Group>
        );
      })}

      <Button
        variant="default"
        leftSection={<IconPlus size={18} />}
        disabled={rows.length >= MAX_PLAYERS}
        onClick={() => {
          const id = Math.max(...rows.map((r) => r.id)) + 1;
          focusRowRef.current = rows.length;
          setRows([...rows, { id, name: "" }]);
        }}
      >
        Add player
      </Button>
      {rows.length >= MAX_PLAYERS && (
        <Text size="sm" c="dimmed">
          {MAX_PLAYERS} players is the most a deck allows.
        </Text>
      )}
      <Button onClick={onStart}>Start game</Button>
    </Stack>
  );
}
