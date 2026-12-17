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

// The whisky journal's title for the header, with the button that opens the
// rating scales
export default function WhiskyJournalTitle() {
  const [modalScalesOpened, setModalScalesOpened] = useState(false);

  return (
    <>
      <Group gap="xs" wrap="nowrap">
        <Title>Cam&apos;s whisky journal</Title>
        <Tooltip
          label="Whisky rating scales"
          openDelay={250}
          position="right"
          offset={5}
        >
          <ActionIcon
            variant="subtle"
            size="lg"
            aria-label="Open modal detailing whisky rating scales"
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
        size="auto"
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
        <Modal.Content aria-label="Whisky rating scales">
          <Modal.Body>
            <Container>
              <Title order={2} mb="sm" id="whisky_scales">
                Whisky rating scales
              </Title>

              <Title order={3} mt="lg" mb="sm">
                Pricing scale
              </Title>

              <WhiskyPricingScale />

              <Title order={3} mt="lg" mb="sm">
                Rating scale
              </Title>

              <WhiskyRatingScale />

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
