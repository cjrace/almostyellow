import { Metadata } from "next";
import Header from "@/components/header";
import { Container, Title } from "@mantine/core";
import { FilmAdd } from "@/components/filmadd";

export const metadata: Metadata = {
  title: "Add film",
};

export default function AddFilm() {
  return (
    <>
      <Header
        noCrumbs={true}
        filmList={true}
        title={<Title>Add a new film to the jar</Title>}
      />

      <main id="main-content">
        <Container size="lg">
          <FilmAdd />
        </Container>
      </main>
    </>
  );
}
