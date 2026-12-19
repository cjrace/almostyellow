"use client";

import { useState } from "react";
import {
  ActionIcon,
  Button,
  Center,
  Container,
  Group,
  Modal,
  Title,
  Tooltip,
} from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import {
  WhiskyPricingScale,
  WhiskyRatingScale,
} from "@/components/whiskyscoringscales";
import { WhiskyTypeDefinitions } from "@/components/whiskytypeguide";

// The whisky journal's title for the header, with the button that explains its
// ratings and whisky types
export default function WhiskyJournalTitle() {
  const [modalScalesOpened, setModalScalesOpened] = useState(false);

  return (
    <>
      <Group gap="xs" wrap="nowrap">
        <Title>Cam&apos;s whisky journal</Title>
        <Tooltip
          label="About the ratings and types"
          openDelay={250}
          position="right"
          offset={5}
        >
          <ActionIcon
            variant="subtle"
            size="lg"
            aria-label="Open modal about the ratings and whisky types"
            onClick={() => {
              setModalScalesOpened(true);
            }}
          >
            <IconInfoCircle />
          </ActionIcon>
        </Tooltip>
      </Group>

      {/* Mantine only names a dialog from its own title, so name it here */}
      <Modal.Root
        size="lg"
        opened={modalScalesOpened}
        onClose={() => {
          setModalScalesOpened(false);
        }}
        transitionProps={{
          transition: "fade",
          duration: 300,
          timingFunction: "linear",
        }}
      >
        <Modal.Overlay backgroundOpacity={0.75} blur={3} />
        <Modal.Content aria-label="About the ratings and types">
          <Modal.Body>
            <Container>
              <Title order={2} mb="sm" id="whisky_scales">
                About the ratings and types
              </Title>

              <Title order={3} mt="lg" mb="sm">
                Pricing scale
              </Title>

              <WhiskyPricingScale />

              <Title order={3} mt="lg" mb="sm">
                Rating scale
              </Title>

              <WhiskyRatingScale />

              <Title order={3} mt="lg" mb="sm">
                Whisky types
              </Title>

              <WhiskyTypeDefinitions />

              <Center>
                <Button
                  variant="subtle"
                  mt="md"
                  onClick={() => {
                    setModalScalesOpened(false);
                  }}
                >
                  Close modal
                </Button>
              </Center>
            </Container>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}
