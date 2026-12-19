import { Accordion, SimpleGrid, Text } from "@mantine/core";
import { whiskyTypes } from "@/whiskyjournal/whiskytypes";

// Every whisky type and what it means. Shown in the journal's information
// dialog, and by the add and edit forms through the guide below.
export function WhiskyTypeDefinitions() {
  return (
    <>
      <Text mb="md">
        Whisky classifications are surprisingly complicated. Some describe the
        ingredients, others describe how it&apos;s made, and some depend on
        where it&apos;s made. These are the categories I&apos;ve used throughout
        my journal, generally following how each distillery describes its own
        whisky.
      </Text>

      <SimpleGrid component="dl" cols={{ base: 1, sm: 2 }} m={0}>
        {whiskyTypes.map((type) => (
          <div key={type.label}>
            <Text component="dt" fw={700}>
              {type.label}
            </Text>
            <Text component="dd" size="sm" m={0}>
              {type.description}
            </Text>
          </div>
        ))}
      </SimpleGrid>

      <Text size="sm" c="dimmed" mt="md">
        Some of these categories overlap, and the rules vary between countries.
        Where a whisky fits more than one category, I&apos;ve generally gone
        with the most specific style used by the producer.
      </Text>
    </>
  );
}

// The definitions, collapsed until asked for
export function WhiskyTypeGuide({ title }: { title: string }) {
  return (
    <Accordion variant="contained" mb="md">
      <Accordion.Item value="guide">
        <Accordion.Control>{title}</Accordion.Control>
        <Accordion.Panel>
          <WhiskyTypeDefinitions />
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
