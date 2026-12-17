import Header from "@/components/header";
import ButtonLink from "@/components/buttonlink";
import { Container, Title, Text, Stack } from "@mantine/core";

export default function WhiskyNotFound() {
  return (
    <>
      <Header noCrumbs={true} title={<Title>Whisky not found (404)</Title>} />

      <main id="main-content">
        <Container size="xs">
          <Stack gap="xl">
            <Text ta="center">
              We couldn&apos;t find the whisky you were looking for.
            </Text>
            <ButtonLink href="/whiskyjournal">
              Return to whisky journal
            </ButtonLink>
          </Stack>
        </Container>
      </main>
    </>
  );
}
