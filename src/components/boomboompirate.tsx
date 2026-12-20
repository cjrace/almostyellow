"use client";

import { vibrate } from "@/haptics";
import useGameInProgress from "@/components/usegameinprogress";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@mantine/hooks";
import useGameTimers from "@/components/usegametimers";
import {
  Box,
  Button,
  Modal,
  Text,
  NumberInput,
  Stack,
  Space,
} from "@mantine/core";
import {
  IconBomb,
  IconCheck,
  IconSquare,
  IconSquareCheck,
  IconSquareX,
} from "@tabler/icons-react";
import styles from "@/styles/boomboom.module.css";
import { JSX } from "react";
import { trackEvent } from "@/components/analytics";

const generateRandomRope = (totalRopes: number) => {
  return Math.floor(Math.random() * totalRopes);
};

const generateRandomPosition = () => {
  const top = Math.floor(Math.random() * 100);
  const left = Math.floor(Math.random() * 100);
  return { top, left };
};

const BoomBoomPirate = () => {
  const [totalRopes, setTotalRopes] = useState(20); // Default number of ropes
  const [explosionRope, setExplosionRope] = useState(() =>
    generateRandomRope(totalRopes),
  );
  const [loadingRope, setLoadingRope] = useState<number | null>(null);
  const [ropeStates, setRopeStates] = useState<Record<number, string>>({});
  const [isExplosion, setIsExplosion] = useState(false);
  const [currentIcon, setCurrentIcon] = useState<JSX.Element | null>(null);
  const [showExplosions, setShowExplosions] = useState(false);
  const [gameInitialized, setGameInitialized] = useState(false); // New state for game initialization
  const [lastPull, setLastPull] = useState("");
  useGameInProgress(gameInitialized);
  const reducedMotion = useReducedMotion();
  const { after, clear } = useGameTimers();

  // The ropes are disabled while one is pulled, and the setup screen comes and
  // goes, so put focus back where a keyboard user can carry on playing
  const setupRef = useRef<HTMLInputElement>(null);
  const ropesRef = useRef<HTMLDivElement>(null);
  const ropeToFocusRef = useRef<number | null>(null);
  const backToSetupRef = useRef(false);

  useEffect(() => {
    if (gameInitialized && loadingRope === null && !isExplosion) {
      if (ropeToFocusRef.current === null) return;
      ropesRef.current
        ?.querySelector<HTMLButtonElement>(
          `[data-rope="${ropeToFocusRef.current.toString()}"]`,
        )
        ?.focus();
      ropeToFocusRef.current = null;
    }
    if (!gameInitialized && backToSetupRef.current) {
      backToSetupRef.current = false;
      setupRef.current?.focus();
    }
  }, [gameInitialized, loadingRope, isExplosion]);

  useEffect(() => {
    if (loadingRope === null || reducedMotion) return;
    const ropeIcons = [
      <IconSquare key="square" />,
      <IconSquareCheck key="check" />,
      <IconSquareX key="x" />,
    ];
    let count = 0;
    const intervalId = setInterval(() => {
      setCurrentIcon(ropeIcons[count]);
      count = (count + 1) % ropeIcons.length;
    }, 100); // Change icon every 100ms

    return () => {
      clearInterval(intervalId);
    };
  }, [loadingRope, reducedMotion]);

  const handleRopePull = (index: number) => {
    if (ropeStates[index]) return; // Skip if already clicked

    ropeToFocusRef.current = index;
    setLoadingRope(index);
    after(() => {
      if (index === explosionRope) {
        setIsExplosion(true);
        setRopeStates((prevState) => ({ ...prevState, [index]: "red" }));
        setLastPull(`Rope ${(index + 1).toString()} was the trap. Boom!`);
        vibrate([200, 80, 200]);
        setShowExplosions(!reducedMotion);
        after(() => {
          setShowExplosions(false);
        }, 1500); // Hide explosion after animation
      } else {
        setRopeStates((prevState) => ({ ...prevState, [index]: "green" }));
        setLastPull(`Rope ${(index + 1).toString()} is safe.`);
      }
      setLoadingRope(null);
      setCurrentIcon(null);
    }, 2000); // Simulate loading state for 2 seconds
  };

  // Says in words what the colour shows, for screen readers
  const ropeLabel = (rope: number) => {
    const name = `Rope ${(rope + 1).toString()}`;
    if (ropeStates[rope] === "green") return `${name}, safe`;
    if (ropeStates[rope] === "red") return `${name}, boom!`;
    return name;
  };

  // Shows the result by shape as well as colour
  const ropeIcon = (rope: number) => {
    if (ropeStates[rope] === "green") return <IconCheck size={16} />;
    if (ropeStates[rope] === "red") return <IconBomb size={16} />;
    return null;
  };

  const closeModal = () => {
    setIsExplosion(false);
  };

  const restartGame = () => {
    clear();
    setShowExplosions(false);
    backToSetupRef.current = true;
    setGameInitialized(false); // Go back to initiation page
    setExplosionRope(generateRandomRope(totalRopes)); // Generate a new random rope for explosion
    setLoadingRope(null);
    setRopeStates({});
    setLastPull("");
    setIsExplosion(false);
    setCurrentIcon(null);
  };

  const startGame = () => {
    setExplosionRope(generateRandomRope(totalRopes));
    ropeToFocusRef.current = 0;
    setGameInitialized(true);
    trackEvent("game-start:boom-boom-pirate");
  };

  // Fewer, bigger ropes on a phone when there's room for them
  const phoneColumns = 5;

  return (
    <Box className={styles.game} data-setup={!gameInitialized || undefined}>
      {!gameInitialized ? (
        <Stack align="center" className={styles.setup}>
          <NumberInput
            ref={setupRef}
            value={totalRopes}
            onChange={(value) => {
              if (typeof value === "number") {
                setTotalRopes(value);
              }
            }}
            min={5}
            max={50}
            size="xl"
            label="Number of ropes"
            description="Choose between 5 and 50"
          />
          <Button onClick={startGame} mt="md" size="lg">
            Start Game
          </Button>
        </Stack>
      ) : (
        <>
          {/* The ropes fill the height left, with Restart at the bottom.
              Few enough columns on a phone that "Rope 50" still fits */}
          <div
            ref={ropesRef}
            className={styles.ropes}
            style={
              {
                "--rope-cols-base": phoneColumns,
                "--rope-rows-base": Math.ceil(totalRopes / phoneColumns),
                "--rope-rows-sm": Math.ceil(totalRopes / 8),
                "--rope-rows-md": Math.ceil(totalRopes / 10),
              } as React.CSSProperties
            }
          >
            {Array.from({ length: totalRopes }, (_, rope) => rope).map(
              (rope) => (
                <button
                  key={rope}
                  type="button"
                  data-rope={rope}
                  data-state={ropeStates[rope] || undefined}
                  data-pulling={loadingRope === rope || undefined}
                  aria-label={ropeLabel(rope)}
                  className={`${styles.rope} mantine-focus-auto`}
                  onClick={() => {
                    handleRopePull(rope);
                  }}
                  disabled={loadingRope !== null}
                >
                  <span className={styles.strand} aria-hidden />
                  <span className={styles.knot}>
                    {loadingRope === rope ? (
                      reducedMotion ? (
                        "Loading..."
                      ) : (
                        (currentIcon ?? "Loading...")
                      )
                    ) : (
                      <>
                        {ropeIcon(rope)}
                        {(rope + 1).toString()}
                      </>
                    )}
                  </span>
                </button>
              ),
            )}
          </div>

          <Text role="status">{lastPull}</Text>
          <Button
            onClick={restartGame}
            color="red"
            mt="md"
            className={styles.restart}
          >
            Restart Game
          </Button>

          {/* Mantine only names a dialog from its own title, so name it here */}
          <Modal.Root opened={isExplosion} onClose={closeModal}>
            <Modal.Overlay />
            <Modal.Content aria-label="Boom!">
              <Modal.Body>
                <Stack align="stretch" justify="center" gap="md">
                  <IconBomb size={48} color="red" />
                  <Text size="lg" fw={700} ta="center" mt="sm">
                    BOOOM!
                  </Text>
                  <Text size="lg" ta="center" mt="sm">
                    Uh-oh! You found the pirate&apos;s trap!
                  </Text>
                  <Space h="md" />
                  <Button onClick={restartGame}>Restart Game</Button>
                  <Button
                    fullWidth
                    mt="md"
                    variant="default"
                    onClick={closeModal}
                  >
                    Close
                  </Button>
                </Stack>
              </Modal.Body>
            </Modal.Content>
          </Modal.Root>

          {showExplosions && (
            <>
              {Array.from({ length: 3 }, (_, i) => i + 1).map((explosion) => {
                const { top, left } = generateRandomPosition();
                return (
                  <div
                    key={explosion}
                    className={`${styles.explosion} ${styles[`explosion-${explosion.toString()}`]}`}
                    style={{
                      top: `${top.toString()}%`,
                      left: `${left.toString()}%`,
                    }}
                  ></div>
                );
              })}
              <div className={styles.flash}></div> {/* Add flash effect */}
            </>
          )}
        </>
      )}
    </Box>
  );
};

export default BoomBoomPirate;
