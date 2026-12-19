import Header from "@/components/header";
import ButtonLink from "@/components/buttonlink";
import { Container, Title, Text, Stack } from "@mantine/core";

export default function FilmNotFound() {
  return (
    <>
      <Header noCrumbs={true} title={<Title>Film not found (404)</Title>} />

      <main id="main-content">
        <Container size="xs">
          <Stack gap="xl">
            <Text ta="center">
              We couldn&apos;t find the film you were looking for.
            </Text>
            <ButtonLink href="/films">Return to films list</ButtonLink>
          </Stack>
        </Container>
      </main>
    </>
  );
}
