import Link from "next/link";
import { Paper, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { IconArrowUpRight, IconTextSize } from "@tabler/icons-react";
import Header from "@/components/header";
import { pageMetadata } from "@/metadata";
import cards from "@/styles/cards.module.css";

export const metadata = pageMetadata(
  "Tools",
  "Simple tools you can use in your browser, starting with a word and character counter.",
);

export default function ToolsPage() {
  return (
    <>
      <Header noCrumbs homeOnly title={<Title>Tools</Title>} />
      <Stack component="main" id="main-content" gap="xl">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
          <Paper
            component="article"
            withBorder
            radius="md"
            p="lg"
            className={cards.card}
          >
            <Stack align="flex-start">
              <IconTextSize size={32} aria-hidden />
              <Title order={2} size="h3">
                <Link href="/tools/word-counter" className={cards.link}>
                  Word and character counter
                </Link>
              </Title>
              <Text c="dimmed">
                Count words and characters instantly, compare counting methods
                and check highlighted text. Everything stays in your browser.
              </Text>
            </Stack>
            <IconArrowUpRight className={cards.arrow} aria-hidden />
          </Paper>
        </SimpleGrid>
      </Stack>
    </>
  );
}
