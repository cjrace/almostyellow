import DecisionMaker from "@/components/decisionmaker";
import { pageMetadata } from "@/metadata";
import Header from "@/components/header";
import { Title } from "@mantine/core";

export const metadata = pageMetadata(
  "Decision Maker",
  "The best way to make life's most important decisions.",
);

export default function DecisionMakerPage() {
  return (
    <>
      <Header homeOnly title={<Title>The Decision Maker</Title>} />

      <main id="main-content">
        <DecisionMaker />
      </main>
    </>
  );
}
