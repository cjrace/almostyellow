"use client";

import { useEffect, useRef, useState } from "react";
import {
  Textarea,
  Button,
  SimpleGrid,
  Stack,
  Text,
  Group,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useReducedMotion } from "@mantine/hooks";
import classes from "@/styles/textarea.module.css";
import playConfetti from "@/components/playconfetti";
import { trackEvent } from "@/components/analytics";

interface DecisionOptions {
  options: string;
}

export default function DecisionMaker() {
  const [chosenOption, setChosenOption] = useState<string | null>(null);

  const form = useForm<DecisionOptions>({
    initialValues: { options: "" },
    validate: {
      options: (value) => {
        const lineCount = value.trim().split(/\n+/).length;
        if (lineCount < 2) {
          return "Please enter at least 2 options.";
        }
        return null;
      },
    },
  });

  const [isLoading, setIsLoading] = useState(false);

  // On a phone the result lands below the form, so scroll it into view
  const resultRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (chosenOption) {
      resultRef.current?.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }
  }, [chosenOption, reducedMotion]);

  const makeDecision = (data: DecisionOptions) => {
    if (isLoading) return;
    setIsLoading(true);

    setTimeout(() => {
      const options = data.options
        .split("\n")
        .filter((option) => option.trim() !== "");
      if (options.length > 0) {
        const randomIndex = Math.floor(Math.random() * options.length);
        setChosenOption(options[randomIndex]);
        trackEvent("decision:made");
        playConfetti();
      }

      setIsLoading(false);
    }, 3000);
  };

  const prePopulateTakeaways = () => {
    const prepopulatedTakeaways = `KFC
McDonalds
Nandos
Subway
Dominos
Bella Italia
Picco
Shake n Cake
Toby Carvery
North Road Fish Bar
New Leung Kee
Star of Bengal
Bombay Gate
Manjaros
Santorini`;

    form.setFieldValue("options", prepopulatedTakeaways);
  };

  const prePopulateNames = () => {
    const prepopulatedNames = `Cam
Laura`;

    form.setFieldValue("options", prepopulatedNames);
  };

  return (
    <SimpleGrid spacing="xl" cols={{ base: 1, sm: 2 }} className={classes.grid}>
      <form onSubmit={form.onSubmit(makeDecision)} onReset={form.onReset}>
        <Group>
          <Button mb="md" variant="default" onClick={prePopulateTakeaways}>
            Darlington takeaways
          </Button>
          <Button mb="md" variant="default" onClick={prePopulateNames}>
            Our names
          </Button>
        </Group>

        <Textarea
          classNames={{ label: classes.label, input: classes.input }}
          label="List out your options"
          placeholder="One option per line..."
          autosize
          minRows={2}
          {...form.getInputProps("options")}
        />
        {/* Looks disabled while deciding, but keeps keyboard focus */}
        <Button
          className={classes.submit}
          type="submit"
          fullWidth
          data-disabled={isLoading || undefined}
          aria-disabled={isLoading}
        >
          {isLoading ? "Pondering choices..." : "Make a decision"}
        </Button>
      </form>

      {/* Always rendered, so screen readers announce the decision */}
      <div role="status" ref={resultRef}>
        {chosenOption && (
          <Stack>
            <Text ta="center" size="xl">
              The decision has been made, you choose...
            </Text>
            <Text ta="center" size="xl">
              <span data-testid="choice_made">{chosenOption}</span>
            </Text>
          </Stack>
        )}
      </div>
    </SimpleGrid>
  );
}
